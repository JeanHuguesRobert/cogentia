import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {johnStepBudgetPlan,fundConsentedStepExtension} from './john-step-budget-extension.mjs';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
import {JOHN_NATIVE_RESOURCE_POLICY} from './john-native-resource-scope.mjs';
import {createJohnDailyNativePoolIssuer,resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
const ref='mandate:jhn:john-root',budget_id='budget:'+ref,owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const origin='https://jhn.baronsmariani.org';
const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='owner'?{id:owner,email_confirmed_at:'2026-11-15T06:00:00Z',is_anonymous:false}:null}})}};
test('one owner approval extends the existing ledger atomically, retaining native pool and reservations',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
 const scope={allowed_actions:['host.process.run','vault.secret.use'],forbidden_actions:['financial.commit','private.disclose'],
 budget_ceiling:{max_steps:2048},vault_policy:{agent_visible_values:false},native_resource_allowance:JOHN_NATIVE_RESOURCE_POLICY,
 standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]};
 recordMandateDeclaration(store,{mandate_id:ref,version:'v12',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
 valid_from:'2026-11-01T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',scope});
 recordExecutionBudgetGrant(store,{budget_id,mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:2048}});
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const reserve=n=>ledger.reserve({expected_version:ledger.snapshot().version,demand:{max_steps:n},idempotency_key:'reserve-'+n});
 const a=reserve(2022);assert.equal(a.ok,true);
 assert.equal(ledger.settle({expected_version:ledger.snapshot().version,reservation_id:a.reservation.reservation_id,usage:{max_steps:2022},idempotency_key:'settle'}).ok,true);
 assert.equal(reserve(26).ok,true);
 assert.equal(ledger.snapshot().available.max_steps,0);
 const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref});
 const vault={withSecret:async(_ref,fn)=>fn('a'.repeat(32))};
 const fund=createJohnDailyNativePoolIssuer({store,verifyIssuer,vault});
 const native=await fund();assert.equal(native.ok,true,JSON.stringify(native));
 const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient});
 let clear=true;
 const exact=(maxSteps,source=store)=>clear?johnStepBudgetPlan({store:source,verifyIssuer,maxSteps}):{ok:false,error:'work_pinned'};
 const plan=exact(8192);assert.equal(plan.ok,true,JSON.stringify(plan));assert.equal(plan.budget_snapshot_for_review.projected_available,6144);
 const handler=createJhnConsentHttpHandler({workflow,origin,exactStepBudgetPlan:exact});
 const path=origin+'/api/cop/principal-consent/step-budget-apply',body={max_steps:8192,plan_hash:plan.plan_hash};
 const post=(token='owner',data=body,from=origin)=>handler(new Request(path,{method:'POST',headers:{origin:from,authorization:'Bearer '+token},body:JSON.stringify(data)}));
 assert.equal((await post('bad')).status,403);
 assert.equal((await post('owner',{...body,max_steps:16384})).status,409);
 assert.equal((await post('owner',body,'https://evil.invalid')).status,403);
 clear=false;assert.equal((await post()).status,409);clear=true;
 const n=store.replay().length;
 const failed=await workflow.applyAuthenticated({session:{accessToken:'owner'},mandate:plan.mandate,afterApply:()=>{throw Error('fixture');}});
 assert.equal(failed.ok,false);assert.equal(store.replay().length,n);assert.equal(resolveMandate(store,ref).version,'v12');
 // Migration invariant: even a failure AFTER the real funding callback must
 // roll back all three normative records and preserve outstanding accounting.
 const beforeFunding=ledger.snapshot();
 const afterFundingFailure=await workflow.applyAuthenticated({session:{accessToken:'owner'},mandate:plan.mandate,
   afterApply:(tx,proposal,result)=>{
     const funded=fundConsentedStepExtension(tx,proposal,result,plan);
     assert.equal(funded.budget.limits.max_steps,8192);
     assert.equal(funded.budget.reserved.max_steps,26);
     throw Error('fixture_after_funding');
   }});
 assert.equal(afterFundingFailure.ok,false);
 assert.equal(resolveMandate(store,ref).version,'v12');
 assert.equal(store.replay().length,n);
 assert.deepEqual(ledger.snapshot(),beforeFunding);
 assert.equal(store.auditCommitments().ok,true);
 const response=await post();assert.equal(response.status,200,await response.clone().text());
 const result=await response.json();assert.equal(result.mandate_version,'v13');assert.equal(result.budget.available.max_steps,6144);
 assert.equal(result.budget.reserved.max_steps,26);assert.equal(result.budget.settled.max_steps,2022);
 assert.equal(result.budget.authority_version,2);
 assert.deepEqual(resolveMandate(store,ref).scope,{...scope,budget_ceiling:{max_steps:8192}});
 assert.equal(ledger.snapshot().available.max_steps,6144);
 const count=store.replay().length;
 const replay=await post();assert.equal(replay.status,200);
 assert.equal((await replay.json()).budget.grant_event_id,result.budget.grant_event_id);
 assert.equal(store.replay().length,count);
 assert.equal((await post('owner',{...body,plan_hash:'sha256:'+'0'.repeat(64)})).status,409);
 const nextPool=await fund();assert.equal(nextPool.ok,true,JSON.stringify(nextPool));assert.equal(nextPool.grant_ref,native.grant_ref);
 const resolved=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async()=>true});
 assert.equal(resolved.ok,true,JSON.stringify(resolved));assert.equal(resolved.grant_ref,native.grant_ref);
 assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});
