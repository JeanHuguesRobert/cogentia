import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,recordMandateControl,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createProtectedStandingIssuerVerifier} from './john-protected-standing-issuer.js';
import {generateKeyPairSync,sign} from 'node:crypto';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveStandingStep,finishStandingStep} from './john-standing-step-accounting.js';
import {STANDING_BUDGET_ID} from './john-standing-host-policy.js';
const ref='mandate:jhn:john-root',topic='mandate:'+ref,now=()=>new Date('2026-12-09T05:00:00Z');
function fixture(){
 const live=createSqliteCopEventStore(':memory:'),protectedStore=createSqliteCopEventStore(':memory:');
 const declaration={mandate_id:ref,version:'v10',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['host.process.run']}};
 assert.equal(recordMandateDeclaration(protectedStore,declaration).ok,true);
 for(const event of protectedStore.listTopic(topic))assert.equal(live.append(event).ok,true);
 const source={store:protectedStore};
 // Deliberately synthetic trusted host dependencies, not production authority.
 const options={readProtectedAuthority:()=>source,verifyProtectedCustody:s=>s===source,verifyProtectedIssuer:()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref}),now};
 const request=()=>({store:live,mandate:resolveMandate(live,ref),mandate_ref:ref});
 return {live,protectedStore,options,request,close(){live.close();protectedStore.close()}};
}
test('requires independent custody and does not infer a grant',()=>{const f=fixture();try{
 const before=f.live.replay(),other=f.protectedStore.replay();
 const verify=createProtectedStandingIssuerVerifier(f.options),r=verify(f.request());
 assert.equal(r.verified,true,JSON.stringify(r));assert.equal(r.mandate_version,'v10');assert.equal(r.grants_authority,false);
 assert.equal(createProtectedStandingIssuerVerifier({})(f.request()).verified,false);
 assert.equal(createProtectedStandingIssuerVerifier({...f.options,readProtectedAuthority:()=>({store:f.live}),verifyProtectedCustody:()=>true})(f.request()).verified,false);
 assert.equal(createProtectedStandingIssuerVerifier({...f.options,verifyProtectedCustody:()=>false})(f.request()).verified,false);
 assert.equal(createProtectedStandingIssuerVerifier({...f.options,verifyProtectedIssuer:()=>({verified:false})})(f.request()).verified,false);
 assert.deepEqual(f.live.replay(),before);assert.deepEqual(f.protectedStore.replay(),other);
 }finally{f.close()}});
test('local edits and protected revocation cannot authorize',()=>{const f=fixture();try{
 const verify=createProtectedStandingIssuerVerifier(f.options);
 const q=f.request();assert.equal(verify({...q,mandate:{...q.mandate,scope:{allowed_actions:['host.process.run','gmail.send']}}}).verified,false);
 assert.equal(recordMandateControl(f.protectedStore,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture'}).ok,true);
 assert.equal(verify(f.request()).verified,false);
 }finally{f.close()}});
test('live revocation and expiry fail closed',()=>{const f=fixture();try{
 assert.equal(createProtectedStandingIssuerVerifier({...f.options,now:()=>new Date('2028-01-01')})(f.request()).verified,false);
 assert.equal(recordMandateControl(f.live,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture'}).ok,true);
 assert.equal(createProtectedStandingIssuerVerifier(f.options)(f.request()).verified,false);
 }finally{f.close()}});


test('a newer declaration in the live journal requires the same independently held lineage',()=>{const f=fixture();try{
 const m=resolveMandate(f.live,ref);
 assert.equal(recordMandateDeclaration(f.live,{...m,version:'v11'}).ok,true);
 const verify=createProtectedStandingIssuerVerifier(f.options);
 assert.equal(verify(f.request()).reason,'standing_authority_not_synchronized');
 }finally{f.close()}});


test('a control change while reading the evidence invalidates the proof',()=>{const f=fixture();try{
 const verify=createProtectedStandingIssuerVerifier({...f.options,verifyProtectedIssuer:()=>{
  assert.equal(recordMandateControl(f.live,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture concurrent control'}).ok,true);
  return {verified:true,principal_ref:'principal:jhn',mandate_ref:ref};
 }});
 assert.equal(verify(f.request()).verified,false);
 }finally{f.close()}});


test('a separate mandate-control topic appearing after the authority evaluation invalidates the proof',()=>{const f=fixture();try{
 const original=f.live.auditTopicCommitment;let reads=0;
 const live={...f.live,auditTopicCommitment:topic=>{
  if(topic==='mandate:'+ref&&++reads===2)assert.equal(recordMandateControl(f.live,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture late revoke'}).ok,true);
  return original(topic);
 }};
 const verify=createProtectedStandingIssuerVerifier(f.options);
 assert.equal(verify({...f.request(),store:live}).reason,'standing_controls_changed_during_read');
 }finally{f.close()}});

test('protected verifier uses targeted reads, including arbitrary control topics, without global replay',()=>{
 const f=fixture();try{
  const live={...f.live,replay:()=>assert.fail('global live replay')};
  const source={store:{...f.protectedStore,replay:()=>assert.fail('global protected replay')}};
  const verify=createProtectedStandingIssuerVerifier({...f.options,readProtectedAuthority:()=>source,verifyProtectedCustody:s=>s===source});
  assert.equal(verify({...f.request(),store:live}).verified,true);
  recordMandateControl(f.protectedStore,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',topic_id:'custom:controls'});
  assert.equal(verify({...f.request(),store:live}).verified,false);
 }finally{f.close()}
});


test('signed authority evidence does not require the management history',()=>{
 const authority=createSqliteCopEventStore(':memory:');
 const management=createSqliteCopEventStore(':memory:');
 try{
  const keys=generateKeyPairSync('ed25519'),pem=keys.publicKey.export({type:'spki',format:'pem'});
  const proposal={kind:ROOT_MANDATE_KIND,mandate_id:ref,version:'v1',
   principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:['host.process.run'],forbidden_actions:[...RESERVED_ACTIONS]},
   max_delegation_depth:1,budget_limits:{max_steps:3}};
  assert.equal(issueVerifiedJohnRoot({store:authority,proposal,approval:{
   kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',
   payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pem),
   signature_base64:sign(null,canonicalProposalBytes(proposal),keys.privateKey).toString('base64')},
   trustedPublicKeyPem:pem,now:now()}).ok,true);
  // Only synthetic fixture events, from the independently signed fixture
  // source to the management view. No import of a production agent journal.
  for(const event of authority.replay())assert.equal(management.append(event).ok,true);
  const source={store:authority};
  const verify=createProtectedStandingIssuerVerifier({
   readProtectedAuthority:()=>source,verifyProtectedCustody:s=>s===source,
   verifyProtectedIssuer:createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now}),now});
  const request=()=>({store:management,mandate:resolveMandate(management,ref),mandate_ref:ref});
  const before=authority.replay();
  assert.equal(verify(request()).verified,true);
  const ledger=createEventSourcedExecutionBudgetLedger({store:management,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
  const reserved=reserveStandingStep(ledger,{idempotency_key:'fixture-local'});
  assert.equal(reserved.ok,true);
  assert.equal(finishStandingStep(ledger,{reservation_id:reserved.reservation.reservation_id,attempted:true,evidence:{outcome:'fixture'}}).ok,true);
  assert.equal(ledger.snapshot().settled.max_steps,1);
  assert.deepEqual(authority.replay(),before);
  assert.ok(management.replay().length>before.length);
  const verified=verify(request());
  assert.equal(verified.verified,true,JSON.stringify(verified));
  assert.equal(verified.grants_authority,false);
  // Independence is not optional: a revocation retained only at the
  // trusted source must invalidate an otherwise unchanged local view.
  assert.equal(recordMandateControl(authority,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture only'}).ok,true);
  assert.equal(verify(request()).verified,false);
  assert.equal(ledger.snapshot().settled.max_steps,1);
 }finally{authority.close();management.close()}
});
