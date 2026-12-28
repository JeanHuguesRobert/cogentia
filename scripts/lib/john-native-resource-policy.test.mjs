import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {johnNativeResourcePlan,createJohnDailyNativePoolIssuer,resolveJohnDailyNativePool,nativeResourceAmendmentWorkClear} from './john-native-resource-policy.mjs';

const ref='mandate:jhn:john-root',owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
test('one authenticated amendment, unchanged capabilities, recurring daily grants without execution authority',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 let time=Date.parse('2026-11-29T12:00:00Z'),trusted=true,leases=0;
 const now=()=>time;
 try{
   const scope={allowed_actions:['host.process.run','vault.secret.use'],
     forbidden_actions:['financial.commit','private.disclose'],budget_ceiling:{max_steps:2048},
     vault_policy:{agent_visible_values:false},
     standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',
       target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]};
   recordMandateDeclaration(store,{mandate_id:ref,version:'v8',principal_ref:'principal:jhn',
     logical_agent_ref:'agent:jhn',valid_from:'2026-11-01T00:00:00Z',valid_until:'2027-11-01T00:00:00Z',scope});
   const verifyIssuer=()=>({verified:trusted,principal_ref:'principal:jhn',mandate_ref:ref});
   const vault={withSecret:async(r,fn)=>{
     assert.equal(r,'jhn-vault:cloudflare_account_id');leases++;return fn('a'.repeat(32))}};
   const fund=createJohnDailyNativePoolIssuer({store,verifyIssuer,now,vault});
   const get=()=>resolveJohnDailyNativePool({store,verifyIssuer,now,vault,
     verifyAdmission:async x=>x.packet_ref==='fixture-work'});

   assert.equal((await fund()).error,'native_resource_policy_not_ratified');assert.equal(leases,0);
   const plan=johnNativeResourcePlan({store,verifyIssuer,now});
   assert.equal(plan.ok,true,JSON.stringify(plan));assert.deepEqual(plan.added_capabilities,[]);
   assert.deepEqual(plan.mandate.scope.allowed_actions,scope.allowed_actions);
   assert.deepEqual(plan.mandate.scope.budget_ceiling,scope.budget_ceiling);
   assert.deepEqual(plan.mandate.scope.forbidden_actions,scope.forbidden_actions);
   const adminClient={from(){return {select(){return {eq(){return {single:async()=>({
      data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}
   })}}}}}}};
   const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='owner-session'
      ?{id:owner,email_confirmed_at:'2026-11-15T12:00:00Z',is_anonymous:false}:null}})}};
   const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient,clock:()=>new Date(now())});
   assert.equal((await workflow.applyAuthenticated({session:{accessToken:'bad'},mandate:plan.mandate})).ok,false);
   assert.equal(resolveMandate(store,ref).version,'v8');
   let clear=false,preflights=0,blockAt=Infinity;
   const origin='https://jhn.baronsmariani.org';
   const handler=createJhnConsentHttpHandler({workflow,origin,exactNativeResourcePlan:()=>{
     preflights++;
     return clear&&preflights<blockAt?johnNativeResourcePlan({store,verifyIssuer,now}):{ok:false,error:'pinned_work_requires_reconciliation'};
   }});
   const call=(token='owner-session',body='{}',method='POST',from=origin)=>handler(new Request(
     origin+'/api/cop/principal-consent/native-resource-apply',{method,headers:{origin:from,authorization:'Bearer '+token},
     ...(method==='POST'?{body}:{})}));
   assert.equal((await call('bad')).status,403);
   assert.equal((await call('owner-session','{}','GET')).status,405);
   assert.equal((await call('owner-session','{}','POST','https://evil.invalid')).status,403);
   assert.equal((await call('owner-session','{"ceiling":99999}')).status,400);
   assert.equal(preflights,0);
   assert.equal((await call()).status,409);
   assert.equal(resolveMandate(store,ref).version,'v8');
   clear=true;
   // Work can become nonterminal while the issuer reauthenticates.
   blockAt=preflights+2;
   const prior=store.replay().length;
   const blocked=await call();
   assert.equal(blocked.status,409);
   assert.equal((await blocked.json()).error,'issuer_precommit_preflight_refused');
   assert.equal(store.replay().length,prior);
   assert.equal(resolveMandate(store,ref).version,'v8');
   blockAt=Infinity;
   const applied=await (await call()).json();
   assert.equal(applied.ok,true,JSON.stringify(applied));assert.equal(resolveMandate(store,ref).version,'v9');
   assert.equal((await (await call()).json()).already_authorized_in_scope,true);
   assert.equal((await get()).ok,false);
   const first=await fund();assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.grants_execution_authority,false);
   const count=store.replay().length;
   const resolved=await get();assert.equal(resolved.ok,true);
   const input={budget_id:first.budget_id,dimension:first.dimension,packet_ref:'fixture-work'};
   assert.equal(await resolved.context.verifyAdmission(input),true);
   assert.equal(await resolved.context.verifyAdmission({...input,packet_ref:'unassigned'}),false);
   assert.equal(store.replay().length,count);

   const again=await fund();assert.equal(again.already_funded,true);assert.equal(again.grant_ref,first.grant_ref);
   assert.equal(store.replay().length,count);
   // A real authenticated additive amendment is irrelevant to the native
   // policy. Keep today's original grant; do not extend or reissue it.
   const m=resolveMandate(store,ref);
   const amended=await workflow.applyAuthenticated({session:{accessToken:'owner-session'},mandate:{
     mandate_ref:ref,principal_ref:m.principal_ref,expected_version:m.version,
     scope:{...m.scope,allowed_actions:[...m.scope.allowed_actions,'browser.navigation.instances']},
     valid_from:m.valid_from,valid_until:m.valid_until,reason:'Synthetic independent capability addition'}});
   assert.equal(amended.ok,true,JSON.stringify(amended));
   assert.equal(await resolved.context.verifyAdmission(input),false);
   const afterCount=store.replay().length;
   const same=await fund();assert.equal(same.ok,true,JSON.stringify(same));
   assert.equal(same.already_funded,true);assert.equal(same.grant_ref,first.grant_ref);
   const fresh=await get();assert.equal(fresh.ok,true);assert.equal(fresh.grant_ref,first.grant_ref);
   assert.equal(await fresh.context.verifyAdmission(input),true);
   assert.equal(store.replay().length,afterCount);
   trusted=false;assert.equal(await fresh.context.verifyAdmission(input),false);assert.equal((await fund()).ok,false);assert.equal(store.replay().length,afterCount);
   trusted=true;time+=86400000;assert.equal(await resolved.context.verifyAdmission(input),false);assert.equal((await get()).ok,false);
   const next=await fund();assert.equal(next.ok,true);assert.notEqual(next.budget_id,first.budget_id);
   assert.equal(store.replay().filter(e=>e.event_type==='ExecutionBudgetGrant').length,2);
   const current=resolveMandate(store,ref);
   const restricted=await workflow.applyAuthenticated({session:{accessToken:'owner-session'},mandate:{
     mandate_ref:ref,principal_ref:current.principal_ref,expected_version:current.version,
     scope:{...current.scope,forbidden_actions:[...current.scope.forbidden_actions,'browser.navigation.instances']},
     valid_from:current.valid_from,valid_until:current.valid_until,reason:'Synthetic restriction'}});
   assert.equal(restricted.ok,true,JSON.stringify(restricted));
   const restrictedCount=store.replay().length;
   assert.equal((await fund()).ok,false);
   assert.equal((await get()).ok,false);
   assert.equal(store.replay().length,restrictedCount);
   assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});


test('pinned nonterminal work stops ratification; terminal work does not',()=>{
 const topic='packet:fixture';
 const created={topic:{id:topic},payload:{phase:'created',access_context:{authority:{mandate_ref:ref,version:'v8'}}}};
 let rows=[created],audit=true;
 const work={replay:()=>rows,listTopic:()=>rows,auditTopicCommitment:()=>({ok:audit})};
 assert.equal(nativeResourceAmendmentWorkClear(work,'v8'),false);
 rows.push({payload:{phase:'completed'}});
 assert.equal(nativeResourceAmendmentWorkClear(work,'v8'),true);
 audit=false;assert.equal(nativeResourceAmendmentWorkClear(work,'v8'),false);
 assert.equal(nativeResourceAmendmentWorkClear(null,'v8'),false);
});

test('authenticated v13 observation amendment preserves existing grant and selects new mode at next UTC day',async()=>{
 const {JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY}=await import('./john-native-resource-scope.mjs');
 const {createCloudflareNativePoolGate}=await import('./cloudflare-native-pool.mjs');
 const {runCloudflareFreeChat}=await import('../../../inseme/packages/magistral/src/cloudflare-free-chat.js');
 const store=createSqliteCopEventStore(':memory:');
 let time=Date.parse('2026-12-22T08:00:00Z'),posts=0,mode='success';const now=()=>time;
 try{
  const scope={allowed_actions:['host.process.run','vault.secret.use'],forbidden_actions:['financial.commit','private.disclose'],budget_ceiling:{max_steps:8192},vault_policy:{agent_visible_values:false},
   standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}],native_resource_allowance:JOHN_NATIVE_RESOURCE_POLICY};
  recordMandateDeclaration(store,{mandate_id:ref,version:'v13',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',scope});
  const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref});
  const vault={withSecret:async(r,fn)=>fn(r.endsWith('api_key')?'fixture-token':'a'.repeat(32))};
  const fund=createJohnDailyNativePoolIssuer({store,verifyIssuer,vault,now});
  const get=()=>resolveJohnDailyNativePool({store,verifyIssuer,vault,now,verifyAdmission:async a=>a.packet_ref==='fixture-observation'});
  const prior=await fund();assert.equal(prior.ok,true,JSON.stringify(prior));
  const original=await get();assert.equal(original.context.accountingMode,undefined);
  const oldLedger=original.context.ledger;
  const old=oldLedger.reserve({idempotency_key:'historical',expected_version:oldLedger.snapshot().version,demand:{[prior.dimension]:500000}});assert.equal(old.ok,true);
  assert.equal(oldLedger.settle({reservation_id:old.reservation.reservation_id,expected_version:oldLedger.snapshot().version,usage:{[prior.dimension]:310000}}).ok,true);
  const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
  const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='owner-session'?{id:owner,email_confirmed_at:'2026-11-15T12:00:00Z',is_anonymous:false}:null}})}};
  const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient,clock:()=>new Date(now())});
  const origin='https://jhn.baronsmariani.org';
  const exact=options=>johnNativeResourcePlan({store,verifyIssuer,now,...options});
  const handler=createJhnConsentHttpHandler({workflow,origin,exactNativeResourcePlan:exact});
  const post=(body,token='owner-session')=>handler(new Request(origin+'/api/cop/principal-consent/native-resource-apply',{method:'POST',headers:{origin,authorization:'Bearer '+token},body:JSON.stringify(body)}));
  const body={accounting_mode:'observed-serial/v1',expected_version:'v13'};
  assert.equal((await post(body,'bad')).status,403);
  assert.equal((await post({...body,expected_version:'v12'})).status,409);
  assert.equal((await post({...body,ceiling:20000})).status,400);
  assert.equal(resolveMandate(store,ref).version,'v13');
  const plan=exact({observation:true,expected_version:'v13'});assert.equal(plan.next_version,'v14');
  assert.deepEqual(plan.mandate.scope,{...scope,native_resource_allowance:JOHN_NATIVE_OBSERVATION_POLICY});
  const response=await post(body);assert.equal(response.status,200,await response.clone().text());
  assert.equal((await response.json()).mandate_version,'v14');
  assert.deepEqual(resolveMandate(store,ref).scope,plan.mandate.scope);
  const count=store.replay().length;
  assert.equal((await (await post(body)).json()).already_authorized_in_scope,true);
  assert.equal(store.replay().length,count);
  const same=await fund();assert.equal(same.ok,true,JSON.stringify(same));assert.equal(same.grant_ref,prior.grant_ref);
  const current=await get();assert.equal(current.ok,true,JSON.stringify(current));assert.equal(current.context.accountingMode,undefined);
  assert.equal(current.context.ledger.snapshot().settled[prior.dimension],310000);
  assert.equal(store.replay().filter(e=>e.event_type==='ExecutionBudgetGrant').length,1);
  time+=86400000;
  const fresh=await fund();assert.equal(fresh.ok,true,JSON.stringify(fresh));assert.notEqual(fresh.budget_id,prior.budget_id);
  const observed=await get();assert.equal(observed.ok,true,JSON.stringify(observed));assert.equal(observed.context.accountingMode,'observed-serial/v1');
  const ledger=observed.context.ledger,dimension=observed.dimension;
  const transport=async(url,opts)=>{
   if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
   posts++;assert.equal(ledger.snapshot().reserved[dimension],0);assert.ok(ledger.snapshot().pending_observation);
   if(mode==='timeout')throw Error('fixture transport lost');
   return Response.json({choices:[{finish_reason:'stop',message:{content:'fixture'}}],usage:{neurons:31.25,total_tokens:1200}});
  };
  const run=async id=>{const gate=createCloudflareNativePoolGate({...observed.context,packet_ref:'fixture-observation',attempt_ref:id,consumer:'judgment',reserveAvailable:true,fetchImpl:transport});return gate.result(await runCloudflareFreeChat({vault,request:{messages:[{role:'user',content:'Synthetic public judgment'}],tools:[{type:'function',function:{name:'observe',description:'Observation',parameters:{type:'object'}}}],tool_choice:'auto'},fetchImpl:gate.fetch}));};
  const a=await run('first');assert.equal(a.ok,true,JSON.stringify(a));assert.equal(ledger.snapshot().settled[dimension],312500);assert.equal(ledger.snapshot().reserved[dimension],0);
  assert.equal((await run('first')).ok,false);assert.equal(posts,1);
  mode='timeout';assert.equal((await run('unknown')).ok,false);assert.equal(posts,2);
  assert.equal(ledger.snapshot().reserved[dimension],0);assert.ok(ledger.snapshot().pending_observation);
  assert.equal((await run('following')).ok,false);assert.equal(posts,2);
  assert.equal(store.listTopic('execution-budget:'+fresh.budget_id).filter(e=>e.event_type==='ExecutionBudgetReservation').length,0);
  assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});
