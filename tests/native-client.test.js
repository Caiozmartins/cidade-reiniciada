import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NativeWorker } from '../public/js/native-runtime.js';

const settle = () => new Promise(resolve => setImmediate(resolve));
function transport(language = 'lua', { respond, makeId, defaultFetch, t } = {}) {
  const streams = new Map(), requests = []; let sequence = 0;
  const fetcher = async function(path, options = {}) {
    assert.equal(this, globalThis, 'fetch precisa receber Window/globalThis como this');
    requests.push({ path, ...options });
    const custom = await respond?.(path, options);
    if (custom) return custom;
    if (path === '/api/runtimes') return Response.json({ token: 'test-session', runtimes: Object.fromEntries(['lua', 'java', 'go', 'swift'].map(name => [name, { available: true }])) });
    if (path === '/api/format') return Response.json({ ok: true, code: 'package main\n\nfunc main() {\n\trobot.Move("east")\n}\n' });
    if (options.method === 'DELETE' || path.endsWith('/result')) return Response.json({ ok: true });
    return new Response(new ReadableStream({ start(controller) { streams.set(path, controller); } }));
  };
  if (defaultFetch) t.mock.method(globalThis, 'fetch', fetcher);
  const worker = new NativeWorker(language, { ...(defaultFetch ? {} : { fetcher }), makeId: makeId || (() => 'test-execution-' + (++sequence)) });
  return { worker, streams, requests, send(path, event) { streams.get(path).enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n')); } };
}

for (const language of ['lua', 'java', 'go', 'swift']) test(`${language}: fetch do navegador mantém receiver em inicialização, execução, resposta e cancelamento`, async t => {
  const f = transport(language, { defaultFetch: true, t }), events = [];
  t.after(() => f.worker.terminate());
  f.worker.onmessage = ({ data }) => events.push(data);
  assert.equal(await f.worker.initialized, true);
  f.worker.postMessage({ type: 'run', runId: 1, code: 'programa inicial' }); await settle();
  const path = '/api/runs/test-execution-1';
  f.send(path, { type: 'action', runId: 1, id: 1, method: 'move', args: ['east'], line: 1 }); await settle();
  assert.equal(events.at(-1).type, 'action');
  f.worker.postMessage({ type: 'result', runId: 1, id: 1, result: null }); await settle();
  assert.equal(f.requests.filter(request => request.path === path + '/result').length, 1);
  if (language === 'go') {
    f.worker.postMessage({ type: 'format', id: 2, code: 'package main\nfunc main(){robot.Move("east")}' }); await settle();
    assert.equal(events.at(-1).type, 'formatted'); assert.equal(events.at(-1).ok, true);
    assert.match(events.at(-1).code, /\n\trobot.Move/);
  }
  f.worker.terminate(); await settle();
  assert.equal(f.requests.filter(request => request.path === path && request.method === 'DELETE').length, 1);
  assert.equal(events.some(event => event.type === 'error' || event.type === 'init-error'), false);
  f.streams.get(path).close(); await settle();
});

for (const [name, options, phase, message] of [
  ['servidor desconectado', { respond(path) { if (path.startsWith('/api/runs/')) throw TypeError('Failed to fetch'); } }, 'connecting', /Failed to fetch/],
  ['sessão expirada', { respond(path) { if (path.startsWith('/api/runs/')) return Response.json({ message: 'Sessão local inválida. Reabra o jogo.' }, { status: 403 }); } }, 'connecting', /Sessão local/],
  ['identificador indisponível', { makeId() { throw TypeError('crypto.randomUUID is not a function'); } }, 'connecting', /randomUUID/]
]) test(`Falha de infraestrutura: ${name} não culpa uma linha do programa`, async () => {
  const f = transport('swift', options), events = []; f.worker.onmessage = ({ data }) => events.push(data);
  await f.worker.initialized;
  await f.worker.run({ runId: 1, code: 'try robot.move("east")' });
  const errors = events.filter(event => event.type === 'error');
  assert.equal(errors.length, 1); assert.equal(errors[0].origin, 'transport'); assert.equal(errors[0].phase, phase);
  assert.match(errors[0].message, message); assert.equal(errors[0].line, undefined);
  assert.equal(events.some(event => event.type === 'done'), false); assert.equal(f.worker.active, null);
  f.worker.terminate();
});

test('Falha ao obter sessão encerra a inicialização e impede pedidos de execução', async () => {
  const f = transport('swift', { respond() { throw TypeError('Failed to fetch'); } }), events = [];
  f.worker.onmessage = ({ data }) => events.push(data);
  assert.equal(await f.worker.initialized, false);
  await f.worker.run({ runId: 1, code: 'try robot.move("east")' });
  assert.deepEqual(f.requests.map(request => request.path), ['/api/runtimes']);
  assert.equal(events.length, 1); assert.equal(events[0].type, 'init-error'); assert.equal(events[0].origin, 'transport');
  f.worker.terminate();
});

test('Perda da conexão ao responder uma ação gera um erro e cancela a tentativa', async () => {
  const f = transport('java', { respond(path) { if (path.endsWith('/result')) throw TypeError('Failed to fetch'); } }), events = [];
  f.worker.onmessage = ({ data }) => events.push(data); await f.worker.initialized;
  f.worker.postMessage({ type: 'run', runId: 1, code: 'programa' }); await settle();
  const path = '/api/runs/test-execution-1';
  f.send(path, { type: 'action', runId: 1, id: 1, method: 'move', args: ['east'], line: 1 }); await settle();
  await f.worker.reply({ type: 'result', runId: 1, id: 1, result: null }); await settle();
  f.streams.get(path).error(Error('A conexão terminou.')); await settle();
  const errors = events.filter(event => event.type === 'error');
  assert.equal(errors.length, 1); assert.equal(errors[0].origin, 'transport'); assert.equal(errors[0].phase, 'replying');
  assert.equal(f.worker.active, null); assert.ok(f.requests.some(request => request.method === 'DELETE'));
  assert.equal(events.some(event => event.type === 'done'), false); f.worker.terminate();
});

for (const output of ['{"type":"done",\n', '{"type":"done","runId":']) test(`Resposta inválida ou truncada não conclui a execução (${JSON.stringify(output)})`, async () => {
  const f = transport(), events = []; f.worker.onmessage = ({ data }) => events.push(data);
  await f.worker.initialized;
  f.worker.postMessage({ type: 'run', runId: 1, code: 'programa' }); await settle();
  const stream = f.streams.get('/api/runs/test-execution-1'); stream.enqueue(new TextEncoder().encode(output)); stream.close(); await settle();
  const errors = events.filter(event => event.type === 'error');
  assert.equal(errors.length, 1); assert.equal(errors[0].origin, 'transport'); assert.equal(errors[0].phase, 'streaming');
  assert.equal(events.some(event => event.type === 'done'), false); assert.equal(f.worker.active, null); f.worker.terminate();
});

test('Falha de rede do organizador Go preserva o código e informa infraestrutura', async () => {
  const f = transport('go', { respond(path) { if (path === '/api/format') throw TypeError('Failed to fetch'); } }), events = [];
  f.worker.onmessage = ({ data }) => events.push(data); await f.worker.initialized;
  await f.worker.format({ id: 3, code: 'package main\nfunc main(){}' });
  const result = events.at(-1);
  assert.equal(result.type, 'formatted'); assert.equal(result.id, 3); assert.equal(result.ok, false);
  assert.equal(result.code, undefined); assert.equal(result.origin, 'transport'); assert.equal(result.phase, 'formatting');
  f.worker.terminate();
});

test('Cliente descarta mensagens e resultados de uma tentativa anterior', async () => {
  const f = transport(), events = []; f.worker.onmessage = ({ data }) => events.push(data);
  await f.worker.initialized;
  f.worker.postMessage({ type: 'run', runId: 1, code: 'robot.move("east")' }); await settle();
  f.worker.postMessage({ type: 'run', runId: 2, code: 'robot.move("west")' }); await settle();
  f.send('/api/runs/test-execution-1', { type: 'action', runId: 1, id: 1, method: 'move', args: ['east'], line: 1 });
  f.send('/api/runs/test-execution-2', { type: 'action', runId: 2, id: 1, method: 'move', args: ['west'], line: 1 }); await settle();
  assert.deepEqual(events.filter(event => event.type === 'action').map(event => event.runId), [2]);
  f.worker.postMessage({ type: 'result', runId: 1, id: 1, result: null }); await settle();
  assert.equal(f.requests.some(request => request.path.endsWith('/result')), false);
  f.worker.terminate();
  f.send('/api/runs/test-execution-2', { type: 'done', runId: 2 });
  for (const stream of f.streams.values()) stream.close(); await settle();
  assert.equal(events.some(event => event.type === 'done'), false);
  assert.ok(f.requests.some(request => request.method === 'DELETE' && request.path.endsWith('-1')));
  assert.ok(f.requests.some(request => request.method === 'DELETE' && request.path.endsWith('-2')));
});

test('Perda da conexão gera um único erro e nunca conclui a missão', async () => {
  const f = transport(), events = []; f.worker.onmessage = ({ data }) => events.push(data);
  await f.worker.initialized;
  f.worker.postMessage({ type: 'run', runId: 3, code: 'robot.inspect()' }); await settle();
  f.streams.get('/api/runs/test-execution-1').close(); await settle();
  assert.equal(events.filter(event => event.type === 'error').length, 1);
  assert.equal(events.some(event => event.type === 'done'), false);
  assert.match(events.at(-1).message, /conexão/);
  f.worker.terminate();
});

test('Mensagens recebidas em pedaços preservam acentos e o fim da execução', async () => {
  const f = transport(), events = []; f.worker.onmessage = ({ data }) => events.push(data);
  await f.worker.initialized;
  f.worker.postMessage({ type: 'run', runId: 4, code: 'print("ação")' }); await settle();
  const controller = f.streams.get('/api/runs/test-execution-1');
  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'print', runId: 4, text: 'ação' }) + '\n' + JSON.stringify({ type: 'done', runId: 4 }) + '\n');
  for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
  controller.close(); await settle();
  assert.equal(events.find(event => event.type === 'print').text, 'ação');
  assert.equal(events.at(-1).type, 'done');
  f.worker.terminate();
});
