import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {resolveMandate,recordMandateControl,recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {sshFingerprint,SSHSIG_NAMESPACE} from './john-sshsig-approval.js';
import {CHILD_PROOF,CHILD_SSH_NAMESPACE,prepareJohnChildMandate,issueVerifiedJohnChild,createJohnDelegatedIssuerVerifier} from './john-child-mandate.js';
const ROOT='mandate:jhn:john-root',CHILD='mandate:jhn:reviewer-test',AGENT='agent:jhn:claude',RETURN='cogentia.continuation.result.submit';
const now=new Date('2026-12-09T12:00:00.000Z');
function fixture({depth=1}={}){
 const store=createSqliteCopEventStore(':memory:');
 const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
 const root={kind:ROOT_MANDATE_KIND,mandate_id:ROOT,version:'v1',principal_ref:'principal:jhn',
  logical_agent_ref:'agent:jhn',valid_from:'2026-11-01T00:00:00.000Z',valid_until:'2027-01-01T00:00:00.000Z',
  scope:{allowed_actions:[RETURN,'host.process.run'],forbidden_actions:[...RESERVED_ACTIONS],
   standing_operations:[{capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal',profile:'host.process-general/v1'}]},
  max_delegation_depth:depth,budget_limits:{max_steps:8}};
 const signed=p=>({proposal_hash:proposalHash(p),issuer_fingerprint:publicKeyFingerprint(pem),
  signature_base64:sign(null,canonicalProposalBytes(p),key.privateKey).toString('base64')});
 const approval={kind:'cogentia.principal-signature/v1',principal_ref:root.principal_ref,payload_hash:proposalHash(root),
  key_fingerprint:publicKeyFingerprint(pem),signature_base64:signed(root).signature_base64};
 assert.equal(issueVerifiedJohnRoot({store,proposal:root,approval,trustedPublicKeyPem:pem,now}).ok,true);
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now:()=>now});
 const args={store,verifyIssuer,now,trustedPublicKeyPem:pem};
 const request={mandate_id:CHILD,logical_agent_ref:AGENT,capabilities:[RETURN],max_steps:2,
  valid_from:'2026-12-09T00:00:00.000Z',valid_until:'2026-12-31T00:00:00.000Z',enrollment:{profile_ref:'profile:reviewer'}};
 const plan=over=>prepareJohnChildMandate({...args,...request,...over});
 const proof=p=>({kind:CHILD_PROOF,signature_scheme:'ed25519',...signed(p)});
 const issue=(proposal,approval=proof(proposal))=>issueVerifiedJohnChild({...args,proposal,proof:approval});
 const verifier=createJohnDelegatedIssuerVerifier({verifyIssuer,trustedPublicKeyPem:pem,now:()=>now});
 const verifyChild=()=>verifier({store,mandate:resolveMandate(store,CHILD),mandate_ref:CHILD,parent_mandate:resolveMandate(store,ROOT)});
 return {store,args,plan,proof,issue,verifyChild,verifier,close:()=>store.close()};
}
test('exact signed child and member bootstrap use existing journals, without minting budget',()=>{
 const f=fixture();try{
  const before=f.store.replay();const p=f.plan();
  assert.equal(p.ok,true,JSON.stringify(p));assert.equal(p.grants_authority,false);assert.deepEqual(f.store.replay(),before);
  assert.equal(f.issue(p.proposal,{...f.proof(p.proposal),signature_base64:'AAAA'}).ok,false);
  assert.deepEqual(f.store.replay(),before);
  const a=f.issue(p.proposal);assert.equal(a.ok,true,JSON.stringify(a));assert.equal(a.budget_funded,false);
  assert.equal(projectLogicalAgent(f.store,{agent_ref:AGENT}).status,'available');
  assert.equal(f.store.listTopic('execution-budget:budget:'+CHILD).length,0);
  assert.equal(f.verifyChild().verified,true);
  assert.equal(f.verifyChild().attestation_principal_ref,'principal:jhn');
  assert.equal(f.verifyChild().delegation_depth,1);
  assert.equal(f.verifier({store:f.store,mandate:resolveMandate(f.store,ROOT),mandate_ref:ROOT}).delegation_depth,0);
  const after=f.store.replay();
  assert.equal(f.issue(p.proposal).duplicate,true);assert.deepEqual(f.store.replay(),after);
  const changed=f.plan({max_steps:3});assert.equal(changed.ok,true);assert.equal(f.issue(changed.proposal).ok,false);
  assert.deepEqual(f.store.replay(),after);
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok,true);
  assert.equal(f.verifyChild().verified,false);
 }finally{f.close()}
});
test('depth, capability, budget, route, time and parent identity cannot widen even with signature',()=>{
 const f=fixture();try{
  for(const x of [{capabilities:['gmail.send']},{max_steps:9},{capabilities:['host.process.run']},
   {valid_until:'2027-02-01T00:00:00.000Z'},{enrollment:null},
   {routes:[{capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'super'}]}])
   assert.equal(f.plan(x).ok,false,JSON.stringify(x));
  const p=f.plan().proposal,baseline=f.store.replay();
  for(const q of [{...p,delegation_depth:2},{...p,max_delegation_depth:1},
    {...p,parent_mandate_version:'v2'},{...p,principal_ref:'principal:other'},
    {...p,scope:{...p.scope,allowed_actions:[RETURN,'gmail.send']}},
    {...p,scope:{...p.scope,forbidden_actions:[]}}]){
   assert.equal(f.issue(q).ok,false);
   assert.deepEqual(f.store.replay(),baseline);
  }
  const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
  const host=f.plan({capabilities:[route.capability],routes:[route]});
  assert.equal(host.ok,true,JSON.stringify(host));assert.equal(host.proposal.scope.standing_operations.length,1);
 }finally{f.close()}
 const z=fixture({depth:0});try{assert.equal(z.plan().error,'parent_delegation_unverified')}finally{z.close()}
});
test('enrollment and child declaration are atomic; unsigned local declaration is not authority',()=>{
 const f=fixture();try{
  const p=f.plan().proposal,baseline=f.store.replay(),tx=f.store.transaction.bind(f.store);
  f.store.transaction=fn=>tx(t=>fn({...t,append:e=>e.payload?.kind==='MandateDeclaration'?{ok:false,error:'fixture_failure'}:t.append(e)}));
  assert.equal(f.issue(p).ok,false);assert.deepEqual(f.store.replay(),baseline);
  f.store.transaction=tx;
  assert.equal(f.issue(p).ok,true);
  const m=resolveMandate(f.store,CHILD);
  recordMandateDeclaration(f.store,{...m,version:'v2',scope:{...m.scope,allowed_actions:[RETURN,'host.process.run']}});
  assert.equal(f.verifyChild().verified,false);
 }finally{f.close()}
});
test('actual SSHSIG signature uses the existing Principal key and distinct exact child namespace',()=>{
 const dir=mkdtempSync(join(tmpdir(),'child-sshsig-'));const store=createSqliteCopEventStore(':memory:');
 try{
  const key=join(dir,'key');execFileSync('ssh-keygen',['-q','-t','rsa','-b','2048','-N','','-f',key]);
  const pub=readFileSync(key+'.pub','utf8'),fingerprint=sshFingerprint(pub);
  const signAt=(p,namespace,name)=>{
   const file=join(dir,name);writeFileSync(file,canonicalProposalBytes(p));
   execFileSync('ssh-keygen',['-Y','sign','-f',key,'-n',namespace,file],{stdio:['ignore','ignore','ignore']});
   return readFileSync(file+'.sig','utf8');
  };
  const root={kind:ROOT_MANDATE_KIND,mandate_id:ROOT,version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   valid_from:'2026-11-01T00:00:00.000Z',valid_until:'2027-01-01T00:00:00.000Z',
   scope:{allowed_actions:[RETURN],forbidden_actions:[...RESERVED_ACTIONS]},max_delegation_depth:1,budget_limits:{max_steps:8}};
  const keys={trustedSshPublicKey:pub,expectedSshFingerprint:fingerprint};
  assert.equal(issueVerifiedJohnRoot({store,proposal:root,approval:{kind:'cogentia.principal-sshsig/v1',principal_ref:root.principal_ref,
    payload_hash:proposalHash(root),key_fingerprint:fingerprint,signature:signAt(root,SSHSIG_NAMESPACE,'root')},...keys,now}).ok,true);
  const verifyIssuer=createOfflineJohnIssuerVerifier({...keys,now:()=>now});
  const p=prepareJohnChildMandate({store,verifyIssuer,now,mandate_id:CHILD,logical_agent_ref:AGENT,capabilities:[RETURN],max_steps:1,
   valid_from:'2026-12-09T00:00:00.000Z',valid_until:'2026-12-10T00:00:00.000Z',enrollment:{profile_ref:'profile:reviewer'}});
  assert.equal(p.ok,true,JSON.stringify(p));
  const proof={kind:CHILD_PROOF,proposal_hash:p.proposal_hash,issuer_fingerprint:fingerprint,signature_scheme:'sshsig',
   signature:signAt(p.proposal,CHILD_SSH_NAMESPACE,'child')};
  assert.equal(issueVerifiedJohnChild({store,verifyIssuer,now,...keys,proposal:p.proposal,proof:{...proof,
    signature:signAt(p.proposal,SSHSIG_NAMESPACE,'wrong')}}).ok,false);
  assert.equal(issueVerifiedJohnChild({store,verifyIssuer,now,...keys,proposal:p.proposal,proof}).ok,true);
  assert.equal(createJohnDelegatedIssuerVerifier({...keys,verifyIssuer,now:()=>now})({store,mandate:resolveMandate(store,CHILD),mandate_ref:CHILD}).verified,true);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
