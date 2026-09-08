import{test}from'node:test';
import assert from'node:assert/strict';
import{readFile}from'node:fs/promises';
import{fileURLToPath}from'node:url';
import{loadPyodide}from'../public/vendor/pyodide/pyodide.mjs';
import{MISSIONS,createState,applyAction,objective}from'../public/js/engine.js';

test('Colisão preserva posição e bateria',()=>{const s=createState(5);assert.throws(()=>applyAction(s,'move',['west']),/bloqueado/);assert.equal(s.x,5);assert.equal(s.battery,100);});
test('Sensor e coleta distinguem vazio, peça e pilha',()=>{const s=createState(6);assert.equal(applyAction(s,'inspect').result,'scrap');for(let i=0;i<5;i++)applyAction(s,'collect');assert.equal(applyAction(s,'inspect').result,'empty');assert.equal(s.inventory,5);assert.throws(()=>applyAction(s,'collect'),/Não há sucata/);assert.equal(s.inventory,5);});
test('Energia, direção inválida e estações têm pré-condições',()=>{const s=createState(0);assert.throws(()=>applyAction(s,'move',['banana']),/Direção/);assert.throws(()=>applyAction(s,'deposit'),/depósito/);assert.throws(()=>applyAction(s,'repair'),/gerador/);s.battery=3;assert.throws(()=>applyAction(s,'move',['east']),/Energia/);assert.equal(s.x,1);assert.equal(s.battery,3);});
test('Reiniciar não carrega inventário nem estado de outra tentativa',()=>{const a=createState(1);applyAction(a,'move',['east']);applyAction(a,'collect');const b=createState(1);assert.equal(b.inventory,0);assert.equal(b.scrap['4,4'],1);assert.equal(objective(b),false);});

test('CPython executa as oito missões, funções, variáveis, condições e erros reais',async t=>{
 const py=await loadPyodide({indexURL:fileURLToPath(new URL('../public/vendor/pyodide/',import.meta.url)),stdout:()=>{},stderr:()=>{}});
 const prelude=await readFile(new URL('../public/python/python_runtime.py',import.meta.url),'utf8');let state,actions=[];
 py.registerJsModule('cidade_bridge',{async action(method,args,line,variables){actions.push({method,line,variables:JSON.parse(variables)});return JSON.stringify(applyAction(state,method,JSON.parse(args)).result);}});
 const programs=[
  'await robot.move("east")\nawait robot.move("east")',
  'await robot.move("east")\nawait robot.collect()',
  'for passo in range(4):\n    await robot.move("east")\n    await robot.collect()',
  'for passo in range(5):\n    await robot.move("east")\n    if await robot.inspect() == "scrap":\n        await robot.collect()',
  'energia = await robot.battery()\nif energia < 20:\n    await robot.move("west")\n    await robot.recharge()\nawait robot.move("north")\nfor passo in range(5):\n    await robot.move("east")\nawait robot.move("south")',
  'for passo in range(2):\n    await robot.move("south")\nfor passo in range(2):\n    await robot.move("west")\nawait robot.deposit()',
  'while await robot.inspect() == "scrap":\n    await robot.collect()',
  'async def coletar_corredor():\n    for passo in range(5):\n        await robot.move("east")\n        if await robot.inspect() == "scrap":\n            await robot.collect()\nawait coletar_corredor()\nawait robot.move("east")\nawait robot.move("south")\nawait robot.repair()'
 ];
 async function execute(code){const globals=py.runPython('dict()');try{await py.runPythonAsync(prelude,{globals});return await py.runPythonAsync(code,{globals,filename:'programa.py'});}finally{py.runPython('import sys; sys.settrace(None)');globals.destroy();}}
 for(let i=0;i<MISSIONS.length;i++)await t.test(`Missão ${i+1}: ${MISSIONS[i].title}`,async()=>{state=createState(i);actions=[];await execute(programs[i]);assert.equal(objective(state),true);assert.ok(state.battery>=0);assert.ok(actions.every(a=>Number.isInteger(a.line)&&a.line>0));if(i===4)assert.ok(actions.some(a=>a.variables.energia==='14'));});
 await t.test('Sintaxe inválida falha antes de mover o robô',async()=>{state=createState(0);await assert.rejects(()=>execute('for passo in range(3)\n    await robot.move("east")'),/SyntaxError/);assert.equal(state.x,1);});
 await t.test('Laço sem parada aciona o limite de execução',async()=>{state=createState(0);await assert.rejects(()=>execute('while True:\n    pass'),/15.000/);});
 await t.test('Erro do mundo chega ao programa Python',async()=>{state=createState(0);await assert.rejects(()=>execute('await robot.collect()'),/Não há sucata/);});
 await t.test('Conclusão só depende do resultado, sem exigir uma forma de código',async()=>{state=createState(0);await execute('passos = ["east", "east"]\nfor direcao in passos:\n    await robot.move(direcao)');assert.ok(objective(state));});
});
