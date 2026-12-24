#!/usr/bin/env node
/** #111: real ACP/CLI/SQLite diagnostic, isolated synthetic continuation. */
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {registerResolver,getClaim} from './lib/resolver-registry.js';

const scripts=dirname(fileURLToPath(import.meta.url));
const root=mkdtempSync(join(tmpdir(),'acp-capability-111-'));
const db=join(root,'isolated.sqlite');
const registry=join(root,'.cogentia.json');
const prior=process.env.COGENTIA_CONTINUATIONS_DB;
const env={PATH:process.env.PATH,HOME:root,COGENTIA_CONTINUATIONS_DB:db,COGENTIA_REGISTRY:registry,
  CONTINUATION_ACP_TIMEOUT_MS:'5000',CONTINUATION_ACP_POLL_MS:'500',CONTINUATION_ACP_STREAM:'0'};
const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[join(scripts,'cogentia.js'),...args,'--json'],{env,cwd:root,encoding:'utf8',timeout:15000}));
let child;
try {
  writeFileSync(registry,JSON.stringify({repos:[]}));
  process.env.COGENTIA_CONTINUATIONS_DB=db;
  registerResolver(root,'synthetic-a',['corpus_research']);
  registerResolver(root,'synthetic-b',['image_view']);
  const emitted=cli('continuation','emit','--kind','judgment','--question','Synthetic diagnostic only','--required-capabilities','corpus_research,image_view');
  const id=emitted.continuation.id;
  assert.deepEqual(emitted.continuation.required_capabilities,['corpus_research','image_view']);
  const before=cli('continuation','inspect',id,'--resolver-diagnostic');
  assert.equal(before.resolver_diagnostic.status,'no_declared_capable_resolver');
  child=spawn(process.execPath,[join(scripts,'continuation-acp-server.js')],{cwd:root,env,stdio:['pipe','pipe','pipe']});
  const closed=once(child,'close');
  let buffer='',stderr='';child.stderr.on('data',d=>stderr+=d.toString());
  const outcome=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('ACP fixture timed out: '+stderr.slice(-500))),25000);
    const finish=(fn,value)=>{clearTimeout(timer);fn(value)};
    child.once('error',e=>finish(reject,e));
    child.once('close',code=>finish(reject,Error('ACP exited '+code)));
    child.stdout.on('data',d=>{
      buffer+=d.toString();let nl;
      while((nl=buffer.indexOf('\n'))!==-1){
        const line=buffer.slice(0,nl);buffer=buffer.slice(nl+1);let msg;
        try{msg=JSON.parse(line)}catch(e){finish(reject,e);return}
        if(msg.id===1){
          if(!msg.result?.sessionId){finish(reject,Error(JSON.stringify(msg)));return}
          // Reattaching cannot replace the persisted capability requirements.
          child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:2,method:'session/prompt',params:{sessionId:msg.result.sessionId,prompt:[],_meta:{requiredCapabilities:['corpus_research']}}})+'\n');
        }
        if(msg.id===2)finish(resolve,msg);
      }
    });
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:1,method:'session/load',params:{continuationId:id}})+'\n');
  });
  assert.equal(outcome.error?.data?.continuationErrorInfo,'resolution_timeout');
  assert.equal(outcome.error?.data?.continuationId,id);
  assert.deepEqual(outcome.error?.data?.resolverDiagnostic,before.resolver_diagnostic);
  assert.equal(outcome.error.data.resolverDiagnostic.availability_verified,false);
  child.kill();await closed;child=null;
  const after=cli('continuation','inspect',id);
  assert.deepEqual(after.continuation,before.continuation);
  assert.equal(getClaim(root,id),null);
  console.log('ACP SQLite resolver declaration diagnostic: PASS (real CLI, unchanged continuation, no claim)');
} finally {
  if(child){const closed=once(child,'close');child.kill();await closed;}
  if(prior===undefined)delete process.env.COGENTIA_CONTINUATIONS_DB;else process.env.COGENTIA_CONTINUATIONS_DB=prior;
  rmSync(root,{recursive:true,force:true});
}
