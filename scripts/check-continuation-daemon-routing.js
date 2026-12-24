#!/usr/bin/env node
/** #111/#305: recover transport invariants of PR #306 without reopening legacy routes. */
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {acquirePacketClaim,currentPacketClaim} from './lib/continuation-packet-claim.js';
import {continuationRevision,resolveClaimedContinuation,inspectContinuationPacketCoordination} from './lib/continuation-terminal-settlement.js';
import {createMcpCore} from './lib/cogentia-mcp-core.js';

const scripts=dirname(fileURLToPath(import.meta.url));
const root=mkdtempSync(join(tmpdir(),'routing-http-111-'));
const db=join(root,'isolated.sqlite'),registry=join(root,'.cogentia.json');
const token='synthetic-routing-admin';
const previous=process.env.COGENTIA_CONTINUATIONS_DB;
const env={PATH:process.env.PATH,HOME:root,COGENTIA_CONTINUATIONS_DB:db,COGENTIA_REGISTRY:registry,
  COGENTIA_DATA_DIR:join(root,'data'),COGENTIA_ADMIN_TOKEN:token,COGENTIA_EMBED_MCP:'0',COGENTIA_MCP_ALLOW_MUTATE:'0'};
const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[join(scripts,'cogentia.js'),'continuation',...args,'--json'],{env,cwd:root,encoding:'utf8',timeout:15000}));
let child,closed;
try {
  writeFileSync(registry,JSON.stringify({repos:[]}));
  process.env.COGENTIA_CONTINUATIONS_DB=db;
  const listener=net.createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');
  const port=listener.address().port;listener.close();await once(listener,'close');
  const base='http://127.0.0.1:'+port;
  child=spawn(process.execPath,[join(scripts,'cogentia.js'),'daemon','--host','127.0.0.1','--port',String(port)],{cwd:root,env,stdio:['ignore','pipe','pipe']});
  closed=once(child,'close');let log='';for(const stream of [child.stdout,child.stderr])stream.on('data',d=>{log=(log+d).slice(-2000)});
  let ready=false;
  for(let n=0;n<80;n++){
    if(child.exitCode!==null)throw Error('fixture daemon exited: '+log);
    try{if((await fetch(base+'/service-info',{signal:AbortSignal.timeout(500)})).ok){ready=true;break}}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(ready,true,log);
  const publicCore=createMcpCore({COGENTIA_DAEMON_URL:base,COGENTIA_MCP_VIEW:'public'});
  const privateCore=createMcpCore({COGENTIA_DAEMON_URL:base,COGENTIA_MCP_VIEW:'full',COGENTIA_ADMIN_TOKEN:token});
  // The old public next-preview and private JSONL routing-history were superseded.
  for(const name of ['cogentia_continuation_next_preview','cogentia_continuation_routing_history']){
    assert.equal(publicCore.tools.some(t=>t.name===name),false);
    assert.equal(privateCore.tools.some(t=>t.name===name),false);
  }
  for(const route of ['/api/cli/continuation/next-preview','/api/cli/continuation/routing-history']){
    const r=await fetch(base+route,{headers:{'X-Cogentia-Entry':'public'}});assert.equal(r.status,403);
  }
  const ids=[];
  for(let i=0;i<2;i++){
    const c=cli('emit','--kind','judgment','--question','Synthetic answer '+i,'--required-capabilities','Judgement','--context-json',JSON.stringify({private_token:'synthetic-not-for-public'})).continuation;
    ids.push(c.id);const ref=c.return_contract.result_ref;
    const witness=acquirePacketClaim(root,c.id,'fixture-judge',{leaseMs:60000}).claim;
    const revision=continuationRevision(root,c.id);
    const before=await publicCore.callTool('cogentia_continuation_inspect',{id:c.id});
    assert.equal(before.continuation.id,c.id);
    assert.equal(before.continuation.context.private_token,undefined);
    const denied=await fetch(base+'/api/ops/continuations/resolve?view=full',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id:c.id,decision:'legacy terminal must fail'})});
    assert.equal(denied.status,409);assert.equal((await denied.json()).error,'cop_v1_claim_requires_guarded_terminal');
    assert.equal(continuationRevision(root,c.id),revision);
    assert.equal(currentPacketClaim(root,c.id).claim_id,witness.claim_id);
    // Synthetic local settlement only; no real COP admission or external effect.
    const settled=resolveClaimedContinuation(root,c.id,{witness,expectedSha256:revision,decision:'fixture-answer-'+i,reason:'synthetic result',authorize:()=>({ok:true,test_fixture:true})});
    assert.equal(settled.ok,true);assert.equal(settled.receipt.claim_id,witness.claim_id);
    assert.equal(settled.receipt.delivery_confirmed,false);
    const returned=await privateCore.callTool('cogentia_continuation_inspect',{id:c.id});
    assert.equal(returned.continuation.id,c.id);assert.equal(returned.continuation.status,'resolved');
    assert.equal(returned.continuation.resolution.return_state.result_ref,ref);
    assert.equal(returned.continuation.resolution.return_state.result_available,true);
    assert.equal(returned.continuation.resolution.return_state.delivered,false);
    assert.equal(inspectContinuationPacketCoordination(root,c.id).status,'completed');
  }
  assert.notEqual(ids[0],ids[1]);
  console.log('HTTP/MCP routing regression PASS: two fenced returns, no legacy bypass, no public routing endpoint, no delivery assertion');
} finally {
  if(child){child.kill();await closed;}
  if(previous===undefined)delete process.env.COGENTIA_CONTINUATIONS_DB;else process.env.COGENTIA_CONTINUATIONS_DB=previous;
  rmSync(root,{recursive:true,force:true});
}
