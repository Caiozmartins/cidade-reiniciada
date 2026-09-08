import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { discoverRuntimes } from '../server/runtime-config.js';
import { NativeRun } from '../server/native-runner.js';
import { createState, applyAction, objective, MISSIONS } from '../public/js/engine.js';
import { starterFor, lessonFor, commandFor } from '../public/js/languages.js';
import { programs, invalid, loops, queries, java, go } from './native-programs.js';

const runtimes = await discoverRuntimes();
async function execute(language, code, mission = 0, options = {}) {
  const state = createState(mission), events = []; let run;
  run = new NativeRun({ language, code, runId: 17, runtime: runtimes[language], ...options, onEvent: event => {
    events.push(event);
    if (event.type === 'action') queueMicrotask(() => {
      try { run.reply({ id: event.id, result: applyAction(state, event.method, event.args).result }); }
      catch (error) { run.reply({ id: event.id, error: error.message }); }
    });
  } });
  await run.done;
  await assert.rejects(access(run.directory));
  return { state, events, run };
}

await test('Linguagens nativas reais', { concurrency: 4, timeout: 180000 }, async t => {
  await Promise.all(Object.keys(programs).map(language => t.test(language, { skip: !runtimes[language].available }, async t => {
    for (let mission = 0; mission < 8; mission++) await t.test(`missão ${mission + 1}: ${MISSIONS[mission].title}`, async () => {
      const { state, events } = await execute(language, programs[language][mission], mission);
      assert.equal(events.at(-1).type, 'done', JSON.stringify(events.at(-1)));
      assert.ok(objective(state));
      for (const event of events.filter(event => event.type === 'action')) {
        assert.equal(event.runId, 17);
        assert.match(programs[language][mission].split('\n')[event.line - 1], /[Rr]obot\./);
      }
    });
    await t.test('rascunhos e exemplos das oito lições são programas válidos', async () => {
      for (let mission = 0; mission < 8; mission++) {
        const starter = await execute(language, starterFor(mission, language), mission);
        assert.equal(starter.events.at(-1).type, 'done', `rascunho ${mission + 1}: ${JSON.stringify(starter.events.at(-1))}`);
        const lesson = await execute(language, lessonFor(mission, language).example, mission, { });
        // The collect/deposit examples intentionally omit the route taught by the mission.
        if ([1, 5].includes(mission)) assert.match(lesson.events.at(-1).message, /sucata|depósito/);
        else assert.equal(lesson.events.at(-1).type, 'done', `lição ${mission + 1}: ${JSON.stringify(lesson.events.at(-1))}`);
      }
    });
    await t.test('sintaxe inválida indica uma linha do editor sem mover Nilo', async () => {
      const { state, events } = await execute(language, invalid[language]);
      assert.equal(events.at(-1).type, 'error'); assert.equal(state.steps, 0);
      assert.ok(events.at(-1).line > 0 && events.at(-1).line <= invalid[language].split('\n').length);
    });
    await t.test('consultas retornam números, posição e texto ao console', async () => {
      const { events } = await execute(language, queries[language]);
      assert.equal(events.at(-1).type, 'done', JSON.stringify(events.at(-1)));
      const prints = events.filter(event => event.type === 'print').map(event => event.text);
      assert.match(prints[0], /^1\s+4$/); assert.deepEqual(prints.slice(1), ['100', '0']);
    });
    await t.test('erro do mundo chega à linha da chamada e impede a conclusão', async () => {
      const code = programs[language][0].replace(language === 'go' ? 'robot.Move("east")' : language === 'java' ? 'Robot.move("east");' : language === 'swift' ? 'try robot.move("east")' : 'robot.move("east")', commandFor('collect', language));
      const { events } = await execute(language, code);
      assert.equal(events.at(-1).type, 'error'); assert.match(events.at(-1).message, /Não há sucata/);
      assert.ok(events.at(-1).line > 0);
    });
    await t.test('laço infinito encerra por tempo e permite outra tentativa', async () => {
      const { events, run } = await execute(language, loops[language], 0, { executionTimeout: 200 });
      assert.equal(events.at(-1).type, 'error'); assert.match(events.at(-1).message, /demorou demais/);
      assert.ok(run.finished); assert.equal(run.child, null);
      assert.equal((await execute(language, programs[language][0])).events.at(-1).type, 'done');
    });
    await t.test('pausa segura uma ação, avanço libera só uma e cancelamento invalida respostas', async () => {
      const actions = [], events = []; let signal, reject;
      let next = new Promise((resolve, fail) => { signal = resolve; reject = fail; });
      const run = new NativeRun({ language, code: programs[language][0], runId: 1, runtime: runtimes[language], executionTimeout: 1000, onEvent: event => {
        events.push(event); if (event.type === 'action') { actions.push(event); signal(); }
        if (event.type === 'error') reject(Error(event.message));
      } });
      try {
        await next; await delay(1100);
        assert.equal(actions.length, 1); assert.ok(!events.some(event => event.type === 'error'));
        assert.equal(run.reply({ id: 999, result: null }), false);
        next = new Promise((resolve, fail) => { signal = resolve; reject = fail; });
        assert.ok(run.reply({ id: actions[0].id, result: null }));
        await next; await delay(1100); assert.equal(actions.length, 2);
        run.cancel(); assert.equal(run.reply({ id: actions[1].id, result: null }), false);
        await run.done; assert.equal(events.some(event => event.type === 'done'), false);
      } finally { run.cancel(); await run.done; }
    });
  })));
});

test('Lua mantém a linha de chamada mesmo em retorno de função', { skip: !runtimes.lua.available }, async () => {
  const { events } = await execute('lua', 'local function posicao()\n return robot.position()\nend\nlocal pos = posicao()\nprint(pos[1])');
  assert.equal(events.find(event => event.type === 'action').line, 2);
  assert.equal(events.at(-1).type, 'done');
});

test('Limite de chamadas nativas interrompe laço com ações', { skip: !runtimes.lua.available }, async () => {
  const { events } = await execute('lua', 'while true do robot.inspect() end');
  assert.equal(events.filter(event => event.type === 'action').length, 1500);
  assert.match(events.at(-1).message, /1.500/);
});

test('Saída excessiva é limitada e não trava a interface', { skip: !runtimes.lua.available }, async () => {
  const { events } = await execute('lua', 'while true do print(string.rep("x", 10000)) end');
  assert.match(events.at(-1).message, /saída demais/);
  assert.ok(events.filter(event => event.type === 'print').length <= 80);
});

test('Encerrar o programa também encerra um processo filho em segundo plano', { skip: process.platform === 'win32' || !runtimes.java.available, timeout: 15000 }, async () => {
  const { events } = await execute('java', java('Process filho = new ProcessBuilder("/bin/sh", "-c", "sleep 30").inheritIO().start();\nSystem.out.println(filho.pid());'));
  assert.equal(events.at(-1).type, 'done');
  const pid = Number(events.find(event => event.type === 'print').text);
  assert.ok(Number.isSafeInteger(pid) && pid > 0);
  await delay(100);
  assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
});

test('Go e Java aceitam soluções alternativas sem exigir um laço', async () => {
  for (const [language, code] of [['java', java('Robot.move("east");\nRobot.collect();\nRobot.move("east");\nRobot.collect();\nRobot.move("east");\nRobot.collect();\nRobot.move("east");\nRobot.collect();')], ['go', go('robot.Move("east"); robot.Collect()\nrobot.Move("east"); robot.Collect()\nrobot.Move("east"); robot.Collect()\nrobot.Move("east"); robot.Collect()')]]) {
    if (!runtimes[language].available) continue;
    const { state, events } = await execute(language, code, 2);
    assert.equal(events.at(-1).type, 'done'); assert.ok(objective(state));
  }
});
