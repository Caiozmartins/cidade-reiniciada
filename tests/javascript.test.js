import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createJavaScriptRunner} from '../public/js/javascript-runtime.js';
import {createState,applyAction,objective,MISSIONS} from '../public/js/engine.js';
import {upgradeSave,starterFor,LANGUAGES,hintsFor,lessonFor} from '../public/js/languages.js';

const programs=[
 'await robot.move("east");\nawait robot.move("east");',
 'await robot.move("east");\nawait robot.collect();',
 'for (let passo=0; passo<4; passo++) {\n  await robot.move("east");\n  await robot.collect();\n}',
 'for (let passo=0; passo<5; passo++) {\n  await robot.move("east");\n  if (await robot.inspect() === "scrap") await robot.collect();\n}',
 'const energia=await robot.battery();\nif (energia<20) { await robot.move("west"); await robot.recharge(); }\nawait robot.move("north");\nfor (let passo=0; passo<5; passo++) await robot.move("east");\nawait robot.move("south");',
 'for (let passo=0; passo<2; passo++) await robot.move("south");\nfor (let passo=0; passo<2; passo++) await robot.move("west");\nawait robot.deposit();',
 'while (await robot.inspect() === "scrap") { await robot.collect(); }',
 'async function coletar() {\nfor (let passo=0; passo<5; passo++) {\n await robot.move("east");\n if (await robot.inspect() === "scrap") await robot.collect();\n}\n}\nawait coletar();\nawait robot.move("east");\nawait robot.move("south");\nawait robot.repair();'
];

async function execute(code,mission=0){const state=createState(mission),events=[];let runner;runner=createJavaScriptRunner(message=>{events.push(message);if(message.type==='action')queueMicrotask(()=>{try{const action=applyAction(state,message.method,message.args);runner({type:'result',id:message.id,result:action.result});}catch(e){runner({type:'result',id:message.id,error:e.message});}});});await runner({type:'run',runId:1,code});return {state,events};}
for(let i=0;i<8;i++)test(`JavaScript real: missão ${i+1} — ${MISSIONS[i].title}`,async()=>{const{state,events}=await execute(programs[i],i);assert.ok(objective(state));assert.equal(events.at(-1).type,'done');assert.ok(events.filter(e=>e.type==='action').every(e=>e.line>0));});
test('Linhas no editor correspondem ao código do jogador',async()=>{const{events}=await execute('// comentário\nawait robot.move("east");\nawait robot.move("east");');assert.deepEqual(events.filter(e=>e.type==='action').map(e=>e.line),[2,3]);});
test('JS: erro de sintaxe e erro de execução preservam diagnóstico',async()=>{const invalid=await execute('for (let i=0; i<3; i++ { }');assert.match(invalid.events.at(-1).message,/SyntaxError/);assert.equal(invalid.state.steps,0);const empty=await execute('await robot.collect();');assert.match(empty.events.at(-1).message,/Não há sucata/);assert.equal(empty.events.at(-1).type,'error');});
test('JS: console mostra valores e laço com ações tem limite',async()=>{const output=await execute('const energia = await robot.battery();\nconsole.log(energia);');assert.equal(output.events.find(e=>e.type==='print').text,'100');const loop=await execute('while (true) await robot.inspect();');assert.match(loop.events.at(-1).message,/1.500/);});
test('Um Worker de JavaScript ocupado pode ser descartado',async()=>{const path=new URL('../public/js/javascript-runtime.js',import.meta.url).href;const worker=new Worker(`const {parentPort}=require('node:worker_threads');(async()=>{const {createJavaScriptRunner}=await import(${JSON.stringify(path)});parentPort.postMessage('ready');createJavaScriptRunner(m=>parentPort.postMessage(m))({type:'run',runId:1,code:'while(true) {}'});})();`,{eval:true});try{await new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);});const result=await worker.terminate();assert.equal(typeof result,'number');}finally{await worker.terminate();}});
test('Migração mantém conquistas e código Python anterior; JS tem rascunho separado',()=>{const old={mission:3,completed:[0,1,2],drafts:{0:'await robot.move("east")',3:'meu_codigo = 1'},hints:{3:2},sound:true};const migrated=upgradeSave(old);assert.deepEqual(migrated.completed,[0,1,2]);assert.equal(migrated.mission,3);assert.equal(migrated.programs.python[3],'meu_codigo = 1');assert.deepEqual(migrated.programs.javascript,{});assert.equal(migrated.hints[3],2);assert.equal(migrated.onboardingVersion,0);migrated.programs.javascript[3]='let meuCodigo = 2;';migrated.language='javascript';const again=upgradeSave(migrated);assert.equal(again.programs.python[3],'meu_codigo = 1');assert.equal(again.programs.javascript[3],'let meuCodigo = 2;');assert.equal(again.language,'javascript');});
test('Configuração inválida não seleciona linguagem inexistente nem volume fora do limite',()=>{const s=upgradeSave({language:'toString',musicVolume:900,effectsVolume:-10,completed:[0,0,23],programs:null});assert.equal(s.language,'python');assert.equal(s.musicVolume,100);assert.equal(s.effectsVolume,0);assert.deepEqual(s.completed,[0]);});
test('Materiais de JavaScript não ensinam sintaxe Python',()=>{for(let i=0;i<8;i++){assert.equal(typeof starterFor(i,'javascript'),'string');assert.ok(!starterFor(i,'javascript').includes('range('));assert.ok(!lessonFor(i,'javascript').example.includes('range('));assert.equal(hintsFor(i,'javascript').length,4);}assert.equal(LANGUAGES.javascript.extension,'js');});
