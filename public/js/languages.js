import {MISSIONS} from './engine.js';
import {NATIVE_LANGUAGES,nativeStarter,nativeHints,nativeLesson} from './native-languages.js';
export {commandFor} from './native-languages.js';
export const LANGUAGES={python:{name:'Python',extension:'py',worker:'python-worker.js',comment:'#',description:'Uma sintaxe mais enxuta para aprender seus primeiros conceitos.',print:'print(nome_da_variavel)'},javascript:{name:'JavaScript',extension:'js',worker:'javascript-worker.js',comment:'//',description:'A linguagem da web, com comandos que fazem Nilo agir de verdade.',print:'console.log(nomeDaVariavel);'},...NATIVE_LANGUAGES};
export function isLanguageAvailable(language,runtimes={}){return Object.hasOwn(LANGUAGES,language)&&(!LANGUAGES[language].native||runtimes[language]?.available===true);}
export function starterFor(index,language){
 if(Object.hasOwn(NATIVE_LANGUAGES,language))return nativeStarter(index,language);
 if(language==='python')return MISSIONS[index].starter;
 const starters=[
  '// Os motores de Nilo estão prontos.\n// Cada comando move uma posição.\nawait robot.move("east");\n\n// Continue o caminho até o sinal.\n',
  '// O sinal amarelo indica uma peça.\n// Mover e recolher são ações diferentes.\n\n',
  '// Quais ações se repetem no caminho?\n// Você já pode usar um laço for.\n\n',
  '// O sensor examina a posição atual.\n// Ele retorna "scrap" ou "empty".\n\n',
  '// Consulte a bateria e planeje sua rota.\nconst energia = await robot.battery();\nconsole.log(energia);\n\n',
  '// Há um obstáculo na coluna 4, linha 4.\n// Planeje um caminho ao redor dele.\n\n',
  '// Nilo já está sobre a pilha.\n// Como saber quando parar?\n\n',
  '// Uma cidade inteira começa com uma rotina.\n// Combine os conceitos que você aprendeu.\n\n'
 ];return starters[index];
}
export function hintsFor(index,language){const hints=[...MISSIONS[index].hints];if(Object.hasOwn(NATIVE_LANGUAGES,language))return nativeHints(index,language,hints);if(language==='javascript'){
 if(index===0)hints[2]='JavaScript executa as instruções na ordem em que você as escreve. Uma ação pode aparecer mais de uma vez.';
 if(index===2){hints[2]='Um laço for repete um bloco. Em JavaScript, as chaves { } delimitam esse bloco.';hints[3]='Um contador pode começar em 0 e aumentar enquanto for menor que 4. Quais ações devem estar dentro desse laço?';}
 }return hints;}
export function lessonFor(index,language){const js=language==='javascript';const lessons=[
 {title:'Programar é dar instruções',body:'Nilo não adivinha o caminho. Cada linha diz o que ele deve fazer, e as ações acontecem na ordem em que você as escreve.',example:`await robot.move("east")${js?';':''}`,explain:'await = aguarde a ação · robot = Nilo · move = mover · "east" = leste. Uma chamada move somente uma posição.',question:'Observe o ponto de partida e o sinal. Um movimento será suficiente?'},
 {title:'Chegar e interagir são coisas diferentes',body:'O deslocamento leva Nilo a uma posição. Para recolher algo, você precisa dar uma nova instrução. O inventário mostra o que ele está carregando.',example:`await robot.collect()${js?';':''}`,explain:'collect significa coletar. A ação funciona apenas quando há uma peça na posição atual.',question:'O que precisa acontecer antes de ligar o coletor?'},
 {title:'Reconheça o que se repete',body:'Um laço executa o mesmo bloco várias vezes. Neste exemplo, uma mensagem aparece três vezes; pense em como aplicar a ideia a outras ações.',example:js?'for (let vez = 0; vez < 3; vez++) {\n    console.log("Olá!");\n}':'for vez in range(3):\n    print("Olá!")',explain:js?'let cria o contador. vez < 3 é a condição. vez++ aumenta o contador. As chaves delimitam o bloco.':'range(3) gera três repetições. Os quatro espaços antes de print indicam que ele está dentro do laço.',question:'Quais ações formam um ciclo no caminho de Nilo?'},
 {title:'Deixe a situação decidir',body:'Uma condição executa uma ação somente quando uma comparação é verdadeira. Você pode consultar um sensor antes de decidir.',example:js?'if (temperatura > 30) {\n    console.log("Está quente");\n}':'if temperatura > 30:\n    print("Está quente")',explain:js?'if significa “se”. Use === para comparar igualdade. O código entre chaves só executa quando a comparação é verdadeira.':'if significa “se”. Use == para comparar igualdade. O bloco indentado só executa quando a comparação é verdadeira.',question:'Que informação diferencia uma posição vazia de uma posição com sucata?'},
 {title:'Dê um nome à informação',body:'Uma variável guarda um valor para você consultar depois. Ela pode ajudar a planejar uma decisão antes de agir.',example:js?'const distancia = 12;\nconsole.log(distancia);':'distancia = 12\nprint(distancia)',explain:js?'const cria um nome cujo valor não será reatribuído. console.log mostra o valor no console.':'O sinal = atribui um valor a um nome. print mostra esse valor no console.',question:'A bateria atual permite fazer todo o caminho? O que poderia mudar seu plano?'},
 {title:'Planeje antes de executar',body:'Uma rota é uma sequência de decisões. Inspecione o mapa, observe obstáculos e separe a tarefa em chegar ao destino e entregar as peças.',example:`await robot.deposit()${js?';':''}`,explain:'deposit transfere todas as peças carregadas para o depósito, quando Nilo está sobre ele. Cada nova execução reinicia a tentativa.',question:'Existe outro caminho quando a passagem mais curta está bloqueada?'},
 {title:'Repita enquanto fizer sentido',body:'Um laço while repete um bloco enquanto uma condição continuar verdadeira. Algo precisa mudar para que o laço termine.',example:js?'let tentativas = 0;\nwhile (tentativas < 3) {\n    tentativas++;\n}':'tentativas = 0\nwhile tentativas < 3:\n    tentativas += 1',explain:'A condição é verificada novamente a cada repetição. Sem uma forma de terminar, o programa pode ficar preso no laço.',question:'Que mudança no sensor poderia indicar que a pilha acabou?'},
 {title:'Junte as peças do seu raciocínio',body:'Agora você pode combinar os conceitos que aprendeu. Uma função também pode dar nome a uma pequena rotina reutilizável.',example:js?'async function anunciar() {\n    console.log("Pronto!");\n}\nawait anunciar();':'async def anunciar():\n    print("Pronto!")\n\nawait anunciar()',explain:'Rotinas que aguardam ações usam async e são chamadas com await. Você pode resolver a missão com ou sem funções.',question:'Quais etapas precisam acontecer, e em que ordem, antes de o gerador voltar a funcionar?'}
 ];return Object.hasOwn(NATIVE_LANGUAGES,language)?nativeLesson(index,language,lessons[index]):lessons[index];}

export function upgradeSave(raw={}){
 const out={mission:0,completed:[],drafts:{},programs:Object.fromEntries(Object.keys(LANGUAGES).map(language=>[language,{}])),hints:{},language:'python',sound:false,music:true,musicVolume:35,effectsVolume:35,track:0,onboardingVersion:0};
 if(!raw||typeof raw!=='object')return out;
 out.completed=[...new Set((Array.isArray(raw.completed)?raw.completed:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<8))];
 out.mission=Number.isInteger(raw.mission)?Math.max(0,Math.min(7,raw.mission)):0;
 for(const lang of Object.keys(LANGUAGES))for(let i=0;i<8;i++){const text=raw.programs?.[lang]?.[i]??(lang==='python'?raw.drafts?.[i]:undefined);if(typeof text==='string')out.programs[lang][i]=text.slice(0,20000);}
 for(let i=0;i<8;i++)out.hints[i]=Math.max(0,Math.min(4,Number(raw.hints?.[i])||0));
 if(Object.hasOwn(LANGUAGES,raw.language))out.language=raw.language;
 out.sound=raw.sound===true;out.music=raw.music!==false;
 for(const name of['musicVolume','effectsVolume'])if(Number.isFinite(raw[name]))out[name]=Math.max(0,Math.min(100,raw[name]));
 out.track=Number.isInteger(raw.track)?Math.max(0,Math.min(2,raw.track)):0;
 out.onboardingVersion=raw.onboardingVersion===2?2:0;return out;
}
