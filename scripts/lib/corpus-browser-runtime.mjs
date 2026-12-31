// Shared implementation; neither a systemd unit nor a process-global signal handler.
import {createPublicResourceReader,readPublicOriginAttestation,observeCorpusStartupSource} from './corpus-file-browser.js';
import {createCorpusRequestHandler} from './corpus-file-browser-http.js';
import {createDiscoveryObserver} from './corpus-discovery-observer.js';
import {createPublicCorpusGraph} from './corpus-public-graph.js';
import {createPublicPortalSearch} from './corpus-portal-navigation.js';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';

export function createCorpusRuntime({root,env,port}) {
 const originFile=env.CORPUS_PUBLIC_ORIGINS_FILE;
 if(!originFile)throw Error('CORPUS_PUBLIC_ORIGINS_FILE is required');
 const admittedOrigins=()=>readPublicOriginAttestation(JSON.parse(readFileSync(originFile,'utf8')),{maxAgeMs:Number(env.CORPUS_PUBLIC_ORIGINS_MAX_AGE_MS||86400000)});
 admittedOrigins();
 const reader=createPublicResourceReader({root,registryPath:env.CORPUS_REGISTRY||env.COGENTIA_REGISTRY,admittedOrigins});
 const startupSource=observeCorpusStartupSource(root,reader);
 const publicBaseUrl=env.CORPUS_PUBLIC_BASE_URL||(env.CORPUS_NODE_ID==='fracta2'?'https://corpus.fractavolta.com':undefined);
 const observationFile=env.CORPUS_DISCOVERY_STATE||(port===8799?join(dirname(originFile),'discovery-counts.json'):null);
 const observerError=()=>console.error('Corpus discovery observer: aggregate state unavailable');
 let observer;
 if(observationFile)try{observer=createDiscoveryObserver({file:observationFile,base:publicBaseUrl,onError:observerError});}catch{observerError();}
 const flush=()=>{try{observer?.flush();}catch{observerError();}};
 const timer=observer?setInterval(flush,60000):null;timer?.unref();
 const handle=createCorpusRequestHandler(reader,{workGraph:createPublicCorpusGraph(reader,{baseUrl:env.CORPUS_PUBLIC_SEARCH_URL||'http://127.0.0.1:8790',node:env.CORPUS_NODE_ID||'unspecified'}),search:createPublicPortalSearch(reader,{baseUrl:env.CORPUS_PUBLIC_SEARCH_URL||'http://127.0.0.1:8790'}),nodeId:env.CORPUS_NODE_ID||'unspecified',publicBaseUrl,startupSource,indexCache:join(homedir(),'.local/state/cogentia/book-indexes'),observeRequest:observer?.observe,onError:()=>console.error('Corpus File Browser: request failed')});
 return {handle,close(){if(timer)clearInterval(timer);flush();}};
}
