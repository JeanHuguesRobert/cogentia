import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createRouter} from '../../../inseme/packages/magistral/src/router.js';
import {CF_FREE_CHAT_NODE,createCloudflareFreeChatInvoker,createCloudflareFreeJudgmentPort} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {cloudflarePoolDimension,cloudflareQuantity} from './cloudflare-native-pool.mjs';
import {createCloudflareFreeCopOperation} from './cloudflare-free-judgment-cop.mjs';

const identity={principal_ref:'principal:fixture',logical_agent_ref:'agent:fixture',mandate_ref:'mandate:fixture',version_pin:'v1'};
const request={messages:[{role:'user',content:'Synthetic public request'}],tools:[{type:'function',function:{name:'observe',description:'Synthetic observation',parameters:{type:'object'}}}],tool_choice:'auto',max_tokens:256};
const answer={choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'fixture-call',type:'function',function:{name:'observe',arguments:'{}'}}]}}],usage:{prompt_tokens:166,completion_tokens:107,total_tokens:273,neurons:4.8078}};
test('Magistral native response requires a durable COP resource assessment and Step settlement',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'cf-cop-350-'));const path=join(dir,'fixture.sqlite');
 let store=createSqliteCopEventStore(path);const poolStore=createSqliteCopEventStore(join(dir,'pool.sqlite'));let posts=0,paid=0;
 try{
   recordMandateDeclaration(poolStore,{mandate_id:identity.mandate_ref,version:'v1',principal_ref:identity.principal_ref,
     logical_agent_ref:identity.logical_agent_ref,scope:{allowed_actions:['host.process.run'],
       standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',
         target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]}});
   recordExecutionBudgetGrant(store,{budget_id:'fixture-budget',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{max_steps:3}});
   const ledger=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-budget',require_authority_grant:true});
   const dimension=cloudflarePoolDimension('a'.repeat(32),Math.floor(Date.now()/86400000)*86400000);
   recordExecutionBudgetGrant(poolStore,{budget_id:'fixture-native',mandate_ref:identity.mandate_ref,
     principal_ref:identity.principal_ref,limits:{[dimension]:1000000}});
   const poolLedger=()=>createEventSourcedExecutionBudgetLedger({store:poolStore,budget_id:'fixture-native',require_authority_grant:true});
   const nativePool=()=>({store:poolStore,ledger:poolLedger(),dimension,reserveQuantity:cloudflareQuantity(10),verifyAdmission:async()=>true});

   let mode='success';
   const controller=new AbortController();
   const vault={async withSecret(ref,fn){return fn(ref.endsWith('api_key')?'fixture-secret':'a'.repeat(32))}};
   const fetchImpl=async(url,opts)=>{
     assert.equal(opts.signal,controller.signal);
     if(opts.method==='GET')return new Response(JSON.stringify({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}}));
     posts++;
     if(mode==='uncertain'){controller.abort();opts.signal.throwIfAborted();}
     if(mode==='quota')return new Response(JSON.stringify({errors:[{code:3036}]}),{status:429,headers:{'Retry-After':'60'}});
     return new Response(JSON.stringify(answer));
   };
   const operation=(attempt_ref,allowed=true)=>createCloudflareFreeCopOperation({store,authorityStore:poolStore,ledger:ledger(),identity,packet_id:'fixture-packet',attempt_ref,verifyAdmission:async input=>{assert.equal(input.capability,'host.process.run');return allowed},vault,nativePool:nativePool(),fetchImpl,signal:controller.signal});
   const port=op=>createCloudflareFreeJudgmentPort(createRouter({map:[{...CF_FREE_CHAT_NODE},{id:'paid',tier:'fallback',model:'paid',url:'https://paid.invalid'}],log:()=>{},invokeNode:createCloudflareFreeChatInvoker({invokeAdmitted:op,otherwise:async()=>{paid++;throw Error('must not fall back')}})}));
   assert.equal((await port(operation('denied',false))(request)).ok,false);
   assert.equal(posts,0);
   const r=await port(operation('first'))(request);
   assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.usage.neurons,4.8078);assert.equal(posts,1);
   assert.equal(ledger().snapshot().settled.max_steps,1);
   assert.equal(poolLedger().snapshot().settled[dimension],48078);
   assert.equal(store.listTopic('execution-budget:fixture-native').length,0);
   store.close();store=createSqliteCopEventStore(path);
   const trace=store.replay().find(e=>'cop:event:'+e.event_id===r.receipt_ref);
   assert.equal(trace.payload.kind,'Trace');
   assert.deepEqual(trace.payload.resource_assessments[0].quantity,{coefficient:'48078',scale:4,unit:'neurons'});
   assert.equal((await port(operation('first'))(request)).outcome,'uncertain');assert.equal(posts,1);
   mode='quota';const q=await port(operation('quota'))(request);
   assert.equal(q.outcome,'daily_quota_exhausted');assert.equal(q.retry_after_seconds,60);assert.equal(posts,2);
   mode='uncertain';assert.equal((await port(operation('uncertain'))(request)).outcome,'uncertain');assert.equal(posts,3);
   assert.equal(ledger().snapshot().settled.max_steps,3);assert.equal(ledger().snapshot().reserved.max_steps,0);
   assert.equal(poolLedger().snapshot().reserved[dimension],200000);
   assert.equal(poolLedger().snapshot().settled[dimension],48078);
   assert.equal((await operation('expired')(request)).code,'work_deadline_expired');
   assert.equal((await port(operation('over-budget'))(request)).ok,false);assert.equal(posts,3);assert.equal(paid,0);
   assert.equal(store.replay().filter(e=>e.payload?.kind==='Trace').length,3);
   assert.equal(store.replay().filter(e=>e.payload?.kind==='Trace'&&e.payload.resource_assessments[0].status==='not_estimated').length,2);
 }finally{store.close();poolStore.close();rmSync(dir,{recursive:true,force:true})}
});


import {pullReadyContinuations} from './continuation-pull.js';
import {createContinuationJudgmentHandler} from './continuation-judgment-handler.mjs';
test('real pull invokes governed Cloudflare once and persists result across restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'cf-pull-'));const path=join(dir,'work.sqlite');
 let store=createSqliteCopEventStore(path);const poolStore=createSqliteCopEventStore(join(dir,'pool.sqlite'));let posts=0;
 try{
 recordMandateDeclaration(poolStore,{mandate_id:identity.mandate_ref,version:'v1',principal_ref:identity.principal_ref,logical_agent_ref:identity.logical_agent_ref,scope:{allowed_actions:['host.process.run'],standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]}});
 recordExecutionBudgetGrant(store,{budget_id:'fixture-budget',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{max_steps:3}});
 const ledger=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-budget',require_authority_grant:true});
 const dimension=cloudflarePoolDimension('a'.repeat(32),Math.floor(Date.now()/86400000)*86400000);
 recordExecutionBudgetGrant(poolStore,{budget_id:'fixture-native',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{[dimension]:1000000}});
 const poolLedger=()=>createEventSourcedExecutionBudgetLedger({store:poolStore,budget_id:'fixture-native',require_authority_grant:true});
 const vault={async withSecret(ref,fn){return fn(ref.endsWith('api_key')?'fixture-secret':'a'.repeat(32))}};
 const fetchImpl=async(url,opts)=>{if(opts.method==='GET')return new Response(JSON.stringify({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}}));posts++;return new Response(JSON.stringify(answer));};
 const continuation={id:'cf-judgment',version:1,status:'active',created_at:'2026-11-15T12:00:00Z',resumeTo:'judgment',required_capabilities:['judgment']};
 const resolve=createContinuationJudgmentHandler({loadRequest:async()=>request,invokeAdmitted:async({binding,request})=>createCloudflareFreeCopOperation({store,authorityStore:poolStore,ledger:ledger(),identity,packet_id:binding.packet_ref,attempt_ref:binding.authorization_ref,verifyAdmission:async a=>a.attempt_ref==='fixture:approved',vault,nativePool:{store:poolStore,ledger:poolLedger(),dimension,reserveQuantity:cloudflareQuantity(10),verifyAdmission:async()=>true},fetchImpl})(request),persistResult:async r=>{
 assert.ok(store.replay().some(e=>'cop:event:'+e.event_id===r.receipt_ref&&e.payload.kind==='Trace'));
 const e=store.append({topic_id:'continuation:'+r.binding.continuation_id,event_type:'cop.event/v1',actor_id:'test:judgment',subject_ref:'continuation:'+r.binding.continuation_id,visibility:'restricted',epistemic_status:'observed',idempotency_key:'fixture:result',payload:{profile:'test.judgment-result/v1',...r}});
 return {ok:e.ok,result_hash:r.result_hash,receipt_ref:r.receipt_ref};}});
 const pull=granted=>pullReadyContinuations({store,continuations:[continuation],handlers:[{id:'handler:judgment',node:'fracta2',available:true,capabilities:['judgment']}],node:'fracta2',admit:async()=>({granted,authorization_ref:'fixture:approved'}),handlerResolver:resolve});
 assert.equal((await pull(false)).work_executed,0);assert.equal(posts,0);
 const first=await pull(true);assert.equal(first.work_executed,1,JSON.stringify(first));assert.equal(posts,1);assert.equal(ledger().snapshot().settled.max_steps,1);assert.equal(poolLedger().snapshot().settled[dimension],48078);
 store.close();store=createSqliteCopEventStore(path);
 assert.equal(store.listTopic('continuation:cf-judgment').filter(e=>e.payload?.profile==='test.judgment-result/v1').length,1);
 assert.equal((await pull(true)).work_executed,0);assert.equal(posts,1);assert.equal(ledger().snapshot().settled.max_steps,1);assert.equal(store.auditCommitments().ok,true);
 }finally{store.close();poolStore.close();rmSync(dir,{recursive:true,force:true})}
});
