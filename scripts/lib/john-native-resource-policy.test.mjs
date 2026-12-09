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
   trusted=false;assert.equal(await resolved.context.verifyAdmission(input),false);assert.equal((await fund()).ok,false);assert.equal(store.replay().length,count);
   trusted=true;time+=86400000;assert.equal(await resolved.context.verifyAdmission(input),false);assert.equal((await get()).ok,false);
   const next=await fund();assert.equal(next.ok,true);assert.notEqual(next.budget_id,first.budget_id);
   assert.equal(store.replay().filter(e=>e.event_type==='ExecutionBudgetGrant').length,2);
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
