#!/usr/bin/env node
import http from 'node:http';
import { verifyPublicOrigins } from './lib/corpus-file-browser.js';
import { readDiscoveryReport } from './lib/corpus-discovery-observer.js';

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
const port=Number(process.env.CORPUS_PORT || 8799);
if(!Number.isInteger(port) || port<0 || port>65535) throw Error('invalid_port');
const {createCorpusRuntime}=await import('./lib/corpus-browser-runtime.mjs');
const runtime=createCorpusRuntime({root:process.cwd(),env:process.env,port});
const server=http.createServer(runtime.handle);
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{
  server.close(()=>{runtime.close();process.exit(0);});
});
server.listen(port,'127.0.0.1',()=>console.log('Corpus File Browser listening on 127.0.0.1:'+server.address().port));
