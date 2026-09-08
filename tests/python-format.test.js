import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadPyodide } from '../public/vendor/pyodide/pyodide.mjs';
import vm from 'node:vm';
import { createState, applyAction, objective } from '../public/js/engine.js';

test('Organizador usa o Python real e preserva a estrutura dos programas', async t => {
  const python = await loadPyodide({ indexURL: fileURLToPath(new URL('../public/vendor/pyodide/', import.meta.url)) });
  const globals = python.runPython('dict()');
  python.runPython(await readFile(new URL('../public/python/python_format.py', import.meta.url), 'utf8'), { globals });
  const format = globals.get('organize_python');
  const organize = code => JSON.parse(format(code));
  try {
    await t.test('Recuos de dois espaços e blocos aninhados tornam-se quatro por nível', () => {
      const result = organize('for i in range(2):\n  if True:\n    await robot.move("east")\n  await robot.collect()\nprint("fim")');
      assert.equal(result.ok, true);
      assert.equal(result.code, 'for i in range(2):\n    if True:\n        await robot.move("east")\n    await robot.collect()\nprint("fim")');
      assert.deepEqual(organize(result.code), result);
    });
    await t.test('Mistura equivalente de tabs e espaços que gera TabError é corrigida', () => {
      const code = 'if True:\n\tprint(1)\n        print(2)';
      assert.throws(() => python.runPython(`compile(${JSON.stringify(code)}, "programa.py", "exec")`), /TabError/);
      assert.deepEqual(organize(code), { ok: true, code: 'if True:\n    print(1)\n    print(2)' });
    });
    await t.test('Fragmento colado com recuo externo pode voltar ao nível inicial', () => {
      assert.deepEqual(organize('  await robot.move("east")\n  await robot.collect()'), {
        ok: true, code: 'await robot.move("east")\nawait robot.collect()'
      });
    });
    await t.test('Conteúdo de strings, comentários e expressões multilinha é preservado', () => {
      const source = 'if True:\n  texto = """for:\n   espaços dentro da string\n  """\n  # comentário com if:\n  valores = [\n    1,\n    2\n  ]\n  print(texto, valores)';
      const result = organize(source);
      assert.equal(result.ok, true);
      assert.ok(result.code.includes('"""for:\n   espaços dentro da string\n  """'));
      assert.ok(result.code.includes('# comentário com if:'));
      assert.equal(organize('raise RuntimeError("não executar")').ok, true);
    });
    await t.test('Bloco sem recuo ou dedent ambíguo exige ajuste explícito', () => {
      for (const source of ['for i in range(2):\nawait robot.collect()', 'if True:\n    print(1)\n   print(2)']) {
        const result = organize(source);
        assert.equal(result.ok, false);
        assert.match(result.message, /Indentar ou Recuar/);
        assert.ok(result.line > 0);
        assert.equal(result.code, undefined);
      }
    });
    await t.test('Sintaxe incompleta não substitui nem executa o código do jogador', () => {
      for (const source of ['print("oi)', 'if True\n    print(1)', 'x = [\n1,']) {
        const result = organize(source);
        assert.equal(result.ok, false);
        assert.equal(result.code, undefined);
      }
    });
    await t.test('Worker organiza sem mover o robô e depois executa o programa normalmente', async () => {
      const events = [], state = createState(0);
      const location = new URL('../public/js/python-worker.js', import.meta.url);
      const self = { location };
      const context = vm.createContext({
        self, URL, console, importScripts() {}, loadPyodide: async () => python,
        fetch: async path => ({ ok: true, text: () => readFile(new URL(path, location), 'utf8') }),
        postMessage(message) {
          events.push(message);
          if (message.type === 'action') queueMicrotask(() => {
            const result = applyAction(state, message.method, message.args).result;
            self.onmessage({ data: { type: 'result', id: message.id, result } });
          });
        }
      });
      vm.runInContext(await readFile(location, 'utf8'), context);
      await vm.runInContext('ready', context);
      assert.equal(events.at(-1).type, 'ready');
      await self.onmessage({ data: { type: 'format', id: 7, code: 'for i in range(2):\n  await robot.move("east")' } });
      const result = events.at(-1);
      assert.equal(result.type, 'formatted');
      assert.equal(result.id, 7);
      assert.equal(result.ok, true);
      assert.equal(state.steps, 0);
      await self.onmessage({ data: { type: 'run', runId: 8, code: result.code } });
      assert.equal(events.at(-1).type, 'done');
      assert.equal(objective(state), true);
      assert.equal(state.steps, 2);
    });
  } finally { format.destroy(); globals.destroy(); }
});
