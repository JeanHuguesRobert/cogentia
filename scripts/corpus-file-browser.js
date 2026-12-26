#!/usr/bin/env node
import { createPublicResourceReader, verifyPublicOrigins, readPublicOriginAttestation, observeCorpusStartupSource } from './lib/corpus-file-browser.js';
import { createCorpusFileBrowser } from './lib/corpus-file-browser-http.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createDiscoveryObserver, readDiscoveryReport } from './lib/corpus-discovery-observer.js';
import { createPublicPortalSearch } from './lib/corpus-portal-navigation.js';

const registryPath=process.env.CORPUS_REGISTRY || process.env.COGENTIA_REGISTRY;
if(process.argv[2]==='--discovery-report'){
  const file=process.argv[3]||process.env.CORPUS_DISCOVERY_STATE||'/var/lib/cogentia/state/public-corpus/discovery-counts.json';
  console.log(JSON.stringify(readDiscoveryReport(file),null,2));
  process.exit(0);
}

if (process.argv[2] === '--verify-origins') {
  console.log(JSON.stringify(verifyPublicOrigins({root:process.cwd(),registryPath}),null,2));
  process.exit(0);
}
const originFile=process.env.CORPUS_PUBLIC_ORIGINS_FILE;
if(!originFile) throw Error('CORPUS_PUBLIC_ORIGINS_FILE is required (verified public repository origins)');
const admittedOrigins=()=>readPublicOriginAttestation(JSON.parse(readFileSync(originFile,'utf8')), {maxAgeMs:Number(process.env.CORPUS_PUBLIC_ORIGINS_MAX_AGE_MS || 86400000)});
admittedOrigins();
const reader=createPublicResourceReader({root:process.cwd(),registryPath,admittedOrigins});
const startupSource=observeCorpusStartupSource(process.cwd(),reader);
const port=Number(process.env.CORPUS_PORT || 8799);
if(!Number.isInteger(port) || port<0 || port>65535) throw Error('invalid_port');
const publicBaseUrl=process.env.CORPUS_PUBLIC_BASE_URL || (process.env.CORPUS_NODE_ID==='fracta2'?'https://corpus.fractavolta.com':undefined);
// Production instance only by default; ephemeral test instances never share its counters.
const observationFile=process.env.CORPUS_DISCOVERY_STATE || (port===8799?join(dirname(originFile),'discovery-counts.json'):null);
let observer;
const observerError=()=>console.error('Corpus discovery observer: aggregate state unavailable');
if(observationFile)try{observer=createDiscoveryObserver({file:observationFile,base:publicBaseUrl,onError:observerError});}catch{observerError();}
const server=createCorpusFileBrowser(reader,{search:createPublicPortalSearch(reader,{baseUrl:process.env.CORPUS_PUBLIC_SEARCH_URL || 'http://127.0.0.1:8790'}),nodeId:process.env.CORPUS_NODE_ID || 'unspecified',
  publicBaseUrl,startupSource,observeRequest:observer?.observe,
  onError:error=>console.error('Corpus File Browser:',error.message)});
if(observer){
  const flush=()=>{try{observer.flush();}catch{observerError();}};
  const timer=setInterval(flush,60000);timer.unref();
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{clearInterval(timer);server.close(()=>{flush();process.exit(0);});});
}
server.listen(port,'127.0.0.1',()=>console.log('Corpus File Browser listening on 127.0.0.1:'+server.address().port));
