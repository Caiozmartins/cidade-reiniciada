import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightCode, syncCodeLayers } from '../public/js/code-display.js';

const plainText = html => html.replace(/<\/?span[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]);

test('Destaque preserva cada caractere do código, incluindo texto incompleto e acentos', () => {
  const snippets = [
    '# direção e ação\nawait robot.move("east")\n',
    'const texto = `posição: ${x}, ${z}`;\nconsole.log("<span>& \\\"for\\\"");',
    'texto = """primeira linha\n  for if await\núltima linha"""',
    '/* comentário\ncom await */\nconst nome = "sem fechar',
    'for passo in range(4):\n\tawait robot.collect()\n',
    '\n\n', ''
  ];
  for (const code of snippets) for (const language of ['python', 'javascript']) {
    assert.equal(plainText(highlightCode(code, language)), code + '\n');
  }
});

test('Strings com crases, strings Python multilinha e comentários não fragmentam palavras internas', () => {
  assert.equal(highlightCode('`for ${1}`', 'javascript'), '<span class="token-string">`for ${1}`</span>\n');
  const triple = highlightCode('"""for\nwhile"""', 'python');
  assert.equal((triple.match(/<span/g) || []).length, 1);
  assert.match(triple, /^<span class="token-string">/);
  assert.equal(highlightCode('/* if\nwhile */', 'javascript'), '<span class="token-comment">/* if\nwhile */</span>\n');
});

test('Exibição acompanha o deslocamento exato da digitação sem depender de outra barra de rolagem', () => {
  const input = { scrollLeft: 214.5, scrollTop: 105.25, clientWidth: 380, clientHeight: 284 };
  const highlight = { style: {} }, viewport = { style: {} }, numbers = { style: {} }, gutter = { style: {} };
  syncCodeLayers(input, highlight, viewport, numbers, gutter);
  assert.equal(highlight.style.transform, 'translate(-214.5px, -105.25px)');
  assert.equal(numbers.style.transform, 'translateY(-105.25px)');
  assert.equal(viewport.style.width, '380px');
  assert.equal(viewport.style.height, '284px');
  assert.equal(gutter.style.height, '284px');
});
