import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, upgradeSave, starterFor, lessonFor, hintsFor, isLanguageAvailable } from '../public/js/languages.js';
import { highlightCode } from '../public/js/code-display.js';
import { nextLineIndent, indentLines } from '../public/js/editor.js';

test('Seis linguagens preservam rascunhos, conquistas e pistas ao reabrir o jogo', () => {
  const save = upgradeSave({ drafts: { 0: 'python antigo' }, completed: [0, 1], hints: { 2: 3 } });
  for (const language of Object.keys(LANGUAGES)) {
    save.programs[language][2] = starterFor(2, language) + LANGUAGES[language].comment + ' meu rascunho';
    save.language = language;
    const reopened = upgradeSave(save);
    assert.equal(reopened.language, language);
    assert.deepEqual(reopened.programs, save.programs);
    assert.deepEqual(reopened.completed, [0, 1]); assert.equal(reopened.hints[2], 3);
    assert.equal(reopened.programs.python[0], 'python antigo');
  }
});

test('Versão estática mantém Python/JS e só habilita runtimes nativos presentes', () => {
  assert.equal(isLanguageAvailable('python'), true); assert.equal(isLanguageAvailable('javascript'), true);
  for (const language of ['lua', 'java', 'go', 'swift']) {
    assert.equal(isLanguageAvailable(language), false);
    assert.equal(isLanguageAvailable(language, { [language]: { available: true } }), true);
    assert.equal(isLanguageAvailable(language, { [language]: { available: false } }), false);
  }
  assert.equal(isLanguageAvailable('toString'), false);
});

test('Lições, pistas e rascunhos nativos usam a sintaxe de sua linguagem', () => {
  for (const language of ['lua', 'java', 'go', 'swift']) for (let mission = 0; mission < 8; mission++) {
    const content = [starterFor(mission, language), ...hintsFor(mission, language), ...Object.values(lessonFor(mission, language))].join('\n');
    assert.equal(hintsFor(mission, language).length, 4);
    assert.doesNotMatch(content, /\bawait\b|range\(/);
    if (language === 'go') assert.doesNotMatch(content, /\bwhile\b|robot\.[a-z]/);
    if (language === 'java') assert.doesNotMatch(content, /robot\./);
  }
});

test('Destaque das seis linguagens preserva exatamente o programa visível', () => {
  const decode = html => html.replace(/<\/?span[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]);
  for (const language of Object.keys(LANGUAGES)) for (let mission = 0; mission < 8; mission++) {
    for (const code of [starterFor(mission, language), lessonFor(mission, language).example]) assert.equal(decode(highlightCode(code, language)), code + '\n');
  }
  assert.equal(highlightCode('--[=[ for\nlocal ]=]', 'lua'), '<span class="token-comment">--[=[ for\nlocal ]=]</span>\n');
  assert.equal(highlightCode('[==[ if\nend ]==]', 'lua'), '<span class="token-string">[==[ if\nend ]==]</span>\n');
  assert.match(highlightCode('try robot.move("east")', 'swift'), /token-keyword">try/);
  assert.match(highlightCode('package main', 'go'), /token-keyword">package/);
  assert.match(highlightCode('public class Programa', 'java'), /token-keyword">public/);
});

test('Editor respeita blocos Lua e tabs de Go sem alterar a regra Python', () => {
  assert.equal(nextLineIndent('for i = 1, 4 do', 'lua'), '    ');
  assert.equal(nextLineIndent('    if existe then -- consulta', 'lua'), '        ');
  assert.equal(nextLineIndent('local function anunciar()', 'lua'), '    ');
  assert.equal(nextLineIndent('-- exemplo then', 'lua'), '');
  assert.equal(nextLineIndent('\tfor i := 0; i < 4; i++ {', 'go'), '\t\t');
  assert.equal(nextLineIndent('if existe:', 'python'), '    ');
  assert.equal(indentLines('robot.Move("east")', 0, 0, 1, '\t').code, '\trobot.Move("east")');
});
