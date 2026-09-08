/* Classic worker compatible with pinned Pyodide 0.28.2. All assets are same-origin. */
let python,prelude,formatPython,startPythonDiagnostics,stopPythonDiagnostics,requests=new Map(),seq=0,runId=0,prints=0,running=false,missingAwait=null;
const send=(type,data={})=>postMessage({type,runId,...data});
const ready=(async()=>{
 try{
  importScripts('../vendor/pyodide/pyodide.js');
  python=await loadPyodide({indexURL:new URL('../vendor/pyodide/',self.location.href).href,stdout:()=>{},stderr:()=>{}});
  const response=await fetch('../python/python_runtime.py');if(!response.ok)throw Error('Biblioteca de comandos indisponível.');prelude=await response.text();
  const formatResponse=await fetch('../python/python_format.py');if(!formatResponse.ok)throw Error('Organizador de código indisponível.');
  const formatGlobals=python.runPython('dict()');
  try{python.runPython(await formatResponse.text(),{globals:formatGlobals});formatPython=formatGlobals.get('organize_python');}finally{formatGlobals.destroy();}
  python.registerJsModule('cidade_bridge',{
    action(method,args,line,variables){return new Promise((resolve,reject)=>{const id=++seq;requests.set(id,{resolve,reject});send('action',{id,method,args:JSON.parse(args),line,variables:JSON.parse(variables)});});},
    unawaited(message,line){missingAwait??={message,line};}
  });
  const diagnosticsResponse=await fetch('../python/python_diagnostics.py');if(!diagnosticsResponse.ok)throw Error('Diagnósticos Python indisponíveis.');
  const diagnosticsGlobals=python.runPython('dict()');
  try{python.runPython(await diagnosticsResponse.text(),{globals:diagnosticsGlobals});startPythonDiagnostics=diagnosticsGlobals.get('start_diagnostics');stopPythonDiagnostics=diagnosticsGlobals.get('stop_diagnostics');}finally{diagnosticsGlobals.destroy();}
  python.setStdout({batched(text){if(prints++<80)send('print',{text:text.slice(0,1000)});}});
  python.setStderr({batched(text){if(prints++<80)send('warning',{text:text.slice(0,1000)});}});
  send('ready');return true;
 }catch(e){send('init-error',{message:String(e.message||e)});return false;}
})();
self.onmessage=async({data})=>{
 if(data.type==='result'){
  const pending=requests.get(data.id);if(!pending)return;requests.delete(data.id);if(data.error)pending.reject(new Error(data.error));else pending.resolve(JSON.stringify(data.result??null));return;
 }
 if(data.type==='format'){
  if(running||!await ready)return;
  try{postMessage({type:'formatted',id:data.id,...JSON.parse(formatPython(data.code))});}
  catch{postMessage({type:'formatted',id:data.id,ok:false,message:'Não foi possível organizar. Selecione as linhas e use Indentar ou Recuar.'});}
  return;
 }
 if(data.type!=='run'||running)return;
 running=true;
 if(!await ready){running=false;return;}
 runId=data.runId;prints=0;missingAwait=null;let globals,result,failure;
 try{
  startPythonDiagnostics();
  globals=python.runPython('dict()');await python.runPythonAsync(prelude,{globals});
  result=await python.runPythonAsync(data.code,{globals,filename:'programa.py',return_mode:'none'});
 }catch(e){failure={message:String(e.message||e)};}
 finally{
  try{python.runPython('import sys; sys.settrace(None)');if(typeof result?.destroy==='function')result.destroy();globals?.destroy();python.runPython('import gc as _cidade_gc; _cidade_gc.collect()');}
  finally{stopPythonDiagnostics();running=false;}
 }
 if(failure)send('error',failure);
 else if(missingAwait)send('error',missingAwait);
 else send('done');
};
