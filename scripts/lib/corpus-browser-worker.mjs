// One HTTP listener in the MCP process, with a separate event loop for the
// existing synchronous Git reader. No request can select the entrypoint.
import http from 'node:http';
import {parentPort,workerData} from 'node:worker_threads';
const {root,port}=workerData;
let runtime,loading,active=0,closing=false;
const unavailable=res=>{if(!res.headersSent)res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store','X-Robots-Tag':'noindex'});res.end('Resource temporarily unavailable\n');};
const load=()=>loading??=(import('./corpus-browser-runtime.mjs').then(({createCorpusRuntime})=>{
 runtime=createCorpusRuntime({root,env:process.env,port});parentPort.postMessage({kind:'loaded'});return runtime;
}).catch(error=>{loading=null;throw error;}));
const server=http.createServer({requestTimeout:30000,headersTimeout:10000,keepAliveTimeout:2000},async(req,res)=>{
 if(closing||active>=8)return unavailable(res);
 active++;let released=false;const release=()=>{if(!released){released=true;active--;}};
 res.once('finish',release);res.once('close',release);
 try{const r=await load();if(!res.destroyed)await r.handle(req,res);}catch{if(!res.destroyed)unavailable(res);}
});
server.maxConnections=32;
server.on('error',()=>{parentPort.postMessage({kind:'failed'});parentPort.close();});
server.listen(port,'127.0.0.1',()=>parentPort.postMessage({kind:'listening',port:server.address().port}));
parentPort.on('message',message=>{
 if(message?.kind!=='close'||closing)return;closing=true;
 server.close(()=>{runtime?.close();parentPort.close();});server.closeIdleConnections();
});
