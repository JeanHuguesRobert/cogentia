import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {RECOVERY_PATH,createLocalMultiMcpRecoveryHandler,requestLocalMultiMcpRecovery} from './multimcp-resident-recovery-http.mjs';
import {reconcileResidentMultiMcp} from '../ops/ona-chatgpt-cps-reconcile.mjs';
const env={COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED:'1',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'};
const headers={authorization:'Bearer fixture-only','x-cogentia-actor':'agent:jhn','x-cogentia-principal':'principal:jhn','x-cogentia-mandate':'mandate:chatgpt-corpus-coding'};
const receipt={ok:true,status:'observed',scanned:2,accepted:1,scheduled:1,resume_attempts:1,not_ready:0,needs_reconciliation:0};
const request=extra=>({method:'POST',url:RECOVERY_PATH,headers:{...headers},socket:{remoteAddress:'127.0.0.1'},...extra});
test('local recovery is opt-in and admits only the existing attested local maintenance caller with no payload',async()=>{
 let calls=0;
 const runtime={enabled:true,async reconcileAcceptedCpsReturns(bounds){calls++;assert.deepEqual(bounds,{max_tasks:100,max_resumes:3});return {...receipt,answer:'must not leave the host'};}};
 const handle=createLocalMultiMcpRecoveryHandler({env,runtime});
 assert.equal((await createLocalMultiMcpRecoveryHandler({env:{},runtime})(request())).status,404);
 assert.equal((await handle(request({method:'GET'}))).status,405);
 assert.equal((await handle(request({url:RECOVERY_PATH+'?max_tasks=10000'}))).status,405);
 assert.equal((await handle(request({socket:{remoteAddress:'192.0.2.1'}}))).status,403);
 for(const field of ['forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto'])assert.equal((await handle(request({headers:{...headers,[field]:'proxy'}}))).status,403);
 for(const field of ['authorization','x-cogentia-mandate'])assert.equal((await handle(request({headers:{...headers,[field]:'wrong'}}))).status,403);
 assert.equal((await handle(request({headers:{...headers,'x-cogentia-actor':'agent:jhn.subagent:test'}}))).status,403);
 assert.equal((await handle(request({headers:{...headers,'x-cogentia-principal':'principal:other'}}))).status,403);
 assert.equal((await handle(request({headers:{...headers,'content-length':'1'}}))).status,400);
 assert.equal((await handle(request({headers:{...headers,'transfer-encoding':'chunked'}}))).status,400);
 assert.equal(calls,0);
 assert.deepEqual(await handle(request()),{status:200,body:receipt});assert.equal(calls,1);
});
test('ONA local HTTP client reports disabled, unavailable, malformed and partial recovery without retry or leaking input',async()=>{
 const prior={ok:true,status:'queue_drained',steps_completed:2,detail:'prior'};
 assert.equal(await reconcileResidentMultiMcp({result:prior,env:{},fetchImpl:()=>assert.fail('disabled')}),prior);
 assert.equal((await requestLocalMultiMcpRecovery({env:{...env,COGENTIA_MCP_JHN_TOKEN:''},fetchImpl:()=>assert.fail('no token')})).status,'local_recovery_auth_unconfigured');
 let calls=0;
 const fetchImpl=async(url,options)=>{calls++;assert.equal(url,'http://127.0.0.1:8791'+RECOVERY_PATH);assert.equal(options.redirect,'error');assert.equal(options.method,'POST');assert.equal(options.body,undefined);throw Error('private data');};
 const lost=await reconcileResidentMultiMcp({result:prior,env,fetchImpl});
 assert.equal(calls,1);assert.equal(lost.ok,false);assert.equal(lost.steps_completed,2);assert.equal(lost.multimcp_cps_recovery.status,'local_recovery_transport_unconfirmed');
 assert.equal((await requestLocalMultiMcpRecovery({env,fetchImpl:async()=>new Response('{}')})).status,'invalid_recovery_receipt');
 const body={...receipt,ok:false,status:'needs_reconciliation',needs_reconciliation:1};
 const partial=await reconcileResidentMultiMcp({result:prior,env,fetchImpl:async()=>Response.json(body,{status:503})});
 assert.equal(partial.ok,false);assert.deepEqual(partial.multimcp_cps_recovery,body);assert.equal(partial.steps_completed,2);
});
test('real loopback HTTP transport reuses fixed maintenance operation and does not create another runtime',async()=>{
 let calls=0;
 const handle=createLocalMultiMcpRecoveryHandler({env,runtime:{enabled:true,async reconcileAcceptedCpsReturns(){calls++;return calls===1?receipt:{...receipt,scheduled:0,accepted:0,resume_attempts:0};}}});
 const server=createServer(async(req,res)=>{const r=await handle(req);res.writeHead(r.status,{'Content-Type':'application/json'});res.end(JSON.stringify(r.body));});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+RECOVERY_PATH;
 try{
  assert.equal((await fetch(url,{method:'POST'})).status,403);assert.equal(calls,0);
  const fetchImpl=(target,options)=>{assert.equal(target,'http://127.0.0.1:8791'+RECOVERY_PATH);return fetch(url,options);};
  const prior={ok:true,status:'queue_drained',steps_completed:0};
  const first=await reconcileResidentMultiMcp({result:prior,env,fetchImpl});assert(first.ok);assert.deepEqual(first.multimcp_cps_recovery,receipt);
  const second=await reconcileResidentMultiMcp({result:prior,env,fetchImpl});assert(second.ok);assert.equal(second.multimcp_cps_recovery.scheduled,0);assert.equal(calls,2);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
