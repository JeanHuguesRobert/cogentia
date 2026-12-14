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
import {JOHN_NATIVE_RESOURCE_POLICY} from './john-native-resource-scope.mjs';
import {prepareGuideServiceMandate,issueGuideServiceMandate,verifyGuideServiceMandate,GUIDE_NAMESPACE,GUIDE_REF,GUIDE_ACTOR,GUIDE_CAPABILITY} from './guide-service-mandate.mjs';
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
 return {args,p,sign,store,dates,close:()=>{store.close();rmSync(dir,{recursive:true,force:true})}};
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
