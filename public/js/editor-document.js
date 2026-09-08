import {LANGUAGES,starterFor,commandFor} from './languages.js';

const syntax = {
  python: 'Python usa await para aguardar Nilo, : para abrir blocos e recuo para agrupar instruções.',
  javascript: 'JavaScript usa await para aguardar Nilo e chaves { } para agrupar instruções.',
  lua: 'Lua chama robot diretamente. Os blocos usam do/then e terminam com end.',
  java: 'Java usa Robot com R maiúsculo. Escreva as ações dentro de main e termine as instruções com ;.',
  go: 'Go usa métodos com inicial maiúscula, como Move. Escreva as ações dentro de func main.',
  swift: 'Swift usa try nas ações de Nilo. Os blocos são delimitados por chaves { }.'
};
export function editorDocument(saved,language,mission) {
  const config=LANGUAGES[language],draft=saved.programs?.[language]?.[mission];
  return {language,name:config.name,filename:config.filename||`missao_${String(mission+1).padStart(2,'0')}.${config.extension}`,code:typeof draft==='string'?draft:starterFor(mission,language),fromDraft:typeof draft==='string',syntax:syntax[language],command:commandFor('move',language)};
}
