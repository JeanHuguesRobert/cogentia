import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {validateFractalogActRecord} from '../../../inseme/packages/cop-core/src/fractalog.js';
import {recordMandateDeclaration,recordMandateControl,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {RESERVED_ACTIONS} from './john-root-mandate.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_ADMIN_PROFILE,administrativePolicy} from './john-standing-host-policy.js';
import {BROWSER_UPLOAD_POLICY} from './jhn-browser-upload-mandate-plan.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {canonicalPayloadHash,buildEffectPayload} from './side-effect-authorization.js';
import {assessStandingSuperEffect,claimStandingSuperEffect} from './john-standing-super-admission.js';
import {recordStandingSuperResult,recordStandingSuperJudgment,projectStandingSuperResponsibilities} from './john-standing-super-result.js';
import {projectCompletedPacketEffect} from '../super/root-effect-reconcile.mjs';
const ref='mandate:jhn:john-root',now=new Date('2026-11-26T12:00:00Z'),owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'},{
 headers:{authorization:'Bearer fixture-only'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
async function fixture({amend=true,steps=2}={}){
 const dir=mkdtempSync(join(tmpdir(),'standing-super-local-'));
 const store=createSqliteCopEventStore(join(dir,'principal.sqlite'));
 assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version:'v7',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
 valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
 scope:{allowed_actions:['host.process.run','browser.form.upload'],forbidden_actions:[...RESERVED_ACTIONS],
 budget_ceiling:{max_steps:steps},browser_upload_policy:{...BROWSER_UPLOAD_POLICY},standing_operations:[
 {profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'},
 {profile:'host.process-general/v1',capability:'host.process.run',target:'node:i7-thinkpad-jhr',provider:'windows-ssh',execution_mode:'normal'}]}}).ok,true);
 assert.equal(recordExecutionBudgetGrant(store,{budget_id:'budget:'+ref,mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:steps},authority_version:1}).ok,true);
 if(amend){
  // Explicit synthetic historical fixture; no production proposal generator.
  const prior=resolveMandate(store,ref),scope=structuredClone(prior.scope);
  scope.standing_operations.push({...STANDING_ADMIN_PROFILE});
  scope.administrative_policy=administrativePolicy();
  const mandate={mandate_ref:ref,principal_ref:'principal:jhn',expected_version:'v7',
   scope,valid_from:prior.valid_from,valid_until:prior.valid_until,reason:'fixture administrative amendment'};
  const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
  const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='fixture-owner'?{id:owner,email_confirmed_at:now.toISOString(),is_anonymous:false}:null}})}};
  const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient,clock:()=>now});
  assert.equal((await workflow.applyAuthenticated({session:{accessToken:'fixture-owner'},mandate})).ok,true);
 }
 const packetStore=createSqliteCopEventStore(join(dir,'packet.sqlite'));
 const packet_ref='pkt-fixture-administration';
 const primary_store_id='sqlite:fixture-packet';
 const budget_id='budget:'+packet_ref;
 // This test exercises the packet-local COP accounting and admission
 // contract, not the scheduler or continuation creation machinery.
 const packet={packet_id:packet_ref,placements:[{store_id:primary_store_id,
   store_kind:'sqlite',locator:primary_store_id+'#'+packet_ref,is_primary:true}]};
 assert.equal(packetStore.append({topic_id:'packet:'+packet_ref,packet_id:packet_ref,
   payload:{packet}}).ok,true);
 const parent_ledger=createEventSourcedExecutionBudgetLedger({
   store,budget_id:'budget:'+ref,require_authority_grant:true});
 const delegation=reserveEventSourcedDelegatedBudget({store,child_store:packetStore,
   child_source_ref:primary_store_id+'#'+packet_ref,parent_ledger,child_budget_id:budget_id,
   child_mandate_ref:ref,principal_ref:'principal:jhn',allocation:{max_steps:steps},
   idempotency_key:packet_ref});
 assert.equal(delegation.ok,true,JSON.stringify(delegation));
 const context={store:packetStore,primary_store_id,budget_id,
   allocation_ref:delegation.reservation.reservation_id};
 const request={packet_ref,request_id:'fixture-administrative-act',principal_ref:'principal:jhn',actor_ref:'agent:jhn',mandate_ref:ref,mandate_version:'v8',
 capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'super',
 command:'sudo -n systemctl restart example.service',timeout_ms:15000,
 purpose:'Fixture service restart',effect_class:'service_installation_configuration_and_deployment',
 recovery_ref:'fixture:restore-service',before_state_hash:'sha256:'+'a'.repeat(64)};
 request.payload_hash=canonicalPayloadHash(buildEffectPayload(request.capability,request,{target:request.target,provider:request.provider}));
 const input={store,auth,request,at_time:now,
  // Explicit synthetic protected-host dependencies. No production issuer,
  // custody, judgment, grant or command execution is simulated as real.
  resolvePacketContext:({packet_ref:id})=>id===packet_ref?context:null,
  verifyProtectedCustody:({store:s})=>s===store,
  verifyIssuer:({mandate,mandate_ref})=>({verified:mandate.version==='v8',principal_ref:'principal:jhn',mandate_ref}),
  verifyIntent:({request:r,payload_hash})=>({allowed:r.command===request.command,effect_class:r.effect_class,payload_hash,evidence_ref:'fixture:judgment'})};
 return {store,packetStore,input,request,context,delegation,close(){packetStore.close();store.close();rmSync(dir,{recursive:true,force:true})}};
}
test('v8 preflight binds exact administrative act without a grant or mutation',async()=>{
 const f=await fixture();try{
  const before=f.store.replay().length,localBefore=f.packetStore.replay().length,r=assessStandingSuperEffect(f.input);
  assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.grant,null);assert.equal(r.executed,false);
  assert.equal(r.payload_hash,f.request.payload_hash);assert.equal(r.mandate_version,'v8');
  assert.equal(r.requires_root_issuance,true);assert.equal(f.store.replay().length,before);assert.equal(f.packetStore.replay().length,localBefore);
 }finally{f.close()}
});
test('requires protected custody, real caller, issuer and exact intent',async()=>{
 const f=await fixture();try{
  const before=f.store.replay().length,localBefore=f.packetStore.replay().length;
  for(const change of [{verifyProtectedCustody:()=>false},{verifyProtectedCustody:undefined},
   {resolvePacketContext:()=>null},{resolvePacketContext:()=>({...f.context,primary_store_id:'sqlite:foreign'})},
   {resolvePacketContext:()=>({...f.context,allocation_ref:'forged'})},{auth:{...auth}},{verifyIssuer:()=>({verified:false})},{verifyIntent:()=>({allowed:true})},
   {verifyIntent:()=>{throw Error('unavailable')}}]){
   assert.equal(assessStandingSuperEffect({...f.input,...change}).ok,false);
  }
  for(const change of [{packet_ref:'pkt-foreign'},{packet_ref:undefined},{target:'node:i7-thinkpad-jhr'},{execution_mode:'normal'},{mandate_version:'v7'},
   {command:'sudo -n true'},{effect_class:'self_authorization_or_mandate_change'},{before_state_hash:'missing'},
   {recovery_ref:''},{actor_ref:'agent:jhn.subagent:other'}]){
   assert.equal(assessStandingSuperEffect({...f.input,request:{...f.request,...change}}).ok,false);
  }
  assert.equal(f.store.replay().length,before);assert.equal(f.packetStore.replay().length,localBefore);
 }finally{f.close()}
});
test('v7, revocation and exhausted budget refuse administrative admission',async()=>{
 const a=await fixture({amend:false}),b=await fixture({steps:1});try{
  assert.equal(assessStandingSuperEffect(a.input).ok,false);
  const ledger=b.delegation.child_ledger;
  assert.equal(ledger.reserve({idempotency_key:'fixture',expected_version:ledger.snapshot().version,demand:{max_steps:1}}).ok,true);
  assert.equal(assessStandingSuperEffect(b.input).error,'budget_exhausted');
  assert.equal(recordMandateControl(b.store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture'}).ok,true);
  assert.equal(assessStandingSuperEffect(b.input).ok,false);
 }finally{a.close();b.close()}
});

test('packet-local reservation and FractaLog are atomic; root allocation unchanged',async()=>{
 const f=await fixture({steps:3});try{
  const rootBefore=f.store.replay(),localBefore=f.packetStore.replay().length;
  const r=claimStandingSuperEffect(f.input);
  assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.phase,'PACKET_COP_PREPARED_NOT_ISSUED');
  assert.equal(r.grant,null);assert.equal(r.executed,false);
  assert.equal(r.requires_protected_claim,true);
  const ledger=f.delegation.child_ledger;
  assert.equal(ledger.snapshot().reserved.max_steps,1);
  const entries=f.packetStore.listTopic('packet:'+f.request.packet_ref);
  assert.equal(entries.length,2);assert.equal(entries[1].event_id,r.packet_claim_event_id);
  const log=entries[1].payload;
  assert.equal(validateFractalogActRecord(log).ok,true);
  assert.equal(log.effect.payload_hash,f.request.payload_hash);
  assert.equal(log.effect.before_state_hash,f.request.before_state_hash);
  assert.equal(log.effect.recovery_ref,f.request.recovery_ref);
  assert.equal(log.effect.command,undefined);
  assert.equal(log.authority.budget_reservation_id,r.budget_reservation_id);
  assert.equal(log.trace.packet_ref,f.request.packet_ref);
  assert.deepEqual(entries[1].parent_event_ids,[entries[0].event_id]);
  assert.equal(f.packetStore.auditTopicCommitment('packet:'+f.request.packet_ref).ok,true);
  assert.equal(f.packetStore.replay().length,localBefore+2);
  assert.deepEqual(f.store.replay(),rootBefore);
  assert.equal(claimStandingSuperEffect(f.input).error,'administrative_request_already_reserved');
  assert.equal(ledger.snapshot().reserved.max_steps,1);
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture'}).ok,true);
  assert.equal(claimStandingSuperEffect({...f.input,request:{...f.request,request_id:'after-revoke'}}).ok,false);
  assert.equal(ledger.snapshot().reserved.max_steps,1);
 }finally{f.close()}
});

test('failed packet append rolls back its budget reservation without touching root',async()=>{
 const f=await fixture({steps:3});try{
  const rootBefore=f.store.replay(),localBefore=f.packetStore.replay();
  const broken={...f.packetStore,transaction:fn=>f.packetStore.transaction(tx=>fn({
    ...tx,append:e=>e.topic?.id==='packet:'+f.request.packet_ref
      ?{ok:false,error:'fixture_append_failure'}:tx.append(e)
  }))};
  const result=claimStandingSuperEffect({...f.input,resolvePacketContext:()=>({...f.context,store:broken})});
  assert.equal(result.error,'packet_administrative_claim_failed');
  assert.deepEqual(f.packetStore.replay(),localBefore);
  assert.deepEqual(f.store.replay(),rootBefore);
  assert.equal(f.delegation.child_ledger.snapshot().reserved.max_steps,0);
  assert.equal(claimStandingSuperEffect(f.input).ok,true);
 }finally{f.close()}
});
test('several local acts use one allocation; only a summary returns to the parent',async()=>{
 const f=await fixture({steps:3});try{
  const before=f.store.replay();
  for(const request_id of ['first-act','second-act']){
   const r=claimStandingSuperEffect({...f.input,request:{...f.request,request_id}});
   assert.equal(r.ok,true,JSON.stringify(r));
   // Fixture only: settlement stands for a verified outcome, no real effect.
   const ledger=f.delegation.child_ledger;
   assert.equal(ledger.settle({reservation_id:r.budget_reservation_id,
     expected_version:ledger.snapshot().version,usage:{max_steps:1},
     evidence:{fixture:true}}).ok,true);
  }
  assert.deepEqual(f.store.replay(),before);
  const closed=f.delegation.close();
  assert.equal(closed.ok,true,JSON.stringify(closed));
  assert.equal(closed.evidence.kind,'fractalog.local-budget-summary/v1');
  assert.equal(closed.evidence.source_ref,f.context.primary_store_id+'#'+f.request.packet_ref);
  assert.equal(f.store.replay().length,before.length+1);
  assert.equal(f.store.listTopic('packet:'+f.request.packet_ref).length,0);
  const parent=createEventSourcedExecutionBudgetLedger({store:f.store,budget_id:'budget:'+ref,require_authority_grant:true});
  assert.equal(parent.snapshot().settled.max_steps,2);
  assert.equal(parent.snapshot().available.max_steps,1);
  assert.equal(claimStandingSuperEffect({...f.input,request:{...f.request,request_id:'after-close'}}).ok,false);
 }finally{f.close()}
});

function prepareReturn(f,{ok=true,timeout=false}={}){
 const prepared=claimStandingSuperEffect(f.input);
 assert.equal(prepared.ok,true,JSON.stringify(prepared));
 const q=f.request;
 const receipt={schema:'cogentia.super.packet-receipt/v2',
   packet_ref:q.packet_ref,packet_claim_event_id:prepared.packet_claim_event_id,
   target:q.target,payload_hash:q.payload_hash,principal_ref:q.principal_ref,
   actor_ref:q.actor_ref,mandate_ref:q.mandate_ref,mandate_version:q.mandate_version,
   budget_reservation_id:prepared.budget_reservation_id,before_state_hash:q.before_state_hash,
   after_state_hash:'sha256:'+'b'.repeat(64),
   authorization_id:'sea_4944ba77-7140-4bbd-af6c-278bb0030704',
   receipt_ref:'fixture:node:fracta2:receipt:1',attempted:true,ok,timeout,
   exit_code:ok?0:timeout?null:1,observed_at:'2026-11-26T12:00:04Z',
   stdout:'fixture-not-for-packet',stderr:'fixture-not-for-packet'};
 const input={resolvePacketContext:f.input.resolvePacketContext,
   packet_ref:q.packet_ref,packet_claim_event_id:prepared.packet_claim_event_id,
   // The fixture stands in for the node's trusted receipt source, NOT a
   // production verifier or a root execution.
   receipt_candidate:{receipt_ref:receipt.receipt_ref},
   verifyBrokerReceipt:({candidate})=>({verified:candidate?.receipt_ref===receipt.receipt_ref,
     receipt:structuredClone(receipt),observation:{observation_ref:'fixture:state-observation',evidence_ref:'fixture:state',execution_receipt_ref:receipt.receipt_ref,after_state_hash:receipt.after_state_hash,observed_at:receipt.observed_at}})};
 return {prepared,receipt,input};
}
test('verified node result settles locally and links causal act; duplicate delivery is harmless',async()=>{
 const f=await fixture({steps:3});try{
  const {input,prepared,receipt}=prepareReturn(f);
  const rootBefore=f.store.replay(),localBefore=f.packetStore.replay().length;
  const result=recordStandingSuperResult(input);
  assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.executed_ok,true);
  assert.equal(result.grants_authority,false);assert.equal(result.budget_settled,true);
  assert.deepEqual(f.store.replay(),rootBefore);
  assert.equal(f.packetStore.replay().length,localBefore+3);
  const entries=f.packetStore.listTopic('packet:'+f.request.packet_ref);
  const last=entries.at(-2);
  assert.equal(last.event_id,result.result_event_id);
  assert.equal(validateFractalogActRecord(last.payload).ok,true);
  assert.equal(last.payload.act_id,entries.at(-3).payload.act_id);
  assert.ok(last.parent_event_ids.includes(prepared.packet_claim_event_id));
  assert.equal(last.payload.effect.receipt_ref,receipt.receipt_ref);
  assert.equal(last.payload.effect.after_state_hash,undefined);
  assert.equal(entries.at(-1).payload.effect.after_state_hash,receipt.after_state_hash);
  assert.equal(result.postcondition_status,'unassessed');
  assert.equal(JSON.stringify(f.packetStore.replay()).includes('fixture-not-for-packet'),false);
  const retry=recordStandingSuperResult(input);
  assert.equal(retry.duplicate,true);assert.equal(retry.result_event_id,result.result_event_id);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
  assert.equal(f.delegation.child_ledger.snapshot().reserved.max_steps,0);
  const conflicting=recordStandingSuperResult({...input,verifyBrokerReceipt:()=>({
    verified:true,receipt:{...receipt,exit_code:1,ok:false}})});
  assert.equal(conflicting.error,'administrative_receipt_conflict');
  assert.equal(f.packetStore.auditTopicCommitment('packet:'+f.request.packet_ref).ok,true);
 }finally{f.close()}
});
test('unverified or misbound results leave local reservation pending',async()=>{
 const f=await fixture();try{
  const {input,receipt}=prepareReturn(f);
  const before=f.packetStore.replay();
  for(const change of [{verifyBrokerReceipt:undefined},{receipt_candidate:{receipt_ref:'fake'}},
    {verifyBrokerReceipt:()=>({verified:false,receipt})},
    {resolvePacketContext:()=>({...f.context,primary_store_id:'sqlite:foreign'})},
    {packet_claim_event_id:'unknown-event'}])
    assert.equal(recordStandingSuperResult({...input,...change}).ok,false);
  for(const change of [{packet_ref:'pkt-other'},{packet_claim_event_id:'another'},
    {mandate_version:'v7'},{payload_hash:'sha256:'+'d'.repeat(64)},
    {budget_reservation_id:'another'},{attempted:false},
    {ok:true,exit_code:1},{timeout:true}]){
    assert.equal(recordStandingSuperResult({...input,verifyBrokerReceipt:()=>({
      verified:true,receipt:{...receipt,...change}})}).ok,false,JSON.stringify(change));
  }
  assert.deepEqual(f.packetStore.replay(),before);
  assert.equal(f.delegation.child_ledger.snapshot().reserved.max_steps,1);
 }finally{f.close()}
});
test('past attempted failure remains accountable after mandate revocation; no new authority',async()=>{
 const f=await fixture();try{
  const {input}=prepareReturn(f,{ok:false,timeout:true});
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ref,
    action:'revoke',reason:'fixture'}).ok,true);
  const before=f.store.replay(),result=recordStandingSuperResult(input);
  assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.executed_ok,false);
  assert.equal(result.grants_authority,false);
  assert.equal(f.packetStore.listTopic('packet:'+f.request.packet_ref).at(-2).payload.act_phase,'failed');
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
  assert.deepEqual(f.store.replay(),before);
  assert.equal(claimStandingSuperEffect({...f.input,request:{...f.request,request_id:'new-after-revoke'}}).ok,false);
 }finally{f.close()}
});
test('failed result append rolls back settlement; exact receipt can be retried',async()=>{
 const f=await fixture();try{
  const {input}=prepareReturn(f);
  const before=f.packetStore.replay();
  const broken={...f.packetStore,transaction:fn=>f.packetStore.transaction(tx=>fn({
    ...tx,append:e=>e.topic?.id==='packet:'+f.request.packet_ref?{ok:false}:tx.append(e)
  }))};
  const fail=recordStandingSuperResult({...input,resolvePacketContext:()=>({...f.context,store:broken})});
  assert.equal(fail.error,'packet_result_append_failed');
  assert.deepEqual(f.packetStore.replay(),before);
  assert.equal(f.delegation.child_ledger.snapshot().reserved.max_steps,1);
  assert.equal(recordStandingSuperResult(input).ok,true);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
 }finally{f.close()}
});


test('three localities: node receipt projection returns to owning packet and only summary reaches Principal',async()=>{
 const f=await fixture({steps:3}),dir=mkdtempSync(join(tmpdir(),'standing-super-node-'));
 const node=createSqliteCopEventStore(join(dir,'node.sqlite'));
 try{
  const {prepared,receipt:r,input}=prepareReturn(f);
  const rootBefore=f.store.replay(),packetBefore=f.packetStore.replay();
  // Synthetic node-side claim and consumed grant, representing the future
  // protected issuer; no live grant is minted and no command is executed.
  const claim=node.append({event_type:'PrivilegedEffectClaim',
    topic:{id:'privileged-issuer:'+r.budget_reservation_id,seq:1},
    epistemic_status:'normative',payload:{kind:'PrivilegedEffectClaim',
      verification:'verified_standing_mandate',mandate_version:r.mandate_version,
      budget_reservation_id:r.budget_reservation_id,effect_hash:r.payload_hash,
      packet_ref:r.packet_ref,packet_claim_event_id:r.packet_claim_event_id,
      target:r.target,principal_ref:r.principal_ref,actor_ref:r.actor_ref,
      before_state_hash:r.before_state_hash}});
  assert.equal(claim.ok,true);
  const grant={authorization_id:r.authorization_id,authority_origin:'verified_mission',
    single_use:true,action_class:'host.process.run',mandate_ref:r.mandate_ref,mandate_version:r.mandate_version,
    principal:r.principal_ref,actor:r.actor_ref,target:{node:r.target},payload_hash:r.payload_hash,
    budget_reservation_id:r.budget_reservation_id,consumed_at:'2026-11-26T12:00:01Z',
    provenance:{cop_claim_event_id:claim.event.event_id,packet_ref:r.packet_ref,
      packet_claim_event_id:r.packet_claim_event_id}};
  const common={authorization_id:r.authorization_id,payload_hash:r.payload_hash};
  const logEntries=[{...common,event:'cop_reserve',at:'2026-11-26T12:00:01Z'},
    {...common,event:'effect_result',ok:true,timeout:false,exit_code:0,at:'2026-11-26T12:00:02Z'}];
  const verifyBrokerReceipt=()=>projectCompletedPacketEffect({
    store:node,grant,logEntries,authorization_id:r.authorization_id});
  const first=recordStandingSuperResult({...input,verifyBrokerReceipt});
  assert.equal(first.ok,true,JSON.stringify(first));
  assert.equal(first.state_observed,false);
  assert.equal(first.postcondition_status,'unassessed');
  assert.equal(f.packetStore.replay().length,packetBefore.length+2);
  assert.equal(f.delegation.child_ledger.snapshot().reserved.max_steps,0);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
  logEntries.push({...common,event:'effect_state_observed',target:r.target,
    packet_claim_event_id:r.packet_claim_event_id,before_state_hash:r.before_state_hash,
    after_state_hash:r.after_state_hash,evidence_ref:'fixture:state-observation',
    at:'2026-11-26T12:00:04Z'});
  const proof=verifyBrokerReceipt();assert.equal(proof.ok,true,JSON.stringify(proof));
  const result=recordStandingSuperResult({...input,verifyBrokerReceipt});
  assert.equal(result.ok,true,JSON.stringify(result));
  const observed=f.packetStore.listTopic('packet:'+r.packet_ref).at(-1);
  assert.equal(result.result_event_id,first.result_event_id);
  assert.equal(result.state_observed,true);
  assert.equal(observed.payload.effect.execution_receipt_ref,proof.receipt.receipt_ref);
  assert.equal(observed.payload.effect.after_state_hash,r.after_state_hash);
  assert.equal(observed.payload.authority.budget_reservation_id,prepared.budget_reservation_id);
  assert.equal(node.replay().length,1);
  assert.deepEqual(f.store.replay(),rootBefore);
  assert.equal(recordStandingSuperResult({...input,verifyBrokerReceipt}).duplicate,true);
  const closed=f.delegation.close();
  assert.equal(closed.ok,true,JSON.stringify(closed));
  assert.equal(f.store.replay().length,rootBefore.length+1);
  assert.equal(f.store.listTopic('packet:'+r.packet_ref).length,0);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
 }finally{node.close();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('failure without final observation is charged once; observation append failure and retry do not replay the effect',async()=>{
 const f=await fixture();try{
  const {input,receipt}=prepareReturn(f,{ok:false,timeout:true});
  const rootBefore=f.store.replay();
  const broken={...f.packetStore,transaction:fn=>f.packetStore.transaction(tx=>fn({
    ...tx,append:e=>e.topic?.id==='packet:'+f.request.packet_ref&&e.idempotency_key?.endsWith(':state')
      ?{ok:false,error:'fixture_observation_failure'}:tx.append(e)
  }))};
  const result=recordStandingSuperResult({...input,resolvePacketContext:()=>({...f.context,store:broken})});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.executed_ok,false);
  assert.equal(result.budget_settled,true);
  assert.equal(result.state_observed,false);
  assert.equal(result.observation_error,'packet_state_observation_append_failed');
  assert.equal(result.assessment_required,true);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
  const retry=recordStandingSuperResult(input);
  assert.equal(retry.ok,true,JSON.stringify(retry));
  assert.equal(retry.result_event_id,result.result_event_id);
  assert.equal(retry.state_observed,true);
  assert.equal(retry.postcondition_status,'unassessed');
  const conflict=recordStandingSuperResult({...input,verifyBrokerReceipt:()=>({
    verified:true,receipt,observation:{observation_ref:'fixture:other',evidence_ref:'fixture:other',
      execution_receipt_ref:receipt.receipt_ref,after_state_hash:'sha256:'+'d'.repeat(64),observed_at:receipt.observed_at}})});
  assert.equal(conflict.observation_error,'administrative_observation_conflict');
  assert.equal(conflict.budget_settled,true);
  assert.equal(f.delegation.child_ledger.snapshot().settled.max_steps,1);
  assert.deepEqual(f.store.replay(),rootBefore);
 }finally{f.close()}
});

test('responsible judgment distinguishes unsuccessful work from damage; repair remains attributable until verified',async()=>{
 const f=await fixture({steps:3});try{
   const {input,prepared}=prepareReturn(f,{ok:false,timeout:true});
   const base={resolvePacketContext:f.input.resolvePacketContext,packet_ref:f.request.packet_ref,
     packet_claim_event_id:prepared.packet_claim_event_id};
   const project=()=>projectStandingSuperResponsibilities(base);
   assert.equal(project().accountability_ready,false);
   assert.equal(recordStandingSuperJudgment({...base,verifyJudgment:()=>({verified:true})}).ok,false);
   const result=recordStandingSuperResult(input);
   assert.equal(result.ok,true);
   assert.equal(project().accountability_ready,false);
   const rootBefore=f.store.replay();
   const budgetBefore=f.delegation.child_ledger.snapshot();
   const assessment={verified:true,basis_event_id:result.state_observation_event_id,
     responsible_agent_ref:f.request.actor_ref,evidence_ref:'fixture:judgment',
     postcondition:'unsatisfied',repair_required:true,repair_purpose:'Restore affected fixture'};
   const saved=recordStandingSuperJudgment({...base,verifyJudgment:()=>assessment});
   assert.equal(saved.ok,true,JSON.stringify(saved));
   assert.equal(project().acts[0].repair_status,'open');
   assert.equal(project().accountability_ready,false);
   assert.equal(recordStandingSuperJudgment({...base,verifyJudgment:()=>assessment}).duplicate,true);
   assert.equal(recordStandingSuperJudgment({...base,verifyJudgment:()=>({...assessment,repair_required:false})}).error,'administrative_judgment_conflict');
   const repaired={verified:true,basis_event_id:saved.event_id,responsible_agent_ref:f.request.actor_ref,
     evidence_ref:'fixture:verified-restoration',disposition:'repaired',repair_packet_ref:f.request.packet_ref};
   assert.equal(recordStandingSuperJudgment({...base,kind:'repair-resolution',
     verifyJudgment:()=>({...repaired,verified:false})}).ok,false);
   assert.equal(project().accountability_ready,false);
   const disposition=recordStandingSuperJudgment({...base,kind:'repair-resolution',verifyJudgment:()=>repaired});
   assert.equal(disposition.ok,true,JSON.stringify(disposition));
   assert.equal(project().accountability_ready,true);
   assert.equal(project().acts[0].postcondition,'unsatisfied');
   assert.equal(project().acts[0].repair_status,'repaired');
   assert.deepEqual(f.delegation.child_ledger.snapshot(),budgetBefore);
   assert.deepEqual(f.store.replay(),rootBefore);
 }finally{f.close()}
});
test('a failed process does not create a repair obligation without a responsible judgment',async()=>{
 const f=await fixture();try{
   const {input,prepared}=prepareReturn(f,{ok:false});
   const result=recordStandingSuperResult(input);
   const base={resolvePacketContext:f.input.resolvePacketContext,packet_ref:f.request.packet_ref,
     packet_claim_event_id:prepared.packet_claim_event_id};
   assert.equal(projectStandingSuperResponsibilities(base).acts[0].repair_status,'unassessed');
   const a={verified:true,basis_event_id:result.state_observation_event_id,
     responsible_agent_ref:f.request.actor_ref,evidence_ref:'fixture:no-damage',
     postcondition:'unsatisfied',repair_required:false};
   const r=recordStandingSuperJudgment({...base,verifyJudgment:()=>a});
   assert.equal(r.ok,true,JSON.stringify(r));
   assert.equal(projectStandingSuperResponsibilities(base).accountability_ready,true);
   assert.equal(projectStandingSuperResponsibilities(base).acts[0].postcondition,'unsatisfied');
   assert.equal(recordStandingSuperJudgment({...base,kind:'repair-resolution',
     verifyJudgment:()=>({verified:true})}).error,'repair_obligation_missing');
 }finally{f.close()}
});
test('repair transfer needs verified acceptance by another packet; preserves original judgment and attribution',async()=>{
 const f=await fixture();try{
   const {input,prepared}=prepareReturn(f,{ok:false});
   const result=recordStandingSuperResult(input);
   const base={resolvePacketContext:f.input.resolvePacketContext,packet_ref:f.request.packet_ref,
     packet_claim_event_id:prepared.packet_claim_event_id};
   const responsible_agent_ref=f.request.actor_ref;
   const a=recordStandingSuperJudgment({...base,verifyJudgment:()=>({
     verified:true,basis_event_id:result.state_observation_event_id,responsible_agent_ref,
     evidence_ref:'fixture:damage-assessment',postcondition:'unsatisfied',
     repair_required:true,repair_purpose:'Restore fixture'})});
   assert.equal(a.ok,true,JSON.stringify(a));
   const transfer={verified:true,basis_event_id:a.event_id,responsible_agent_ref,
     evidence_ref:'fixture:recipient-acceptance',disposition:'transferred',repair_packet_ref:'pkt-repair'};
   const close=changes=>recordStandingSuperJudgment({...base,kind:'repair-resolution',
     verifyJudgment:()=>({...transfer,...changes})});
   assert.equal(close({verified:false}).ok,false);
   assert.equal(close({repair_packet_ref:base.packet_ref}).error,'repair_disposition_invalid');
   assert.equal(close({responsible_agent_ref:'agent:other'}).ok,false);
   assert.equal(projectStandingSuperResponsibilities(base).accountability_ready,false);
   const accepted=close({});
   assert.equal(accepted.ok,true,JSON.stringify(accepted));
   assert.equal(close({}).duplicate,true);
   const view=projectStandingSuperResponsibilities(base);
   assert.equal(view.accountability_ready,true);
   assert.equal(view.acts[0].repair_status,'transferred');
   assert.equal(view.acts[0].repair_packet_ref,'pkt-repair');
   assert.equal(view.acts[0].responsible_agent_ref,responsible_agent_ref);
   assert.equal(view.acts[0].postcondition,'unsatisfied');
 }finally{f.close()}
});
