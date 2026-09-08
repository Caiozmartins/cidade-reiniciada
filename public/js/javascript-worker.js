import {createJavaScriptRunner} from './javascript-runtime.js';
const receive=createJavaScriptRunner(message=>postMessage(message));
self.onmessage=({data})=>receive(data);
self.addEventListener('unhandledrejection',event=>{event.preventDefault();receive({type:'unhandled-error',error:event.reason});});
postMessage({type:'ready'});
