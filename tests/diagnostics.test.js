import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {loadPyodide} from '../public/vendor/pyodide/pyodide.mjs';
import {diagnose,diagnosticHTML} from '../public/js/diagnostics.js';
import {checkJavaScript,createJavaScriptRunner} from '../public/js/javascript-runtime.js';
import {editorDocument} from '../public/js/editor-document.js';
import {LANGUAGES,upgradeSave,starterFor} from '../public/js/languages.js';
import {discoverRuntimes} from '../server/runtime-config.js';
import {NativeRun} from '../server/native-runner.js';
import {createState,applyAction} from '../public/js/engine.js';
import {java,go} from './native-programs.js';

test('Trocar a linguagem carrega sua sintaxe real e restaura apenas seu rascunho',()=>{
 const saved=upgradeSave(),starters=[];
 for(const language of Object.keys(LANGUAGES)){
  const doc=editorDocument(saved,language,0);starters.push(doc.code);
  assert.equal(doc.language,language);assert.equal(doc.fromDraft,false);assert.equal(doc.code,starterFor(0,language));
  saved.programs[language][0]=doc.code+'\n'+LANGUAGES[language].comment+' rascunho '+language;
 }
 assert.equal(new Set(starters).size,6);
 for(const language of Object.keys(LANGUAGES)){
  const doc=editorDocument(saved,language,0);assert.equal(doc.fromDraft,true);assert.ok(doc.code.endsWith('rascunho '+language));
  assert.ok(editorDocument(saved,language,1).code!==doc.code);
 }
 assert.equal(editorDocument(saved,'java',0).filename,'Programa.java');
 assert.match(editorDocument(saved,'go',0).command,/robot\.Move/);
 assert.match(editorDocument(saved,'swift',0).command,/^try /);
 assert.doesNotMatch(editorDocument(saved,'lua',0).command,/await/);
});

test('JavaScript informa linha e coluna de sintaxe inválida antes de qualquer ação',async()=>{
 const code='// exemplo\nawait robot.move("east");\nconst energia = ;';
 const syntax=checkJavaScript(code);assert.equal(syntax.line,3);assert.equal(syntax.column,17);
 const events=[];await createJavaScriptRunner(event=>events.push(event))({type:'run',runId:1,code});
 assert.equal(events.length,1);assert.equal(events[0].type,'error');
 const diagnostic=diagnose({language:'javascript',code,...events[0]});
 assert.match(diagnostic.detail,/“;”/);assert.equal(diagnostic.source,'const energia = ;');
 const open=diagnose({language:'javascript',code:'if (true) {\n console.log(1);',...checkJavaScript('if (true) {\n console.log(1);')});
 assert.equal(open.title,'Um bloco ficou aberto');
 assert.equal(checkJavaScript('async function testar() { return await robot.position(); }\nawait testar();'),null);
});

test('JavaScript preserva a linha de método inválido e do erro retornado pelo motor',async()=>{
 for(const [code,title,hint] of [['\nawait robot.mvoe("east");','Esse comando de Nilo não existe',/robot\.move/],['\nawait robot.move(east);','O nome “east” não foi definido',/"east"/],['\nawait robot.collect();','Não há peça para coletar',/inspect/]]){
  const events=[],state=createState(0);let runner;
  runner=createJavaScriptRunner(event=>{events.push(event);if(event.type==='action')queueMicrotask(()=>{try{runner({type:'result',id:event.id,result:applyAction(state,event.method,event.args).result});}catch(error){runner({type:'result',id:event.id,error:error.message});}});});
  await runner({type:'run',runId:1,code});const diagnostic=diagnose({language:'javascript',code,state,...events.at(-1)});
  assert.equal(diagnostic.line,2);assert.equal(diagnostic.title,title);assert.match(diagnostic.hint,hint);
 }
});

test('Diagnósticos Python são baseados nos erros de CPython real',async()=>{
 const py=await loadPyodide({indexURL:fileURLToPath(new URL('../public/vendor/pyodide/',import.meta.url)),stdout:()=>{},stderr:()=>{}});
 const prelude=await readFile(new URL('../public/python/python_runtime.py',import.meta.url),'utf8');
 py.registerJsModule('cidade_bridge',{async action(){return 'null';}});
 const samples=[
  ['for i in range(3)\n    print(i)','Faltam dois-pontos no fim do bloco',1],
  ['for i in range(3):\nprint(i)','Falta recuo dentro do bloco',2],
  ['await robot.mvoe("east")','Esse comando de Nilo não existe',1],
  ['await robot.move()','Os argumentos da chamada não conferem',1],
  ['await robot.move(east)','O nome “east” não foi definido',1],
  ['energia = 10\nprint(energia / 0)','Não é possível dividir por zero',2],
  ['print("sem fechar)','O texto ficou com aspas abertas',1]
 ];
 for(const [code,title,line] of samples){
  const globals=py.runPython('dict()');let message;
  try{await py.runPythonAsync(prelude,{globals});await py.runPythonAsync(code,{globals,filename:'programa.py'});}
  catch(error){message=String(error.message||error);}
  finally{py.runPython('import sys; sys.settrace(None)');globals.destroy();}
  assert.ok(message,'Esperava erro real: '+code);
  const diagnostic=diagnose({language:'python',message,code});
  assert.equal(diagnostic.title,title,message);assert.equal(diagnostic.line,line);
 }
});

test('Diagnósticos nativos específicos vêm de compiladores e interpretadores reais',{concurrency:4,timeout:60000},async t=>{
 const runtimes=await discoverRuntimes();
 const samples={
  lua:[['robot.mvoe("east")','Esse comando de Nilo não existe',/robot\.move/],['robot.move()','A direção do movimento é inválida',/"east"/],['for i = 1, 3 do\n print(i)','Um bloco ficou aberto',/end/]],
  java:[[java('Robot.move("east")'),'Falta ponto e vírgula',/;/],[java('Robot.mvoe("east");'),'Esse comando de Nilo não existe',/Robot\.move/],[java('Robot.move(east);'),'O nome “east” não foi definido',/"east"/],[java('int energia = "dez";'),'Os tipos dos valores são incompatíveis',/tipos/]],
  go:[[go('robot.move("east")'),'Esse comando de Nilo não existe',/robot\.Move/],[go('robot.Move(east)'),'O nome “east” não foi definido',/"east"/],[go('robot.Move()'),'Os argumentos da chamada não conferem',/"east"/]],
  swift:[['robot.move("east")','Falta try antes da ação',/try robot.move/],['try robot.mvoe("east")','Esse comando de Nilo não existe',/try robot.move/],['try robot.move(east)','O nome “east” não foi definido',/"east"/]]
 };
 await Promise.all(Object.entries(samples).map(([language,cases])=>t.test(language,{skip:!runtimes[language].available},async()=>{
  for(const [code,title,hint] of cases){
   const events=[];const run=new NativeRun({language,code,runId:1,runtime:runtimes[language],onEvent:event=>events.push(event)});await run.done;
   const error=events.at(-1);assert.equal(error.type,'error',JSON.stringify(error));
   const diagnostic=diagnose({language,code,...error});
   assert.equal(diagnostic.title,title,error.message);assert.match(diagnostic.hint,hint,error.message);assert.ok(diagnostic.line>0);
   if(language!=='lua')assert.ok(diagnostic.column>0,error.message);
  }
 })));
});

test('Worker Python exige await em todas as posições e preserva diagnósticos entre tentativas',async()=>{
 const python=await loadPyodide({indexURL:fileURLToPath(new URL('../public/vendor/pyodide/',import.meta.url)),stdout:()=>{},stderr:()=>{}});
 const events=[],location=new URL('../public/js/python-worker.js',import.meta.url),self={location};
 const context=vm.createContext({self,URL,console,importScripts(){},loadPyodide:async()=>python,fetch:async path=>({ok:true,text:()=>readFile(new URL(path,location),'utf8')}),postMessage(message){events.push(message);if(message.type==='action')queueMicrotask(()=>self.onmessage({data:{type:'result',id:message.id,result:message.method==='inspect'?'empty':null}}));}});
 vm.runInContext(await readFile(location,'utf8'),context);await vm.runInContext('ready',context);
 python.runPython('import sys, warnings\n_test_warning_hook = warnings._showwarnmsg_impl\n_test_warning_filters = warnings.filters\n_test_origin_depth = sys.get_coroutine_origin_tracking_depth()');
 let runId=0;
 const run=async code=>{
  events.length=0;await self.onmessage({data:{type:'run',runId:++runId,code}});
  assert.equal(python.runPython('warnings._showwarnmsg_impl is _test_warning_hook and warnings.filters is _test_warning_filters and sys.get_coroutine_origin_tracking_depth() == _test_origin_depth'),true);
 };
 for(const [code,line] of [
  ['# exemplo\nrobot.move("east")\nprint("fim")',2],
  ['robot.move("east")',1],
  ['print("início")\nrobot.move("east")',2],
  ['# consulta retida até a coleta de lixo\nconsulta = robot.inspect()\nprint("fim")',2],
  ['# a mesma consulta em outra tentativa\nconsulta = robot.inspect()\nprint("fim")',2],
  ['async def andar():\n    await robot.move("east")\nandar()',3]
 ]){
  await run(code);
  assert.equal(events.at(-1).type,'error',JSON.stringify(events));assert.match(events.at(-1).message,/never awaited/);
  assert.equal(events.at(-1).line,line);
  const diagnostic=diagnose({language:'python',code,...events.at(-1)});
  assert.equal(diagnostic.title,'Uma ação ficou sem await');assert.equal(diagnostic.source,code.split('\n')[line-1]);
  assert.equal(events.some(event=>event.type==='action'||event.type==='warning'),false,JSON.stringify(events));
  assert.equal(events.some(event=>event.type==='done'),false);
 }
 await run('energia = robot.battery()\nprint(energia < 5)');
 assert.equal(events.at(-1).type,'error');assert.equal(diagnose({language:'python',code:'energia = robot.battery()\nprint(energia < 5)',...events.at(-1)}).title,'Uma consulta ficou sem await');
 for(const [code,line] of [
  ['await robot.move("east")',1],
  ['async def andar():\n    await robot.move("east")\nawait andar()',2],
  ['consulta = robot.inspect()\nresultado = await consulta\nprint(resultado)',2],
  ['def andar():\n    return robot.move("east")\nawait andar()',3]
 ]){
  await run(code);
  assert.equal(events.at(-1).type,'done');const actions=events.filter(event=>event.type==='action');assert.equal(actions.length,1);assert.equal(actions[0].line,line);
 }
 const code='valor = 10\nprint(valor / 0)';await run(code);
 const diagnostic=diagnose({language:'python',code,...events.at(-1)});
 assert.equal(events.at(-1).type,'error');assert.match(diagnostic.raw,/ZeroDivisionError/);assert.equal(diagnostic.line,2);assert.equal(diagnostic.title,'Não é possível dividir por zero');
 await run('import warnings\nwarnings.warn("aviso comum", RuntimeWarning)');
 assert.equal(events.at(-1).type,'done');assert.ok(events.some(event=>event.type==='warning'&&event.text.includes('aviso comum')));
 events.length=0;await self.onmessage({data:{type:'format',id:7,code:'if True:\n  print("fim")'}});
 assert.equal(events.at(-1).type,'formatted');assert.equal(events.at(-1).ok,true);
});

test('Terminal escapa o código do usuário e permite navegar sem exibir a pilha por padrão',()=>{
 const diagnostic=diagnose({language:'javascript',code:'<img src=x onerror=alert(1)>',message:'SyntaxError: <script>alert(1)</script>',line:1,column:2,phase:'compiling'});
 const html=diagnosticHTML(diagnostic);
 assert.doesNotMatch(html,/<img|<script/);assert.match(html,/&lt;img/);assert.match(html,/<details><summary>Mensagem original/);
 assert.match(html,/data-error-line="1" data-error-column="2"/);assert.match(html,/Ir para a linha 1/);
});

test('Erro sem localização não inventa uma linha e erro de ação mostra o estado real',()=>{
 const diagnostic=diagnose({language:'swift',message:'A conexão com a execução local foi interrompida.',code:'try robot.move("east")'});
 assert.equal(diagnostic.line,0);assert.doesNotMatch(diagnosticHTML(diagnostic),/data-error-line/);
 const collision=diagnose({language:'java',message:'O caminho está bloqueado. Observe o mapa e tente outra direção.',code:java('Robot.move("west");'),line:4,state:{x:5,z:4}});
 assert.equal(collision.kind,'action');assert.match(collision.detail,/coluna 5, linha 4/);
});
