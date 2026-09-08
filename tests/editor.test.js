import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indentLines, setupEditor } from '../public/js/editor.js';

test('Indentar um bloco preserva o código selecionado e não inclui a linha seguinte', () => {
  const code = 'for passo in range(2):\nawait robot.move("east")\nawait robot.collect()\nprint("fim")';
  const start = code.indexOf('await'), end = code.indexOf('print');
  const result = indentLines(code, start, end);
  assert.equal(result.code, 'for passo in range(2):\n    await robot.move("east")\n    await robot.collect()\nprint("fim")');
  assert.equal(result.code.slice(result.start, result.end), 'await robot.move("east")\n    await robot.collect()\n');
  const reverted = indentLines(result.code, result.start, result.end, -1);
  assert.deepEqual(reverted, { code, start, end });
});

test('Recuar lida com tabs, espaços incompletos e uma linha já sem recuo', () => {
  const code = '\tone\n  two\nthree';
  const result = indentLines(code, 0, code.length, -1);
  assert.equal(result.code, 'one\ntwo\nthree');
  assert.equal(result.start, 0);
  assert.equal(result.end, result.code.length);
  assert.deepEqual(indentLines('abc', 2, 2, -1), { code: 'abc', start: 2, end: 2 });
});

test('Indentação funciona no documento vazio e na primeira linha vazia', () => {
  assert.deepEqual(indentLines('', 0, 0), { code: '    ', start: 4, end: 4 });
  assert.deepEqual(indentLines('\nabc', 0, 0), { code: '    \nabc', start: 4, end: 4 });
});

function editorFixture(code) {
  class Element extends EventTarget {
    value = code;
    selectionStart = 0;
    selectionEnd = code.length;
    scrollTop = 0;
    scrollLeft = 0;
    focus() {}
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  }
  const element = new Element();
  const buttons = { indent: {}, outdent: {}, undo: {}, redo: {}, organize: {} };
  const message = {};
  let busy = false, changes = 0;
  const editor = setupEditor({ element, ...buttons, message, isBusy: () => busy,
    onChange: () => changes++, onScroll: () => {}, onOrganize: () => {} });
  function key(key, options = {}) {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { key, ...options });
    element.dispatchEvent(event);
    return event;
  }
  return { element, buttons, message, editor, key, setBusy(value) { busy = value; editor.update(); }, get changes() { return changes; } };
}

test('Botões e atalhos permitem indentar, desfazer e refazer sem perder a seleção', () => {
  const f = editorFixture('move()\ncollect()');
  f.buttons.indent.onclick();
  assert.equal(f.element.value, '    move()\n    collect()');
  assert.equal(f.changes, 1);
  f.key('z', { ctrlKey: true });
  assert.equal(f.element.value, 'move()\ncollect()');
  assert.equal(f.element.selectionStart, 0);
  assert.equal(f.element.selectionEnd, f.element.value.length);
  f.key('z', { metaKey: true, shiftKey: true });
  assert.equal(f.element.value, '    move()\n    collect()');
  f.key('Tab', { shiftKey: true });
  assert.equal(f.element.value, 'move()\ncollect()');
});

test('Organização é desfeita em uma etapa; histórico reinicia ao trocar de documento', () => {
  const f = editorFixture('if True:\n  print(1)');
  f.editor.replace('if True:\n    print(1)');
  f.buttons.undo.onclick();
  assert.equal(f.element.value, 'if True:\n  print(1)');
  f.buttons.redo.onclick();
  assert.equal(f.element.value, 'if True:\n    print(1)');
  f.element.value = 'outra_missao()';
  f.editor.reset();
  f.buttons.undo.onclick();
  assert.equal(f.element.value, 'outra_missao()');
  assert.equal(f.buttons.undo.disabled, true);
});

test('Enter continua um bloco; Escape permite sair com Tab, inclusive para trás', () => {
  const f = editorFixture('for i in range(2):');
  f.element.setSelectionRange(f.element.value.length, f.element.value.length);
  f.key('Enter');
  assert.equal(f.element.value, 'for i in range(2):\n    ');
  f.key('Escape');
  assert.equal(f.key('Tab', { shiftKey: true }).defaultPrevented, false);
  assert.equal(f.key('Tab').defaultPrevented, true);
});

test('Controles não alteram código durante execução nem truncam indentação no limite', () => {
  const f = editorFixture('print(1)');
  f.setBusy(true);
  f.buttons.indent.onclick();
  f.editor.replace('print(2)');
  assert.equal(f.element.value, 'print(1)');
  assert.equal(f.buttons.indent.disabled, true);
  const full = editorFixture('x'.repeat(20000));
  full.buttons.indent.onclick();
  assert.equal(full.element.value.length, 20000);
  assert.match(full.message.textContent, /limite/);
});
