import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverRuntimes } from '../server/runtime-config.js';
import { NativeRun } from '../server/native-runner.js';
import { createState, applyAction } from '../public/js/engine.js';
import { java, go, invalid } from './native-programs.js';

const runtimes = await discoverRuntimes();
const wrap = { lua: text => text, swift: text => text, java, go };
const move = { lua: 'robot.move', java: 'Robot.move', go: 'robot.Move', swift: 'try robot.move' };
const collect = { lua: 'robot.collect()', java: 'Robot.collect();', go: 'robot.Collect()', swift: 'try robot.collect()' };
const firstLine = { lua: 1, java: 4, go: 4, swift: 1 };
const statement = (language, body) => wrap[language](body + (language === 'java' ? ';' : ''));

async function execute(language, code, options = {}) {
  const events = [], state = createState(0); let run;
  run = new NativeRun({ language, code, runId: 23, runtime: runtimes[language], ...options, onEvent: event => {
    events.push(event);
    if (event.type === 'action') queueMicrotask(() => {
      try { run.reply({ id: event.id, result: applyAction(state, event.method, event.args).result }); }
      catch (error) { run.reply({ id: event.id, error: error.message }); }
    });
  } });
  await run.done;
  if (run.directory) await assert.rejects(access(run.directory));
  assert.equal(run.finished, true);
  assert.equal(run.child, null);
  return { events, state, error: events.at(-1) };
}

await test('Erros comuns com os quatro executores reais', { concurrency: 4, timeout: 180000 }, async t => {
  await Promise.all(Object.keys(wrap).map(language => t.test(language, { skip: !runtimes[language].available }, async t => {
    const cases = [
      ['sintaxe incompleta', invalid[language]],
      ['comando escrito errado', statement(language, `${move[language].replace(/move|Move/, 'mvoe')}("east")`)],
      ['tipo incompatível', language === 'lua' ? 'local energia = "texto" + 1' : statement(language, `${move[language]}(3)`)],
      ['argumento ausente', statement(language, `${move[language]}()`) ],
      ['argumento extra', statement(language, `${move[language]}("east", "west")`) ],
      ['direção vazia', statement(language, `${move[language]}("")`), /Direção desconhecida/],
      ['direção desconhecida', statement(language, `${move[language]}("diagonal")`), /Direção desconhecida/],
      ['coleta em posição vazia', wrap[language](collect[language]), /Não há sucata/]
    ];
    if (language === 'java') cases.push(['direção nula', java('Robot.move(null);'), /Direção desconhecida/]);
    if (language === 'swift') cases.push(['ausência de try', 'robot.move("east")', /not marked with 'try'/]);
    for (const [name, code, message] of cases) await t.test(name, async () => {
      const { events, state, error } = await execute(language, code);
      assert.equal(error.type, 'error', JSON.stringify(error));
      assert.equal(error.origin, undefined, 'erro do código não pode ser atribuído à infraestrutura');
      assert.equal(events.filter(event => event.type === 'error').length, 1);
      assert.equal(state.steps, 0);
      assert.ok(error.line >= 1 && error.line <= code.split('\n').length, JSON.stringify(error));
      if (name !== 'sintaxe incompleta') assert.equal(error.line, firstLine[language]);
      if (message) assert.match(error.message, message);
      if (name !== 'coleta em posição vazia') assert.equal(events.some(event => event.type === 'action'), false);
    });
    await t.test('nova tentativa válida após os erros', async () => {
      const { state, events } = await execute(language, statement(language, `${move[language]}("east")`));
      assert.equal(events.at(-1).type, 'done');
      assert.equal(state.steps, 1);
    });
  })));
});

test('Lua valida argumentos extras em todas as consultas e ações sem argumentos', { skip: !runtimes.lua.available }, async () => {
  for (const method of ['collect', 'recharge', 'deposit', 'repair', 'inspect', 'battery', 'inventory', 'position']) {
    const { error, events } = await execute('lua', `robot.${method}(nil)`);
    assert.equal(error.type, 'error', method);
    assert.match(error.message, /Argumentos inválidos/);
    assert.equal(error.line, 1);
    assert.equal(events.some(event => event.type === 'action'), false);
  }
});

test('Lua localiza erros em retornos de função na chamada do robô', { skip: !runtimes.lua.available }, async () => {
  for (const call of ['robot.move("")', 'robot.move("east", "west")', 'robot.collect()']) {
    const { error } = await execute('lua', `local function executar()\n return ${call}\nend\nexecutar()`);
    assert.equal(error.type, 'error');
    assert.equal(error.line, 2, error.message);
  }
});

test('Executor ausente é falha de infraestrutura sem linha do aluno', async () => {
  const { error } = await execute('swift', 'try robot.move("east")', { runtime: { available: false } });
  assert.equal(error.origin, 'infrastructure');
  assert.equal(error.errorCode, 'runtime_unavailable');
  assert.equal(error.phase, 'preparing');
  assert.equal(error.line, 0);
});

test('Compilador removido após descoberta não vira erro de sintaxe', async () => {
  const { error } = await execute('swift', 'try robot.move("east")', {
    runtime: { available: true, command: join(tmpdir(), 'cidade-compilador-inexistente') }
  });
  assert.equal(error.origin, 'infrastructure');
  assert.equal(error.errorCode, 'runtime_start_failed');
  assert.equal(error.phase, 'compiling');
  assert.equal(error.line, 0);
});

test('Java sem executor após compilar não aponta erro no programa', { skip: !runtimes.java.available }, async () => {
  const { error } = await execute('java', java('Robot.move("east");'), {
    runtime: { ...runtimes.java, runner: join(tmpdir(), 'cidade-java-inexistente') }
  });
  assert.equal(error.origin, 'infrastructure');
  assert.equal(error.errorCode, 'runtime_start_failed');
  assert.equal(error.phase, 'executing');
  assert.equal(error.line, 0);
});

test('Preparação lenta não culpa os laços do programa', { skip: process.platform === 'win32' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cidade-compilador-lento-'));
  try {
    const command = join(directory, 'compiler');
    await writeFile(command, '#!/bin/sh\nexec sleep 30\n', { mode: 0o700 });
    const { error } = await execute('swift', 'try robot.move("east")', {
      runtime: { available: true, command }, compileTimeout: 100
    });
    assert.equal(error.origin, 'infrastructure');
    assert.equal(error.errorCode, 'compile_timeout');
    assert.equal(error.phase, 'compiling');
    assert.equal(error.line, 0);
    assert.doesNotMatch(error.message, /laço/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
