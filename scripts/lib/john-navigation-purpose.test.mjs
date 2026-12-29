import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {resolveMandate,recordMandateControl,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {runJohnRequest} from './john-run.js';
import {navigationOpenContract} from './john-cop-navigation-contract.js';
import {executeJohnNavigationPurpose} from './john-navigation-purpose-execution.mjs';
import {NAVIGATION_PURPOSE_REF as SEM,NAVIGATION_TECHNICAL_CAPABILITY as TECH,classifyNavigationPurpose} from './john-navigation-purpose.mjs';
import {johnNavigationPurposePlan} from './jhn-navigation-purpose-mandate-plan.js';
import {commissionedEffectiveVersion} from './commissioned-mandate-continuity.mjs';
const REF='mandate:jhn:john-root',origin='https://jhn.example.test',owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const args={action:'open',browser_instance_id:'fracta2-hosted',url:'https://example.org/',active:false};
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
 {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
const req={version:'john.request.v1',request_id:'nav-purpose-fixture',principal:{id:'principal:jhn'},
 mandate:{id:'mandate:chatgpt-corpus-coding',version:'1'},budget:{id:'budget:'+REF},exposure:'bounded',capability:TECH,
 execution_budget:{max_steps:4,max_tool_calls:1,max_internal_effects:1,max_external_effects:0,max_subagents:0,max_elapsed_ms:10000},
 handler:{id:'bounded.once',kind:'capability_once_bounded',allowed_capabilities:[TECH]},input:{prompt:'Consult web document',arguments:args}};
function fixture(){
 const store=createSqliteCopEventStore(':memory:');
 const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
 const root={kind:ROOT_MANDATE_KIND,mandate_id:REF,version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-01-01T00:00:00.000Z',valid_until:'2027-12-31T00:00:00.000Z',
  scope:{allowed_actions:['browser.hosted.inspect','browser.navigation.instances'],forbidden_actions:[...RESERVED_ACTIONS]},
  budget_limits:{max_steps:16},max_delegation_depth:0};
 const approval={kind:'cogentia.principal-signature/v1',principal_ref:root.principal_ref,payload_hash:proposalHash(root),
  key_fingerprint:publicKeyFingerprint(pem),signature_base64:sign(null,canonicalProposalBytes(root),key.privateKey).toString('base64')};
 assert.equal(issueVerifiedJohnRoot({store,proposal:root,approval,trustedPublicKeyPem:pem}).ok,true);
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem});
 const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
 const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:{id:token==='OWNER'?owner:'other',email_confirmed_at:'confirmed',is_anonymous:false}}})}};
 const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient});
 const plan=(source=store)=>johnNavigationPurposePlan({store:source,verifyIssuer});
 const handler=createJhnConsentHttpHandler({workflow,origin,exactNavigationPurposePlan:plan});
 const post=(body,token='OWNER',from=origin)=>handler(new Request(origin+'/api/cop/principal-consent/navigation-purpose-apply',
  {method:'POST',headers:{origin:from,authorization:'Bearer '+token},body:JSON.stringify(body)}));
 let calls=0;
 const contract=navigationOpenContract({name:TECH,kind:'tool',risk:'internal_recoverable',resultVisibility:'reasoner',
  async execute(input){assert.deepEqual(input,args);calls++;return {tab:{id:42}}}},
  {name:'browser.hosted.inspect',risk:'read_only',kind:'tool',async execute(){return {tabs:[{id:42,url:args.url}]}}});
 const execute=(request=req,extra={})=>executeJohnNavigationPurpose({store,auth,request,mandate_ref:REF,
  version_pin:resolveMandate(store,REF).version,verifyIssuer,contract,
  run:(admission,capability)=>runJohnRequest(request,{capabilities:[capability],...admission,requiredEvents:false}),...extra});
 const ledger=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+REF,require_authority_grant:true});
 return {store,plan,post,execute,ledger,verifyIssuer,calls:()=>calls,close:()=>store.close()};
}
test('real consent and bounded executor use the semantic reference, not the generic browser permission',async()=>{
 const f=fixture();try{
   const before=f.store.replay(),plan=f.plan();
   assert.equal(plan.ok,true,JSON.stringify(plan));assert.deepEqual(plan.added_capabilities,[SEM]);
   assert.equal((await f.execute()).error,'capability_out_of_scope');
   assert.equal((await f.post({plan_hash:plan.plan_hash},'OTHER')).status,403);
   assert.equal((await f.post({plan_hash:plan.plan_hash},'OWNER','https://foreign.invalid')).status,403);
   assert.equal((await f.post({plan_hash:'sha256:'+'0'.repeat(64)})).status,409);
   assert.equal((await f.post({plan_hash:plan.plan_hash,scope:{}})).status,400);
   assert.deepEqual(f.store.replay(),before);
   const response=await f.post({plan_hash:plan.plan_hash});
   assert.equal(response.status,200,await response.clone().text());
   const m=resolveMandate(f.store,REF);
   assert.equal(m.version,'v2');
   assert.equal(f.verifyIssuer({store:f.store,mandate:m,mandate_ref:REF}).verified,true);
   assert.equal(commissionedEffectiveVersion(f.store,REF,'v1'),'v2');
   assert.equal(evaluateMandate(f.store,{mandate_ref:REF,version_pin:'v2',capability:TECH}).granted,false);
   assert.equal(evaluateMandate(f.store,{mandate_ref:REF,version_pin:'v2',capability:SEM}).granted,true);
   assert.deepEqual(m.scope.forbidden_actions,RESERVED_ACTIONS);
   assert.equal(f.ledger().snapshot().limits.max_steps,16);
   const repeat=await f.post({plan_hash:plan.plan_hash});assert.equal((await repeat.json()).already_authorized_in_scope,true);
   for(const bad of [{...args,action:'close'},{...args,action:'insert_text'},{...args,browser_instance_id:'other'},
    {...args,purpose_ref:'purpose:other'},{...args,url:'http://example.org/'}]){
     assert.equal(classifyNavigationPurpose(bad),null);
     const r=await f.execute({...req,input:{...req.input,arguments:bad}});assert.equal(r.executed,false);
   }
   assert.equal(f.calls(),0);
   assert.equal((await f.execute(req,{auth:{...auth}})).executed,false);
   const done=await f.execute();assert.equal(done.ok,true,JSON.stringify(done));
   assert.equal(done.canonical_authority_ref,SEM);
   assert.equal(f.calls(),1);assert.equal(done.settled_steps,2);
   const evidence=f.store.listTopic('execution-budget:budget:'+REF).findLast(e=>e.event_type==='ExecutionBudgetSettlement').payload.evidence;
   assert.equal(evidence.semantic_authority_ref,SEM);assert.equal(evidence.technical_capability,TECH);
   const proof=done.events.find(e=>e.type==='john.tool.receipt').data.cop_spend;
   assert.equal(proof.semantic_authority_ref,SEM);
   assert.equal(proof.technical_capability,TECH);
   assert.equal(proof.mandate_version,'v2');
   assert.equal(proof.receipt_ref,done.receipt_ref);
   assert.equal(proof.accounting_complete,true);
   assert.equal((await f.execute()).error,'canonical_bounded_request_duplicate');assert.equal(f.calls(),1);
   recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:REF,action:'revoke'});
   assert.equal((await f.execute({...req,request_id:'after-revoke'})).executed,false);
   assert.equal(f.calls(),1);
 }finally{f.close()}
});
