import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateControl,resolveMandate,recordMandateDeclaration,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,canonicalProposalBytes,proposalHash,RESERVED_ACTIONS} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {sshFingerprint,SSHSIG_NAMESPACE} from './john-sshsig-approval.js';
import {JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY} from './john-native-resource-scope.mjs';
import {amendVerifiedJohnRoot} from './john-mandate-amendment.js';
import {AMENDMENT_SSH_NAMESPACE} from './john-mandate-amendment-proof.js';
import {prepareGuideServiceMandate,issueGuideServiceMandate,verifyGuideServiceMandate,GUIDE_NAMESPACE,GUIDE_REF,GUIDE_ACTOR,GUIDE_CAPABILITY,GUIDE_SYNTHESIS_REF,GUIDE_SYNTHESIS_CAPABILITY} from './guide-service-mandate.mjs';
const now=new Date('2026-12-14T06:00:00.000Z');
function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'guide-service-')),store=createSqliteCopEventStore(':memory:');
 const key=join(dir,'key');execFileSync('ssh-keygen',['-q','-t','rsa','-b','2048','-N','','-f',key]);
 const pub=readFileSync(key+'.pub','utf8'),fingerprint=sshFingerprint(pub);
 const keys={trustedSshPublicKey:pub,expectedSshFingerprint:fingerprint};
 let i=0;
 const sign=(p,namespace=GUIDE_NAMESPACE)=>{
  const file=join(dir,'sign-'+(++i));writeFileSync(file,canonicalProposalBytes(p));
  execFileSync('ssh-keygen',['-Y','sign','-f',key,'-n',namespace,file],{stdio:['ignore','ignore','ignore']});
  return readFileSync(file+'.sig','utf8');
 };
 const root={kind:ROOT_MANDATE_KIND,mandate_id:'mandate:jhn:john-root',version:'v1',principal_ref:'principal:jhn',
 logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00.000Z',valid_until:'2027-11-06T00:00:00.000Z',
 scope:{allowed_actions:['host.process.run','vault.secret.use'],forbidden_actions:[...RESERVED_ACTIONS],native_resource_allowance:JOHN_NATIVE_RESOURCE_POLICY},
 max_delegation_depth:1,budget_limits:{max_steps:100}};
 assert.equal(issueVerifiedJohnRoot({store,proposal:root,approval:{kind:'cogentia.principal-sshsig/v1',principal_ref:root.principal_ref,
 payload_hash:proposalHash(root),key_fingerprint:fingerprint,signature:sign(root,SSHSIG_NAMESPACE)},...keys,now}).ok,true);
 const verifyIssuer=createOfflineJohnIssuerVerifier({...keys,now:()=>now});
 const args={store,verifyIssuer,now,...keys};
 const dates={valid_from:'2026-12-14T00:00:00.000Z',valid_until:'2027-01-13T00:00:00.000Z'};
 const p=prepareGuideServiceMandate({...args,...dates});
 assert.equal(p.ok,true,JSON.stringify(p));
 const amend=patch=>{
  const prior=store.listTopic('mandate:mandate:jhn:john-root').filter(e=>e.payload.kind==='MandateDeclaration').at(-1);
  const old=prior.payload,scope={...old.scope,...patch};
  const proposal={kind:'cop.mandate-amendment.proposal/v1',mandate_ref:old.mandate_id,previous_version:old.version,
   new_version:'v'+(Number(old.version.slice(1))+1),previous_event_id:prior.event_id,
   principal_ref:old.principal_ref,logical_agent_ref:old.logical_agent_ref,scope,
   valid_from:old.valid_from,valid_until:old.valid_until,reason:'fixture signed funding amendment'};
  const approval={kind:'cogentia.john-mandate-amendment-proof/v1',signature_scheme:'sshsig',
   issuer_fingerprint:fingerprint,proposal_hash:proposalHash(proposal),signature:sign(proposal,AMENDMENT_SSH_NAMESPACE)};
  const result=amendVerifiedJohnRoot({store,input:{mandate_ref:old.mandate_id,expected_version:old.version,
   principal_ref:old.principal_ref,scope,reason:proposal.reason,approval},...keys,now:()=>now});
  assert.equal(result.ok,true,JSON.stringify(result));return result;
 };
 return {args,p,sign,store,dates,amend,close:()=>{store.close();rmSync(dir,{recursive:true,force:true})}};
}
test('real independent signature, narrow direct service, no grant, idempotent and revocable',()=>{
 const f=fixture();try{
  const {proposal}=f.p,before=f.store.replay();
  assert.equal(f.p.grants_authority,false);
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature:f.sign(proposal,SSHSIG_NAMESPACE)}).ok,false);
  const signature=f.sign(proposal);
  const changed=structuredClone(proposal);changed.scope.native_allocation.ceiling='501';
  assert.equal(issueGuideServiceMandate({...f.args,proposal:changed,signature}).ok,false);
  assert.equal(issueGuideServiceMandate({...f.args,proposal:changed,signature:f.sign(changed)}).ok,false);
  assert.deepEqual(f.store.replay(),before);
  const issued=issueGuideServiceMandate({...f.args,proposal,signature});
  assert.equal(issued.ok,true,JSON.stringify(issued));assert.equal(issued.budget_funded,false);
  assert.equal(f.store.replay().length,before.length+1);
  assert.equal(verifyGuideServiceMandate(f.args).verified,true);
  assert.equal(resolveMandate(f.store,GUIDE_REF).parent_mandate_ref,null);
  assert.equal(evaluateMandate(f.store,{mandate_ref:GUIDE_REF,expected_actor_ref:GUIDE_ACTOR,capability:'host.process.run',at_time:now}).granted,false);
  assert.equal(evaluateMandate(f.store,{mandate_ref:GUIDE_REF,expected_actor_ref:'agent:jhn',capability:GUIDE_CAPABILITY,at_time:now}).granted,false);
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature}).duplicate,true);
  assert.equal(f.store.replay().length,before.length+1);
  assert.equal(verifyGuideServiceMandate({...f.args,now:new Date(f.dates.valid_until)}).ok,false);
  recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:GUIDE_REF,action:'revoke'});
  assert.equal(verifyGuideServiceMandate(f.args).ok,false);
 }finally{f.close()}
});
test('funding authority version/revocation and unsigned local declarations fail closed',()=>{
 const f=fixture();try{
  const {proposal}=f.p,signature=f.sign(proposal);
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature}).ok,true);
  recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:'mandate:jhn:john-root',action:'revoke'});
  assert.equal(verifyGuideServiceMandate(f.args).ok,false);
 }finally{f.close()}
 const g=fixture();try{
  recordMandateDeclaration(g.store,{mandate_id:GUIDE_REF,principal_ref:'principal:jhn',logical_agent_ref:GUIDE_ACTOR,
    scope:g.p.proposal.scope,...g.dates});
  assert.equal(verifyGuideServiceMandate(g.args).ok,false);
  assert.equal(issueGuideServiceMandate({...g.args,proposal:g.p.proposal,signature:g.sign(g.p.proposal)}).ok,false);
 }finally{g.close()}
});

test('historical signed funding survives unrelated changes and explicit allocation preservation, never enlarges scope',()=>{
 const f=fixture();try{
  const {proposal}=f.p,signature=f.sign(proposal);
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature}).ok,true);
  const original=resolveMandate(f.store,GUIDE_REF);
  f.amend({allowed_actions:['host.process.run','vault.secret.use','fixture.extra']});
  f.amend({native_resource_allowance:JOHN_NATIVE_OBSERVATION_POLICY});
  const result=verifyGuideServiceMandate(f.args);
  assert.equal(result.verified,true,JSON.stringify(result));
  assert.deepEqual(result.funding_continuity,{signed_version:'v1',current_version:'v3',mode:'preserved_explicit_allocation'});
  assert.deepEqual(result.funding,proposal.funding);
  assert.deepEqual(resolveMandate(f.store,GUIDE_REF),original);
  assert.equal(evaluateMandate(f.store,{mandate_ref:GUIDE_REF,expected_actor_ref:GUIDE_ACTOR,capability:'guide.synthesis',at_time:now}).granted,false);
  const before=f.store.replay();
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature}).duplicate,true);
  assert.deepEqual(f.store.replay(),before);
  // A real incompatible intermediate policy cannot be healed by merely
  // restoring the original allowance at a later tip.
  f.amend({native_resource_allowance:{...JOHN_NATIVE_OBSERVATION_POLICY,ceiling:'9000'}});
  assert.equal(verifyGuideServiceMandate(f.args).ok,false);
  f.amend({native_resource_allowance:JOHN_NATIVE_OBSERVATION_POLICY});
  assert.equal(verifyGuideServiceMandate(f.args).error,'guide_funding_continuity_unverified');
 }finally{f.close()}
});
test('a stale prepared proposal cannot be issued as a new grant even if funding is compatible',()=>{
 const f=fixture();try{
  f.amend({native_resource_allowance:JOHN_NATIVE_OBSERVATION_POLICY});
  const before=f.store.replay(),proposal=f.p.proposal;
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature:f.sign(proposal)}).ok,false);
  assert.deepEqual(f.store.replay(),before);
  const fresh=prepareGuideServiceMandate({...f.args,...f.dates});
  assert.equal(fresh.proposal.funding.version,'v2');
  assert.equal(issueGuideServiceMandate({...f.args,proposal:fresh.proposal,signature:f.sign(fresh.proposal)}).ok,true);
  assert.equal(verifyGuideServiceMandate(f.args).verified,true);
 }finally{f.close()}
});

test('synthesis is a separately ratified narrow service, never authority inferred from semantic pilot',()=>{
 const f=fixture();try{
  const {proposal}=f.p;
  assert.equal(issueGuideServiceMandate({...f.args,proposal,signature:f.sign(proposal)}).ok,true);
  const old=resolveMandate(f.store,GUIDE_REF),before=f.store.replay();
  const next=prepareGuideServiceMandate({...f.args,...f.dates,mandate_ref:GUIDE_SYNTHESIS_REF});
  assert.equal(next.ok,true);assert.equal(next.grants_authority,false);assert.deepEqual(f.store.replay(),before);
  assert.equal(next.proposal.scope.service_policy.execution_surface,'magistral-resident');
  assert.equal(next.proposal.scope.native_allocation.maximum_billable_usd,'0');
  assert.equal(verifyGuideServiceMandate({...f.args,mandate_ref:GUIDE_SYNTHESIS_REF}).ok,false);
  assert.equal(issueGuideServiceMandate({...f.args,proposal:next.proposal,signature:f.sign(proposal)}).ok,false);
  const changed=structuredClone(next.proposal);changed.scope.service_policy.allow_paid_fallback=true;
  assert.equal(issueGuideServiceMandate({...f.args,proposal:changed,signature:f.sign(changed)}).ok,false);
  assert.deepEqual(f.store.replay(),before);
  const issued=issueGuideServiceMandate({...f.args,proposal:next.proposal,signature:f.sign(next.proposal)});
  assert.equal(issued.ok,true,JSON.stringify(issued));assert.equal(issued.budget_funded,false);
  assert.equal(verifyGuideServiceMandate({...f.args,mandate_ref:GUIDE_SYNTHESIS_REF}).verified,true);
  assert.deepEqual(resolveMandate(f.store,GUIDE_REF),old);
  for(const [ref,capability,granted] of [[GUIDE_REF,GUIDE_SYNTHESIS_CAPABILITY,false],[GUIDE_SYNTHESIS_REF,GUIDE_SYNTHESIS_CAPABILITY,true],
    [GUIDE_SYNTHESIS_REF,GUIDE_CAPABILITY,false],[GUIDE_SYNTHESIS_REF,'host.process.run',false],[GUIDE_SYNTHESIS_REF,'vault.secret.read',false]])
   assert.equal(evaluateMandate(f.store,{mandate_ref:ref,expected_actor_ref:GUIDE_ACTOR,capability,at_time:now}).granted,granted);
 }finally{f.close()}
});

test('existing Principal consent: one authenticated decision issues synthesis, no new SSH signature',async()=>{
 const {createJhnCanonicalConsentWorkflow}=await import('./jhn-canonical-consent-workflow.js');
 const {createGuideServiceConsent}=await import('./guide-service-consent.mjs');
 const {createJhnConsentHttpHandler}=await import('./jhn-consent-http-handler.js');
 const {fixtureDirectClaims}=await import('../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js');
 const {JHN_VAULT_INSTANCE_ID}=await import('../../../inseme/apps/platform/scripts/lib/vault-catalog.js');
 const f=fixture();try{
  const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const adminClient={from(t){assert.equal(t,'instances');return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
  const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:{id:token==='owner-session'?owner:'other',email_confirmed_at:'2026-11-09T09:00:00Z',is_anonymous:false}}})}};
  const workflow=createJhnCanonicalConsentWorkflow({store:f.store,adminClient,authClient,clock:()=>now,serviceMandate:createGuideServiceConsent(f.args.verifyIssuer)});
  const origin='https://jhn.example.invalid',handler=createJhnConsentHttpHandler({workflow,origin});
  const p=prepareGuideServiceMandate({...f.args,...f.dates,mandate_ref:GUIDE_SYNTHESIS_REF});
  const proposal=p.proposal;
  const r=workflow.requestService({proposal});assert.equal(r.ok,true,JSON.stringify(r));
  assert.equal(workflow.requestService({proposal}).challenge_id,r.challenge_id);
  const post=(token,decision,hash=r.payload_hash)=>handler(new Request(origin+'/api/cop/principal-consent/'+r.challenge_id,{method:'POST',
    headers:{origin,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({decision,payload_hash:hash})}));
  const before=f.store.replay();
  assert.equal((await post('other','approve')).status,403);
  assert.equal((await post('owner-session','approve','sha256:'+'0'.repeat(64))).status,403);
  assert.deepEqual(f.store.replay(),before);
  const res=await post('owner-session','approve'),body=await res.json();
  assert.equal(res.status,200,JSON.stringify(body));assert.equal(body.mandate_issued,true);assert.equal(body.budget_funded,false);
  assert.equal(workflow.inspect({challenge_id:r.challenge_id}).status,'consumed');
  assert.equal(verifyGuideServiceMandate({...f.args,mandate_ref:GUIDE_SYNTHESIS_REF}).verified,true);
  const m=resolveMandate(f.store,GUIDE_SYNTHESIS_REF);
  assert.equal(m.metadata.service_ratification.signature,undefined);
  assert.equal(m.metadata.service_ratification.approval_evidence_ref,body.approval_evidence_ref);
  assert.equal((await post('owner-session','approve')).status,409);
  assert.equal(f.store.listTopic('mandate:'+GUIDE_SYNTHESIS_REF).length,1);
 }finally{f.close()}
});
