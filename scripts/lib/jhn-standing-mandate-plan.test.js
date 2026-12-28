import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,recordMandateControl,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {RESERVED_ACTIONS} from './john-root-mandate.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
import {johnStandingMandatePlan} from './jhn-standing-mandate-plan.js';
import {STANDING_ADMIN_PROFILE,administrativePolicy} from './john-standing-host-policy.js';
import {BROWSER_UPLOAD_POLICY,johnBrowserUploadMandatePlan} from './jhn-browser-upload-mandate-plan.js';
import {JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY} from './john-native-resource-scope.mjs';

const NOW=new Date('2026-12-23T09:00:00Z'),ref='mandate:jhn:john-root',budget_id='budget:'+ref;
const origin='https://jhn.baronsmariani.org',owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function fixture({version='v14',funded=true,mutate=()=>{},valid_until='2027-11-06T00:00:00Z'}={}){
 const store=createSqliteCopEventStore(':memory:');
 // Synthetic test scope; no production data or proof copied.
 const scope={allowed_actions:['host.process.run','browser.form.upload','browser.chatgpt.turn'],
  forbidden_actions:[...RESERVED_ACTIONS],budget_ceiling:{max_steps:2048},
  browser_upload_policy:{...BROWSER_UPLOAD_POLICY},
  chatgpt_turn_policy:{operations:['close_owned_tab']},
  standing_operations:[
   {profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'},
   {profile:'host.process-general/v1',capability:'host.process.run',target:'node:i7-thinkpad-jhr',provider:'windows-ssh',execution_mode:'normal'},
   {...STANDING_ADMIN_PROFILE}],
  administrative_policy:administrativePolicy(),
  native_resource_allowance:structuredClone(JOHN_NATIVE_OBSERVATION_POLICY)};
 mutate(scope);
 assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version,principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-11-06T00:00:00Z',valid_until,scope}).ok,true);
 if(funded)assert.equal(recordExecutionBudgetGrant(store,{budget_id,mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:2048}}).ok,true);
 const plan=()=>johnStandingMandatePlan({store,at_time:NOW});
 const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{
  id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
 const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='owner-session'
  ?{id:owner,email_confirmed_at:NOW.toISOString(),is_anonymous:false}:null}})}};
 const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient,clock:()=>NOW});
 const handler=createJhnConsentHttpHandler({workflow,origin,exactStandingAmendmentPlan:plan});
 const http=(token='owner-session',body='{}')=>handler(new Request(origin+'/api/cop/principal-consent/standing-apply',{
  method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json'},body}));
 return {store,plan,http};
}

test('recognized standing contracts remain read-only across subsequent revisions',()=>{
 for(const version of ['v8','v9','v10','v11','v12','v13','v14','v15','v42']){
  const f=fixture({version,mutate:s=>{if(version==='v8')delete s.native_resource_allowance;
   else if(version==='v9')s.native_resource_allowance=structuredClone(JOHN_NATIVE_RESOURCE_POLICY);
   if(['v8','v9'].includes(version))s.chatgpt_turn_policy.operations=[]}});
  try{
   const before=f.store.replay();
   assert.deepEqual(f.plan(),{ok:true,already_authorized_in_scope:true,mandate_ref:ref,version,mandate_amended:false});
   assert.deepEqual(f.store.replay(),before);
  }finally{f.store.close()}
 }
});

test('obsolete proposal generation and unsafe numeric versions refuse without mutation',async()=>{
 for(const version of ['v3','v4','v5','v6','v7','v9007199254740992']){
  const f=fixture({version});
  try{
   const before=f.store.replay(),p=f.plan();
   assert.equal(p.error,'standing_plan_version_unsupported');assert.equal(p.mandate,undefined);
   assert.equal((await f.http()).status,409);
   assert.deepEqual(f.store.replay(),before);
  }finally{f.store.close()}
 }
});

test('current scope, identity, validity and funding checks remain in force',()=>{
 for(const [mutate,error] of [
  [s=>{s.administrative_policy.authority.protected_issuer=false},'standing_v8_administration_scope_untrusted'],
  [s=>{s.allowed_actions=s.allowed_actions.filter(x=>x!=='host.process.run')},'standing_v8_administration_scope_untrusted'],
  [s=>{s.chatgpt_turn_policy.operations=[]},'standing_v10_lineage_untrusted'],
  [s=>{delete s.native_resource_allowance},'standing_v9_native_scope_untrusted'],
  [s=>{s.forbidden_actions.pop()},'canonical_root_scope_untrusted'],
  [s=>{s.standing_operations.pop()},'standing_v8_administration_scope_untrusted'],
  [s=>{s.browser_upload_policy.publication_authorized=true},'standing_v8_administration_scope_untrusted'],
 ]){
  for(const version of ['v14','v15','v42']){
   const f=fixture({version,mutate});
   try{const before=f.store.replay();assert.equal(f.plan().error,error);assert.deepEqual(f.store.replay(),before)}finally{f.store.close()}
  }
 }
 for(const config of [{funded:false},{valid_until:'2026-12-01T00:00:00Z'}]){
  const f=fixture(config);try{assert.equal(f.plan().ok,false)}finally{f.store.close()}
 }
 const f=fixture();try{
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture'}).ok,true);
  assert.equal(f.plan().ok,false);
 }finally{f.store.close()}
});

test('already-authorized HTTP path performs no consent, mandate or budget writes',async()=>{
 const f=fixture();try{
  const before=f.store.replay();
  assert.equal((await f.http('untrusted-user')).status,403);
  assert.equal((await f.http('owner-session','{"scope":{}}')).status,400);
  const response=await f.http();assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();assert.equal(body.already_authorized_in_scope,true);assert.equal(body.mandate_version,'v14');
  assert.deepEqual(f.store.replay(),before);
  assert.equal(resolveMandate(f.store,ref).version,'v14');
  assert.equal(createEventSourcedExecutionBudgetLedger({store:f.store,budget_id,require_authority_grant:true}).snapshot().available.max_steps,2048);
  assert.equal(recordExecutionBudgetGrant(f.store,{budget_id:'budget:other-steps',mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:1}}).ok,true);
  assert.equal(f.plan().error,'canonical_budget_identity_ambiguous');
  assert.equal(johnBrowserUploadMandatePlan({store:f.store,at_time:NOW}).error,'canonical_budget_not_uniquely_funded');
 }finally{f.store.close()}
});


test('later revision HTTP recognition does not ask for or create a new consent',async()=>{
 const f=fixture({version:'v15'});try{
  const before=f.store.replay();
  const response=await f.http();assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();assert.equal(body.already_authorized_in_scope,true);assert.equal(body.mandate_version,'v15');
  assert.deepEqual(f.store.replay(),before);
 }finally{f.store.close()}
});
