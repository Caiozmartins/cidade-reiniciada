import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createGameServer } from '../server/index.js';
import { discoverRuntimes, publicRuntimes } from '../server/runtime-config.js';
import { NativeWorker } from '../public/js/native-runtime.js';
import { createState, applyAction, objective } from '../public/js/engine.js';
import { programs } from './native-programs.js';

const runtimes = await discoverRuntimes();

test('Pacote estrito não usa ferramentas instaladas fora dele e não divulga caminhos', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cidade-bundle-'));
  try {
    const found = await discoverRuntimes({ bundleRoot: directory, bundledOnly: true });
    assert.ok(Object.values(found).every(runtime => !runtime.available));
    for (const runtime of Object.values(publicRuntimes(runtimes))) {
      assert.equal(runtime.command, undefined); assert.equal(runtime.runner, undefined);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('Servidor local e cliente do jogo', { timeout: 60000 }, async t => {
  const app = await createGameServer({ runtimes }); const origin = await app.listen(0);
  t.after(() => app.close());
  const fetcher = (path, options = {}) => fetch(new URL(path, origin), { ...options, headers: { ...options.headers, Origin: origin } });
  const session = await (await fetcher('/api/runtimes')).json();
  const headers = { Authorization: 'Bearer ' + session.token, Origin: origin, 'Content-Type': 'application/json' };
  await t.test('serve o jogo e WebAssembly, sem expor fontes, runtimes ou testes', async () => {
    const page = await fetcher('/'); assert.match(await page.text(), /language-options/);
    const wasm = await fetcher('/vendor/pyodide/pyodide.asm.wasm', { method: 'HEAD' });
    assert.equal(wasm.headers.get('content-type'), 'application/wasm');
    for (const path of ['/server/native-runner.js', '/tests/native-programs.js', '/.runtimes/lua-5.5.1/src/lua', '/%2e%2e%2fpackage.json']) assert.equal((await fetcher(path)).status, 404);
  });
  await t.test('recusa execução externa, tokens inválidos e tentativa de DNS rebinding', async () => {
    const path = '/api/runs/' + randomUUID();
    const body = JSON.stringify({ language: 'lua', code: programs.lua[0], runId: 1 });
    for (const badHeaders of [{ 'Content-Type': 'application/json', Origin: origin }, { ...headers, Origin: 'http://site-externo.example' }, { ...headers, Authorization: 'Bearer invalido' }]) {
      assert.equal((await fetch(new URL(path, origin), { method: 'POST', headers: badHeaders, body })).status, 403);
    }
    const status = await new Promise((resolve, reject) => {
      const req = request(new URL('/api/runtimes', origin), { headers: { Host: 'host-externo.example' } }, res => { resolve(res.statusCode); res.resume(); });
      req.on('error', reject); req.end();
    });
    assert.equal(status, 403);
  });
  await t.test('valida linguagem, tamanho, formato do pedido e resultados antigos', async () => {
    const path = '/api/runs/' + randomUUID();
    for (const data of [{ language: 'python', code: 'print(1)', runId: 1 }, { language: 'lua', code: 'x'.repeat(20001), runId: 1 }, { language: 'lua', code: 'print(1)', runId: -1 }]) {
      assert.equal((await fetcher(path, { method: 'POST', headers, body: JSON.stringify(data) })).status, 400);
    }
    assert.equal((await fetcher(path + '/result', { method: 'POST', headers, body: JSON.stringify({ id: 1, result: null }) })).status, 409);
  });
  for (const language of Object.keys(programs)) await t.test(`${language}: transporte real conclui a primeira missão`, { skip: !runtimes[language].available }, async () => {
    const worker = new NativeWorker(language, { fetcher }); const state = createState(0), events = [];
    const completed = new Promise((resolve, reject) => { worker.onmessage = ({ data }) => {
      events.push(data);
      if (data.type === 'ready') worker.postMessage({ type: 'run', runId: 11, code: programs[language][0] });
      if (data.type === 'action') {
        try { worker.postMessage({ type: 'result', runId: 11, id: data.id, result: applyAction(state, data.method, data.args).result }); }
        catch (error) { reject(error); }
      }
      if (data.type === 'done') resolve();
      if (data.type === 'error' || data.type === 'init-error') reject(Error(data.message));
    }; });
    try { await completed; assert.ok(objective(state)); assert.equal(events.at(-1).runId, 11); }
    finally { worker.terminate(); }
  });
  await t.test('Go organiza com gofmt, sem executar, e preserva erro de sintaxe', { skip: !runtimes.go.available }, async () => {
    const requestFormat = code => fetcher('/api/format', { method: 'POST', headers, body: JSON.stringify({ code, language: 'go' }) }).then(response => response.json());
    const valid = await requestFormat('package main\nfunc main(){\nrobot.Move("east")\n}');
    assert.equal(valid.ok, true); assert.match(valid.code, /\n\trobot.Move/);
    const invalid = await requestFormat('package main\nfunc main(){');
    assert.equal(invalid.ok, false); assert.ok(invalid.line > 0); assert.equal(invalid.code, undefined);
  });
  await t.test('desconectar uma tentativa cancela o processo e recusa sua resposta', { skip: !runtimes.lua.available }, async () => {
    const id = randomUUID(), path = '/api/runs/' + id, controller = new AbortController();
    const response = await fetcher(path, { method: 'POST', headers, signal: controller.signal, body: JSON.stringify({ code: programs.lua[0], language: 'lua', runId: 1 }) });
    const reader = response.body.getReader(); let output = '';
    while (!output.includes('"action"')) output += new TextDecoder().decode((await reader.read()).value);
    const cancel = await fetcher(path, { method: 'DELETE', headers }); assert.equal(cancel.status, 200);
    assert.equal((await fetcher(path + '/result', { method: 'POST', headers, body: JSON.stringify({ id: 1, result: null }) })).status, 409);
    controller.abort();
  });
});

test('Servidor não segue links simbólicos para arquivos fora da distribuição', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cidade-static-'));
  const outside = await mkdtemp(join(tmpdir(), 'cidade-outside-'));
  let app;
  t.after(async () => { if (app) await app.close(); await rm(directory, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); });
  await writeFile(join(outside, 'private.txt'), 'not served');
  await symlink(join(outside, 'private.txt'), join(directory, 'link.txt'));
  app = await createGameServer({ runtimes: {}, distRoot: directory });
  const origin = await app.listen(0);
  assert.equal((await fetch(origin + '/link.txt')).status, 404);
});
