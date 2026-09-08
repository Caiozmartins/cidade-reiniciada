import {parse} from '../vendor/acorn/acorn.mjs';

export function checkJavaScript(code) {
 try { parse('async function cidade_programa(robot, console) {\n"use strict";\n'+code+'\n}', {ecmaVersion:'latest'}); return null; }
 catch(error) {
  const lines=code.split('\n'),line=Math.max(1,Math.min(lines.length,(error.loc?.line||3)-2));
  const atEnd=(error.loc?.line||3)-2>lines.length;
  return {message:'SyntaxError: '+(atEnd?'Unexpected EOF — confira o fechamento dos blocos.':error.message.replace(/ \(\d+:\d+\)$/, '')),line,column:atEnd?lines[line-1].length+1:(error.loc?.column||0)+1,phase:'compiling'};
 }
}

export function createJavaScriptRunner(send){
 const requests=new Map();let seq=0,active=null;
 return async function receive(data){
  if(data.type==='result'){
   const pending=requests.get(data.id);if(!pending||pending.run!==active||(data.runId!==undefined&&data.runId!==pending.run.id))return;
   requests.delete(data.id);pending.call.settled=true;
   data.error?pending.reject(Object.assign(new Error(data.error),pending.call.location)):pending.resolve(data.result);return;
  }
  if(data.type==='unhandled-error'){active?.rejectUnhandled(data.error);return;}
  if(data.type!=='run'||active)return;
  const run={id:data.runId,closed:false,prints:0,calls:[],rejectUnhandled:null};active=run;
  const emit=(type,details={})=>{if(!run.closed)send({type,runId:run.id,...details});};
  const unhandled=new Promise((_,reject)=>{run.rejectUnhandled=reject;});
  function action(method,args){
   const match=(new Error().stack||'').match(/programa\.js:(\d+):(\d+)/);
   const call={location:{line:match?Math.max(1,Number(match[1])-3):0,column:Number(match?.[2])||0},settled:false,promise:null};run.calls.push(call);
   const overLimit=run.calls.length>1500;
   function start(){
    if(!call.promise)call.promise=new Promise((resolve,reject)=>{
     if(run.closed)return;
     if(overLimit){call.settled=true;reject(Object.assign(new Error('Limite de 1.500 chamadas. Verifique a condição de parada do seu laço.'),call.location));return;}
     const id=++seq;requests.set(id,{run,call,resolve,reject});
     try{emit('action',{id,method,args,...call.location,variables:{}});}
     catch(error){requests.delete(id);call.settled=true;reject(Object.assign(new Error(String(error?.message||error)),call.location));}
    });
    return call.promise;
   }
   // A command begins when awaited, returned to an async caller, or consumed
   // through Promise helpers. Unused commands remain visible even after fast replies.
   return Object.freeze({then(resolve,reject){return start().then(resolve,reject);},catch(reject){return start().catch(reject);},finally(callback){return start().finally(callback);}});
  }
  const robot=Object.freeze(Object.fromEntries(['move','collect','inspect','battery','inventory','position','recharge','deposit','repair'].map(name=>[name,(...args)=>action(name,args)])));
  const print=(...args)=>{if(run.prints++<80)emit('print',{text:args.map(value=>{if(value===null||typeof value!=='object')return String(value);try{return JSON.stringify(value)??String(value);}catch{return String(value);}}).join(' ').slice(0,1000)});};
  const consoleProxy=Object.freeze({log:print,warn:print,error:print});
  try{
   const syntax=checkJavaScript(data.code);if(syntax){emit('error',syntax);return;}
   const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
   const fn=new AsyncFunction('robot','console','"use strict";\n'+data.code+'\n//# sourceURL=programa.js');
   await Promise.race([(async()=>{await fn(robot,consoleProxy);await new Promise(resolve=>setTimeout(resolve,0));})(),unhandled]);
   const pending=run.calls.find(call=>!call.settled);
   if(pending)throw Object.assign(new Error('Há uma ação sem espera. Use await antes dos comandos de Nilo.'),pending.location);
   emit('done');
  }catch(error){const location=(error?.stack||'').match(/programa\.js:(\d+):(\d+)/);emit('error',{message:error?.stack||String(error),line:error?.line||(location?Math.max(1,Number(location[1])-3):0),column:error?.column||Number(location?.[2])||0,phase:'executing'});}
  finally{run.closed=true;active=null;for(const [id,pending] of requests)if(pending.run===run)requests.delete(id);}
 };
}
