import {Worker} from 'node:worker_threads';
// Opt-in and a fixed loopback listener. No inherited MCP credentials in the
// worker environment. This is event-loop isolation, not an OS security sandbox.
const names=['PATH','HOME','LANG','LC_ALL','CORPUS_PUBLIC_ORIGINS_FILE','CORPUS_PUBLIC_ORIGINS_MAX_AGE_MS','CORPUS_REGISTRY','COGENTIA_REGISTRY','CORPUS_PUBLIC_BASE_URL','CORPUS_NODE_ID','CORPUS_PUBLIC_SEARCH_URL','CORPUS_DISCOVERY_STATE'];
export function startCorpusBrowserHost({root,env=process.env,port=Number(env.COGENTIA_CORPUS_EMBEDDED_PORT),onState=()=>{}}){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('invalid_corpus_embedded_port');
 if(!env.CORPUS_PUBLIC_ORIGINS_FILE)throw Error('corpus_origins_required');
 const workerEnv=Object.fromEntries(names.filter(k=>env[k]!==undefined).map(k=>[k,String(env[k])]));
 const worker=new Worker(new URL('./corpus-browser-worker.mjs',import.meta.url),{workerData:{root,port},env:workerEnv,execArgv:[],resourceLimits:{maxOldGenerationSizeMb:192,maxYoungGenerationSizeMb:32}});
 let closing=false;let closePromise;let exited=false;
 worker.on('message',onState);worker.on('error',error=>onState({kind:'failed',error:typeof error.code==='string'&&/^[A-Z0-9_]{1,80}$/.test(error.code)?error.code:'worker_error'}));worker.on('exit',code=>{exited=true;onState({kind:'exit',code});});
 return {close(){if(closePromise)return closePromise;if(exited)return Promise.resolve();closing=true;closePromise=new Promise(resolve=>{const timer=setTimeout(()=>worker.terminate(),5000);timer.unref();worker.once('exit',()=>{clearTimeout(timer);resolve();});worker.postMessage({kind:'close'});});return closePromise;},get closing(){return closing;}};
}
