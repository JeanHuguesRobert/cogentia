import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {nativeBudgetDimension} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {runCloudflareFreeChat} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {runCloudflareEmbeddingBatch,CF_EMBEDDING_MODEL} from './cloudflare-governed-embedding-provider.js';
import {createCloudflareNativePoolGate,cloudflarePoolScope} from './cloudflare-native-pool.mjs';
const account='a'.repeat(32),vault={withSecret:async(ref,fn)=>fn(ref.endsWith('api_key')?'fixture-token':account)};
const request={messages:[{role:'user',content:'Synthetic public input'}],tools:[{type:'function',function:{name:'observe',description:'Synthetic observation',parameters:{type:'object'}}}],tool_choice:'auto',max_tokens:256};
const ref={chunk_id:1,content_hash:'fixture_hash'};
test('embedding and judgment reserve and settle the same durable pool; unknown remains reserved',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'cf-native-350-'));const file=join(dir,'fixture.sqlite');
 let store=createSqliteCopEventStore(file),posts=0,saved=0,mode='success';
 const start=Math.floor(Date.now()/86400000)*86400000;
 const d=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
 try{
   recordExecutionBudgetGrant(store,{budget_id:'fixture-pool',mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[d]:100000}});
   const ledger=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-pool',require_authority_grant:true});
   const transport=async(url,opts)=>{
     if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
     // The durable unknown-usage event must already exist when POST starts.
     const latest=store.listTopic('execution-budget:fixture-pool').at(-1);
     assert.equal(latest.event_type,'ExecutionBudgetUsageUnknown');
     const reserve=store.listTopic('execution-budget:fixture-pool').find(e=>
       'cop:event:'+e.event_id===latest.payload.evidence_ref);
     assert.equal(reserve.event_type,'ExecutionBudgetReservation');
     posts++;
     if(mode==='uncertain')throw Error('fixture timeout');
     if(url.includes('/ai/run/'))return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:[{index:0,embedding:Array(768).fill(.2)}],usage:{neurons:1.25}}});
     return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'call',type:'function',function:{name:'observe',arguments:'{}'}}]}}],usage:{neurons:4.8078,prompt_tokens:166,completion_tokens:107,total_tokens:273}});
   };
   const gate=(attempt_ref,demand,consumer='judgment')=>createCloudflareNativePoolGate({store,ledger:ledger(),dimension:d,demand,attempt_ref,packet_ref:'fixture-work',consumer,verifyAdmission:async()=>true,fetchImpl:transport});
   const chat=async g=>g.result(await runCloudflareFreeChat({vault,request,fetchImpl:g.fetch}));
   const embed=async(g,cached=false)=>g.result(await runCloudflareEmbeddingBatch({vault,fetchImpl:g.fetch,chunkRefs:[ref],loadPublicChunks:async()=>[{id:1,content_hash:ref.content_hash,searchable_public:1,text:'public fixture',existing_valid_embedding:cached}],persist:async rows=>{saved++;return {ok:true,stored:rows.length,stale:0}}}));
   assert.equal((await embed(gate('embed',20000,'embedding'))).ok,true);
   assert.equal((await chat(gate('chat',50000))).ok,true);
   assert.equal(posts,2);assert.equal(saved,1);
   assert.equal(ledger().snapshot().settled[d],60578);
   assert.equal((await embed(gate('cache',100000,'embedding'),true)).ok,true);assert.equal(posts,2);
   assert.equal((await chat(gate('denied',50000))).ok,false);assert.equal(posts,2);
   mode='uncertain';const pending=gate('uncertain',30000);
   assert.equal((await chat(pending)).ok,false);assert.equal(posts,3);
   assert.equal(pending.accounting().code,'native_usage_unknown');
   store.close();store=createSqliteCopEventStore(file);
   assert.equal(ledger().snapshot().reserved[d],30000);
   assert.equal(ledger().snapshot().settled[d],60578);
   assert.equal((await chat(gate('uncertain',30000))).ok,false);assert.equal(posts,3);
   assert.equal((await chat(gate('too-much',10000))).ok,false);assert.equal(posts,3);
   assert.equal(store.auditCommitments().ok,true);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});

test('unmeasured successful embedding cannot persist and pool admission cannot be bypassed',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 let posts=0,saved=0;
 try{
   const start=Math.floor(Date.now()/86400000)*86400000;
   const d=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',
     unit:'neurons',scale:4,start,end:start+86400000});
   recordExecutionBudgetGrant(store,{budget_id:'fixture-pool',mandate_ref:'mandate:fixture',
     principal_ref:'principal:fixture',limits:{[d]:100000}});
   const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-pool',require_authority_grant:true});
   const transport=async(url,opts)=>{
     if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?
       {status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
     posts++;
     assert.equal(store.listTopic('execution-budget:fixture-pool').at(-1).event_type,'ExecutionBudgetUsageUnknown');
     return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,
       data:[{index:0,embedding:Array(768).fill(.2)}]}});
   };
   const gate=(attempt_ref,allowed)=>createCloudflareNativePoolGate({store,ledger,dimension:d,
     demand:20000,attempt_ref,packet_ref:'fixture-work',consumer:'embedding',
     verifyAdmission:async()=>allowed,fetchImpl:transport});
   const embed=async g=>g.result(await runCloudflareEmbeddingBatch({vault,fetchImpl:g.fetch,
     chunkRefs:[ref],loadPublicChunks:async()=>[{id:1,content_hash:ref.content_hash,searchable_public:1,text:'public fixture'}],
     persist:async()=>{saved++;return {ok:true,stored:1,stale:0}}}));
   const refused=await embed(gate('denied',false));
   assert.equal(refused.code,'native_pool_admission_refused');assert.equal(posts,0);
   assert.equal(ledger.snapshot().reserved[d],0);
   const pending=gate('unmeasured',true);
   const result=await embed(pending);
   assert.equal(result.ok,false);assert.equal(result.outcome,'uncertain');assert.equal(posts,1);assert.equal(saved,0);
   assert.equal(ledger.snapshot().reserved[d],20000);assert.equal(ledger.snapshot().settled[d],0);
   const reservation=store.listTopic('execution-budget:fixture-pool').findLast(e=>e.event_type==='ExecutionBudgetReservation').payload.reservation;
   assert.equal(ledger.release({reservation_id:reservation.reservation_id,
     expected_version:ledger.snapshot().version}).error,'native_usage_requires_reconciliation');
   assert.equal((await embed(gate('unmeasured',true))).ok,false);assert.equal(posts,1);
 }finally{store.close()}
});

test('daily pool resolution is deterministic, read-only, and independently verified',async()=>{
 const {cloudflareDailyPoolRef,resolveCloudflareDailyPool}=await import('./cloudflare-native-pool.mjs');
 const store=createSqliteCopEventStore(':memory:');
 try{
   let clock=Date.parse('2026-11-29T12:00:00Z'),approved=true;
   const now=()=>clock;
   const {budget_id,dimension}=cloudflareDailyPoolRef(account,clock);
   assert.deepEqual(cloudflareDailyPoolRef(account.toUpperCase(),clock+1000),{budget_id,dimension});
   const resolve=()=>resolveCloudflareDailyPool({store,account,now,
     verifyGrant:async()=>approved,verifyAdmission:async()=>true});
   assert.equal((await resolve()).ok,false);
   assert.equal(store.replay().length,0);
   recordExecutionBudgetGrant(store,{budget_id,mandate_ref:'mandate:fixture',
     principal_ref:'principal:fixture',limits:{[dimension]:100000}});
   approved=false;assert.equal((await resolve()).ok,false);
   approved=true;const found=await resolve();assert.equal(found.ok,true,JSON.stringify(found));
   const before=store.replay();
   const input={budget_id,dimension};
   assert.equal(await found.context.verifyAdmission(input),true);
   assert.equal(await found.context.verifyAdmission({...input,budget_id:'other'}),false);
   approved=false;assert.equal(await found.context.verifyAdmission(input),false);
   approved=true;clock+=86400000;
   assert.equal(await found.context.verifyAdmission(input),false);
   assert.equal((await resolve()).ok,false);
   assert.deepEqual(store.replay(),before);
 }finally{store.close()}
});

test('actual Cloudflare float32 usage settles at grant scale without losing raw measurement or under-debiting',async()=>{
 const {ceilCloudflareMeasuredQuantity,cloudflareQuantity}=await import('./cloudflare-native-pool.mjs');
 const store=createSqliteCopEventStore(':memory:');
 try{
   const start=Math.floor(Date.now()/86400000)*86400000;
   const d=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
   const observed=11.775199890136719;
   assert.equal(Math.fround(11.7752),observed);
   const measured=cloudflareQuantity(observed);
   assert.deepEqual(ceilCloudflareMeasuredQuantity(d,measured),{coefficient:'117752',scale:4,unit:'neurons'});
   assert.deepEqual(ceilCloudflareMeasuredQuantity(d,cloudflareQuantity(11.775200843811035)),{coefficient:'117753',scale:4,unit:'neurons'});
   assert.deepEqual(ceilCloudflareMeasuredQuantity(d,cloudflareQuantity(0.0000001)),{coefficient:'1',scale:4,unit:'neurons'});
   assert.equal(ceilCloudflareMeasuredQuantity(d,cloudflareQuantity(0)).coefficient,'0');
   recordExecutionBudgetGrant(store,{budget_id:'fixture-float32',mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[d]:1000000}});
   const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-float32',require_authority_grant:true});
   const gate=createCloudflareNativePoolGate({store,ledger,dimension:d,demand:500000,attempt_ref:'float32',packet_ref:'fixture',consumer:'judgment',
     verifyAdmission:async()=>true,fetchImpl:async(url,opts)=>{
       if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
       return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'call',type:'function',function:{name:'observe',arguments:'{}'}}]}}],usage:{neurons:observed,prompt_tokens:632,completion_tokens:228,total_tokens:860}});
     }});
   const result=gate.result(await runCloudflareFreeChat({vault,request,fetchImpl:gate.fetch}));
   assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.usage.neurons,observed);
   assert.equal(ledger.snapshot().settled[d],117752);assert.equal(ledger.snapshot().reserved[d],0);
   const evidence=store.listTopic('execution-budget:fixture-float32').findLast(e=>e.event_type==='ExecutionBudgetSettlement').payload.evidence;
   assert.deepEqual(evidence.measurement.quantity,measured);
   assert.deepEqual(evidence.accounting_quantity,{coefficient:'117752',scale:4,unit:'neurons'});
   assert.equal(evidence.accounting_rounding,'ceiling_at_grant_scale');
   assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});

test('batch foreground reserve is rechecked after a competing reservation CAS',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
  const start=Math.floor(Date.now()/86400000)*86400000;
  const dimension=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
  recordExecutionBudgetGrant(store,{budget_id:'fixture-reserve',mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[dimension]:100000}});
  const base=createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-reserve',require_authority_grant:true});
  let competed=false,posts=0;
  // Simulate another admitted caller between snapshot and the reservation CAS.
  const ledger={...base,reserve(input){
   if(!competed){competed=true;assert.equal(base.reserve({idempotency_key:'foreground',expected_version:input.expected_version,demand:{[dimension]:50000}}).ok,true);}
   return base.reserve(input);
  }};
  const gate=createCloudflareNativePoolGate({store,ledger,dimension,demand:20000,minRemaining:40000,
   attempt_ref:'background',packet_ref:'fixture',consumer:'embedding',verifyAdmission:async()=>true,
   fetchImpl:async(url,opts)=>{
    if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
    posts++;assert.fail('batch must not consume foreground reserve');
   }});
  const result=gate.result(await runCloudflareEmbeddingBatch({vault,fetchImpl:gate.fetch,chunkRefs:[ref],
   loadPublicChunks:async()=>[{id:1,content_hash:ref.content_hash,searchable_public:1,text:'public fixture'}],
   persist:async()=>assert.fail('no provider output')}));
  assert.equal(result.code,'foreground_headroom');
  assert.equal(competed,true);
  assert.equal(posts,0);
  assert.equal(base.snapshot().reserved[dimension],50000);
 }finally{store.close()}
});

test('qualified native budget admission uses the guarded head and indexed grant, not historical replay',async()=>{
 const {cloudflareDailyPoolRef,resolveCloudflareDailyPool}=await import('./cloudflare-native-pool.mjs');
 const store=createSqliteCopEventStore(':memory:',{guardBudgetHistory:true});
 try{
  const clock=Date.parse('2026-12-13T06:00:00Z'),now=()=>clock;
  const {budget_id,dimension}=cloudflareDailyPoolRef(account,clock),topic='execution-budget:'+budget_id;
  recordExecutionBudgetGrant(store,{budget_id,mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[dimension]:100000}});
  createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true,now}).snapshot();
  let checks=0,lookups=0,admitted=0;
  const guarded={...store,auditTopicCommitment:()=>assert.fail('full audit on hot path'),
    listTopic:()=>assert.fail('topic replay on hot path'),
    verifyAppendOnlyBudgetHead(id){checks++;return store.verifyAppendOnlyBudgetHead(id)},
    lastBudgetGrant(id){lookups++;return store.lastBudgetGrant(id)}};
  const resolve=s=>resolveCloudflareDailyPool({store:s,account,now,verifyGrant:async()=>true,verifyAdmission:async()=>{admitted++;return true}});
  const r=await resolve(guarded);assert.equal(r.ok,true,JSON.stringify(r));
  assert.equal(await r.context.verifyAdmission({budget_id,dimension}),true);
  assert.ok(checks>=2);assert.ok(lookups>=4);assert.equal(admitted,1);
  assert.equal((await resolve({...guarded,verifyAppendOnlyBudgetHead:()=>({ok:false})})).ok,false);
  assert.equal((await resolve({...guarded,lastBudgetGrant:()=>null})).ok,false);
  assert.equal(store.auditTopicCommitment(topic).ok,true);
 }finally{store.close()}
});

test('delegated Guide quota uses the actual native provider gate and accounts only once',async()=>{
 const {reserveEventSourcedDelegatedBudget:delegate}=await import('../../../inseme/packages/cop-core/src/delegated-budget.js');
 const {requestCloudflareSearchVectors}=await import('./cloudflare-governed-embedding-provider.js');
 const store=createSqliteCopEventStore(':memory:',{guardBudgetHistory:true});
 const start=Math.floor(Date.now()/86400000)*86400000;
 const d=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
 const n=x=>Math.round(x*10000);
 let posts=0,mode='success';
 try{
  recordExecutionBudgetGrant(store,{budget_id:'fixture-common',mandate_ref:'mandate:fixture-parent',principal_ref:'principal:fixture',limits:{[d]:n(10000)}});
  const parent=createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-common',require_authority_grant:true});
  const child=delegate({store,parent_ledger:parent,child_budget_id:'fixture-guide',child_mandate_ref:'mandate:fixture-guide',principal_ref:'principal:fixture',allocation:{[d]:n(500)},idempotency_key:'guide-daily-fixture'});
  assert.equal(child.ok,true);assert.equal(parent.snapshot().available[d],n(9500));
  const transport=async(url,opts)=>{
   if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
   assert.equal(store.listTopic('execution-budget:fixture-guide').at(-1).event_type,'ExecutionBudgetUsageUnknown');
   posts++;
   if(mode==='timeout')throw Error('fixture network interruption');
   return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:[{index:0,embedding:Array(768).fill(.2)}],usage:{neurons:.0043,prompt_tokens:28}}});
  };
  const make=(key,allowed=true,demand=50)=>createCloudflareNativePoolGate({store,ledger:child.child_ledger,dimension:d,
   demand:n(demand),attempt_ref:key,packet_ref:'fixture-guide-turn',consumer:'embedding',
   verifyAdmission:async()=>allowed,fetchImpl:transport});
  const query=async gate=>gate.result(await requestCloudflareSearchVectors({vault,inputs:['task: search result | query: Synthetic public question'],fetchImpl:gate.fetch}));
  assert.equal((await query(make('denied',false))).code,'native_pool_admission_refused');assert.equal(posts,0);
  assert.equal((await query(make('too-big',true,501))).ok,false);assert.equal(posts,0);
  assert.equal((await query(make('ok'))).ok,true);assert.equal(posts,1);
  assert.equal(child.child_ledger.snapshot().settled[d],43);
  // Parent keeps the full delegated allocation reserved, not another charge.
  assert.equal(parent.snapshot().settled[d],0);assert.equal(parent.snapshot().reserved[d],n(500));
  mode='timeout';const unknown=make('unknown');
  assert.equal((await query(unknown)).ok,false);assert.equal(posts,2);
  assert.equal(unknown.accounting().code,'native_usage_unknown');
  assert.equal(child.close().error,'child_reservations_outstanding');
  assert.equal((await query(make('unknown'))).ok,false);assert.equal(posts,2);
  const reservation=store.listTopic('execution-budget:fixture-guide').findLast(e=>e.event_type==='ExecutionBudgetReservation').payload.reservation;
  assert.equal(child.child_ledger.release({reservation_id:reservation.reservation_id,expected_version:child.child_ledger.snapshot().version}).error,'native_usage_requires_reconciliation');
  assert.equal(child.child_ledger.settle({reservation_id:reservation.reservation_id,expected_version:child.child_ledger.snapshot().version,usage:{[d]:0},evidence:{evidence_ref:'fixture:confirmed-no-usage'}}).ok,true);
  assert.equal(child.close().ok,true);
  assert.equal(parent.snapshot().settled[d],43);assert.equal(parent.snapshot().reserved[d],0);
  assert.equal(parent.snapshot().available[d],n(10000)-43);
  assert.equal(child.close().ok,true);assert.equal(parent.snapshot().settled[d],43);
  assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});

test('uncapped Free Judgment admits the actual available balance and preserves previous unknown usage',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
  const start=Math.floor(Date.now()/86400000)*86400000;
  const dimension=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
  const budget_id='fixture-available';
  recordExecutionBudgetGrant(store,{budget_id,mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[dimension]:100000000}});
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
  const reserve=(id,amount)=>ledger.reserve({idempotency_key:id,demand:{[dimension]:amount},expected_version:ledger.snapshot().version});
  const prior=reserve('prior-unknown',54920000);assert.equal(prior.ok,true);
  assert.equal(ledger.markUsageUnknown({reservation_id:prior.reservation.reservation_id,evidence_ref:'fixture:unknown',expected_version:ledger.snapshot().version}).ok,true);
  const paid=reserve('observed',407223);assert.equal(paid.ok,true);
  assert.equal(ledger.settle({reservation_id:paid.reservation.reservation_id,usage:{[dimension]:407223},expected_version:ledger.snapshot().version}).ok,true);
  let posts=0,mode='success';const admitted=[];
  const gate=id=>createCloudflareNativePoolGate({store,ledger,dimension,reserveAvailable:true,consumer:'judgment',packet_ref:'fixture',attempt_ref:id,verifyAdmission:async a=>{admitted.push(a.demand);return true;},fetchImpl:async(url,opts)=>{
   if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
   posts++;
   assert.equal(ledger.snapshot().reserved[dimension]+ledger.snapshot().settled[dimension],100000000);
   assert.equal(Object.hasOwn(JSON.parse(opts.body),'max_tokens'),false);
   return Response.json({choices:[{finish_reason:'stop',message:{content:'fixture'}}],usage:{neurons:mode==='overrun'?5000:100,total_tokens:2000}});
  }});
  const {max_tokens,...uncapped}=request;
  const run=async g=>g.result(await runCloudflareFreeChat({vault,request:uncapped,fetchImpl:g.fetch}));
  const first=await run(gate('new'));assert.equal(first.ok,true,JSON.stringify(first));
  assert.equal(admitted[0],44672777);assert.equal(ledger.snapshot().reserved[dimension],54920000);assert.equal(ledger.snapshot().settled[dimension],1407223);
  assert.equal((await run(gate('new'))).ok,false);assert.equal(posts,1);
  mode='overrun';const excess=await run(gate('overrun'));
  assert.equal(excess.code,'native_usage_exceeds_reservation');assert.equal(excess.usage.neurons,5000);assert.equal(posts,2);
  assert.equal(ledger.snapshot().settled[dimension],1407223);assert.equal(ledger.snapshot().reserved[dimension],98592777);
  assert.equal((await run(gate('exhausted'))).ok,false);assert.equal(posts,2);
  assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});

test('shared Cloudflare FIFO waits before reservation across Judgment and embedding, cancels expired work, then reconciles',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 let releaseFirst;
 const firstHeld=new Promise(resolve=>{releaseFirst=resolve;});
 try{
  const start=Math.floor(Date.now()/86400000)*86400000;
  const dimension=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
  const budget_id='fixture-fifo';
  recordExecutionBudgetGrant(store,{budget_id,mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{[dimension]:100000000}});
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
  const posts=[],admissions=[];
  let entered;
  const firstEntered=new Promise(resolve=>{entered=resolve;});
  const c=new AbortController();
  const make=(id,consumer,signal)=>createCloudflareNativePoolGate({store,ledger,dimension,packet_ref:'fifo-fixture',attempt_ref:id,consumer,signal,
   ...(consumer==='judgment'?{reserveAvailable:true}:{demand:500000}),
   verifyAdmission:async a=>{admissions.push(id);return true;},fetchImpl:async(url,opts)=>{
    posts.push(id);
    if(id==='first'){entered();await firstHeld;}
    return Response.json({usage:{neurons:10}});
   }});
  const run=(gate,consumer)=>gate.fetch('https://api.cloudflare.com/client/v4/accounts/'+account+(consumer==='judgment'?'/ai/v1/chat/completions':'/ai/run/@cf/google/embeddinggemma-2'),{method:'POST',redirect:'error',body:'{}'});
  const a=run(make('first','judgment'),'judgment');await firstEntered;
  const b=run(make('cancelled','judgment',c.signal),'judgment');
  const cancelled=assert.rejects(b,{message:'work_deadline_expired'});
  const d=run(make('embedding','embedding'),'embedding');
  const e=run(make('next','judgment'),'judgment');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(posts,['first']);assert.deepEqual(admissions,['first']);
  assert.equal(ledger.snapshot().reserved[dimension],100000000);
  c.abort();await cancelled;
  assert.deepEqual(admissions,['first']);
  releaseFirst();await Promise.all([a,d,e]);
  assert.deepEqual(posts,['first','embedding','next']);
  assert.deepEqual(admissions,posts);
  assert.equal(ledger.snapshot().settled[dimension],300000);
  assert.equal(ledger.snapshot().reserved[dimension],0);
  assert.equal(store.auditCommitments().ok,true);
 }finally{releaseFirst();store.close()}
});

test('observation-mode parent can resume direct work after a short delegated Guide attempt is settled',async()=>{
 const {reserveEventSourcedDelegatedBudget:delegate}=await import('../../../inseme/packages/cop-core/src/delegated-budget.js');
 const store=createSqliteCopEventStore(':memory:',{guardBudgetHistory:true});
 const start=Math.floor(Date.now()/86400000)*86400000;
 const d=nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale:4,start,end:start+86400000});
 const n=x=>Math.round(x*10000),hash='sha256:'+'1'.repeat(64);
 try{
  assert.equal(recordExecutionBudgetGrant(store,{budget_id:'fixture-observed-parent',mandate_ref:'mandate:fixture-parent',principal_ref:'principal:fixture',
    limits:{[d]:n(10000)},accounting_mode:'observed-serial/v1'}).ok,true);
  const parent=createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-observed-parent',require_authority_grant:true});
  const admit=()=>parent.startObservation({idempotency_key:'direct',request_hash:hash,expected_version:parent.snapshot().version});
  const child=delegate({store,parent_ledger:parent,child_budget_id:'fixture-synthesis-attempt',child_mandate_ref:'mandate:fixture-synthesis',
    principal_ref:'principal:fixture',allocation:{[d]:n(100)},idempotency_key:'fixture-guide-turn'});
  assert.equal(child.ok,true);assert.equal(admit().ok,false);
  let posts=0;
  const gate=createCloudflareNativePoolGate({store,ledger:child.child_ledger,dimension:d,demand:n(100),
   packet_ref:'fixture-guide',attempt_ref:'fixture-attempt',consumer:'judgment',verifyAdmission:async()=>true,
   fetchImpl:async(url,opts)=>{
    if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
    posts++;return Response.json({choices:[{finish_reason:'stop',message:{content:'fixture'}}],
      usage:{neurons:22.1623,prompt_tokens:641,completion_tokens:512,total_tokens:1153}});
   }});
  assert.equal(gate.result(await runCloudflareFreeChat({vault,request,fetchImpl:gate.fetch})).ok,true);
  assert.equal(posts,1);assert.equal(parent.snapshot().reserved[d],n(100));
  assert.equal(child.close().ok,true);
  assert.equal(parent.snapshot().reserved[d],0);assert.equal(parent.snapshot().settled[d],n(22.1623));
  assert.equal(child.close().ok,true);assert.equal(parent.snapshot().settled[d],n(22.1623));
  const observation=admit();assert.equal(observation.ok,true);
  assert.equal(parent.recordObservation({observation_id:observation.observation_id,expected_version:parent.snapshot().version,
    usage:{[d]:n(1)},evidence:{evidence_ref:'fixture:measured-direct'}}).ok,true);
  assert.equal(parent.snapshot().settled[d],n(23.1623));assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});
