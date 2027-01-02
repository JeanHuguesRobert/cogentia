import {createAgentMail} from './agent-mail.js';
import {createWorkerMailAuthorizer} from './agent-mail-cop-authority.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';

import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {resolveMandate,recordMandateControl,recordMandateDeclaration,amendMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {verifyJohnAmendmentProof} from './john-mandate-amendment-proof.js';
import {sshFingerprint,SSHSIG_NAMESPACE} from './john-sshsig-approval.js';
import {CHILD_PROOF,CHILD_SSH_NAMESPACE,prepareJohnChildMandate,issueVerifiedJohnChild,createJohnDelegatedIssuerVerifier,prepareJohnIssuerBinding,createJohnChildIssuer,ISSUER_BINDING_PROOF,ISSUER_BINDING_NAMESPACE,DELEGATED_CHILD_PROOF} from './john-child-mandate.js';
import {createCanonicalJohnChildIssuer,CANONICAL_CHILD_PROOF} from './john-child-mandate.js';
import {createMcpCore} from './cogentia-mcp-core.js';
const ROOT='mandate:jhn:john-root',CHILD='mandate:jhn:reviewer-test',AGENT='agent:jhn:claude',RETURN='cogentia.continuation.result.submit';
const now=new Date('2026-12-09T12:00:00.000Z');
function fixture({depth=1,mail=false,provision=false}={}){
 const store=createSqliteCopEventStore(':memory:');
 const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
 const root={kind:ROOT_MANDATE_KIND,mandate_id:ROOT,version:'v1',principal_ref:'principal:jhn',
  logical_agent_ref:'agent:jhn',valid_from:'2026-11-01T00:00:00.000Z',valid_until:'2027-01-01T00:00:00.000Z',
  scope:{allowed_actions:[RETURN,'host.process.run',...(mail?['agent.mail.receive','agent.mail.send']:[]),...(provision?['agent.mail.provision']:[])],forbidden_actions:[...RESERVED_ACTIONS],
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
 const amend=change=>{
  const root=resolveMandate(store,ROOT);
  const event=store.listTopic('mandate:'+ROOT).filter(e=>e.payload?.kind==='MandateDeclaration').at(-1);
  const scope=change(structuredClone(root.scope));
  const reason='Test scoped amendment';
  const proposal={kind:'cop.mandate-amendment.proposal/v1',mandate_ref:ROOT,
   previous_version:root.version,new_version:'v'+(Number(root.version.slice(1))+1),
   previous_event_id:event.event_id,principal_ref:root.principal_ref,logical_agent_ref:root.logical_agent_ref,
   scope,valid_from:root.valid_from,valid_until:root.valid_until,reason};
  const approval={kind:'cogentia.john-mandate-amendment-proof/v1',signature_scheme:'ed25519',...signed(proposal)};
  return amendMandate(store,{mandate_ref:ROOT,principal_ref:root.principal_ref,
    expected_version:root.version,scope,reason,approval},
   {verifyPrincipalApproval:(p,a)=>verifyJohnAmendmentProof({proposal:p,proof:a,trustedPublicKeyPem:pem,now})});
 };
 return {store,args,plan,proof,issue,verifyChild,verifier,amend,close:()=>store.close()};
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
test('actual SSHSIG signatures support direct ratification and reusable John issuer binding',async()=>{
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
  const verifier=createJohnDelegatedIssuerVerifier({...keys,verifyIssuer,now:()=>now});
  assert.equal(verifier({store,mandate:resolveMandate(store,CHILD),mandate_ref:CHILD}).verified,true);
  const john=generateKeyPairSync('ed25519');
  const binding=prepareJohnIssuerBinding({store,verifyIssuer,now,public_key_pem:john.publicKey.export({type:'spki',format:'pem'}),
    valid_from:root.valid_from,valid_until:root.valid_until});
  assert.equal(binding.ok,true,JSON.stringify(binding));
  const bp={kind:ISSUER_BINDING_PROOF,proposal_hash:binding.proposal_hash,issuer_fingerprint:fingerprint,
    signature_scheme:'sshsig',signature:signAt(binding.binding,ISSUER_BINDING_NAMESPACE,'issuer')};
  const options={store,verifyIssuer,...keys,binding:binding.binding,bindingProof:bp,
    now:()=>now,signChild:async bytes=>sign(null,bytes,john.privateKey)};
  const second=prepareJohnChildMandate({store,verifyIssuer,now,mandate_id:'mandate:jhn:second-agent-test',
    logical_agent_ref:'agent:jhn:second-agent',capabilities:[RETURN],max_steps:1,
    valid_from:root.valid_from,valid_until:root.valid_until,enrollment:{profile_ref:'profile:conversational-agent'}});
  assert.equal(second.ok,true,JSON.stringify(second));
  assert.equal((await createJohnChildIssuer({...options,bindingProof:{...bp,
    signature:signAt(binding.binding,CHILD_SSH_NAMESPACE,'wrong-issuer-namespace')}})(second.proposal)).ok,false);
  assert.equal((await createJohnChildIssuer(options)(second.proposal)).ok,true);
  assert.equal(verifier({store,mandate:resolveMandate(store,second.proposal.mandate_id),
    mandate_ref:second.proposal.mandate_id}).signing_agent_ref,'agent:jhn');
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});

function delegatedFixture(f,{signer=generateKeyPairSync('ed25519'),clock=()=>now,onSign}={}){
 const b=prepareJohnIssuerBinding({...f.args,public_key_pem:signer.publicKey.export({type:'spki',format:'pem'}),
  valid_from:'2026-11-01T00:00:00.000Z',valid_until:'2027-01-01T00:00:00.000Z'});
 assert.equal(b.ok,true,JSON.stringify(b));
 assert.equal(b.grants_authority,false);
 const bindingProof={...f.proof(b.binding),kind:ISSUER_BINDING_PROOF};
 let calls=0;
 const {now:ignored,...args}=f.args;
 const options={...args,binding:b.binding,bindingProof,now:clock,
  signChild:async bytes=>{calls++;await onSign?.();return sign(null,bytes,signer.privateKey)}};
 return {b,bindingProof,options,issue:createJohnChildIssuer(options),calls:()=>calls,signer};
}
test('one independent issuer binding permits multiple attenuated children with no per-child Principal signature',async()=>{
 const f=fixture();try{
  const before=f.store.replay(),d=delegatedFixture(f);
  assert.deepEqual(f.store.replay(),before);
  const a=f.plan({enrollment:{profile_ref:'profile:conversational-agent'}});
  const b=f.plan({mandate_id:'mandate:jhn:mistral-test',logical_agent_ref:'agent:jhn:mistral',
   enrollment:{profile_ref:'profile:conversational-agent'}});
  for(const p of [a,b]){
   assert.equal(p.ok,true);
   const r=await d.issue(p.proposal);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.budget_funded,false);
   const child=resolveMandate(f.store,p.proposal.mandate_id);
   const v=f.verifier({store:f.store,mandate:child,mandate_ref:child.mandate_id});
   assert.equal(v.verified,true);assert.equal(v.signing_agent_ref,'agent:jhn');
   assert.equal(v.scheme,DELEGATED_CHILD_PROOF);assert.equal(v.issuer_binding_hash,d.b.proposal_hash);
   assert.equal(projectLogicalAgent(f.store,{agent_ref:p.proposal.logical_agent_ref}).profile_ref,'profile:conversational-agent');
   assert.equal(projectLogicalAgent(f.store,{agent_ref:p.proposal.logical_agent_ref}).issued_by_ref,'agent:jhn');
   assert.equal(f.store.listTopic('execution-budget:budget:'+child.mandate_id).length,0);
  }
  assert.equal(d.calls(),2);
  assert.equal((await d.issue(a.proposal)).duplicate,true);assert.equal(d.calls(),2);
  assert.equal((await d.issue({...a.proposal,scope:{...a.proposal.scope,budget_ceiling:{max_steps:3}}})).ok,false);
  assert.equal(d.calls(),2);
  const replay=f.store.replay();
  assert.equal((await createJohnChildIssuer({...d.options,bindingProof:{...d.bindingProof,kind:CHILD_PROOF}})(a.proposal)).ok,false);
  assert.deepEqual(f.store.replay(),replay);
 }finally{f.close()}
});
test('issuer binding cannot be transplanted, self-endorsed, expired or used to widen authority',async()=>{
 const f=fixture();try{
  const d=delegatedFixture(f),p=f.plan().proposal,baseline=f.store.replay();
  const other=generateKeyPairSync('ed25519');
  for(const binding of [{...d.b.binding,parent_mandate_version:'v2'},
   {...d.b.binding,parent_declaration_ref:'another-event'},
   {...d.b.binding,public_key_pem:other.publicKey.export({type:'spki',format:'pem'})},
   {...d.b.binding,valid_until:'2026-12-10T00:00:00.000Z'},
   {...d.b.binding,principal_ref:'principal:other'}]){
   assert.equal((await createJohnChildIssuer({...d.options,binding})(p)).ok,false);
  }
  const self={...d.bindingProof,issuer_fingerprint:publicKeyFingerprint(d.b.binding.public_key_pem),
   signature_base64:sign(null,canonicalProposalBytes(d.b.binding),d.signer.privateKey).toString('base64')};
  assert.equal((await createJohnChildIssuer({...d.options,bindingProof:self})(p)).ok,false);
  for(const altered of [{...p,delegation_depth:2},{...p,max_delegation_depth:1},
   {...p,scope:{...p.scope,allowed_actions:[RETURN,'gmail.send']}}])
   assert.equal((await d.issue(altered)).ok,false);
  assert.equal((await createJohnChildIssuer({...d.options,signChild:async bytes=>sign(null,bytes,other.privateKey)})(p)).ok,false);
  assert.equal((await createJohnChildIssuer({...d.options,now:()=>new Date('2027-01-02')})(p)).ok,false);
  assert.equal(d.calls(),0);assert.deepEqual(f.store.replay(),baseline);
 }finally{f.close()}
});
test('parent revocation while independent signer is executing leaves no child or membership',async()=>{
 const f=fixture();try{
  const d=delegatedFixture(f,{onSign:()=>{
   assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok,true);
  }});
  const p=f.plan().proposal,r=await d.issue(p);
  assert.equal(r.ok,false);assert.equal(d.calls(),1);
  assert.equal(resolveMandate(f.store,CHILD),null);
  assert.equal(projectLogicalAgent(f.store,{agent_ref:AGENT}).exists,false);
 }finally{f.close()}
});

test('worker mail uses signed child, own mailbox and delegated budget only',async()=>{
 const opts={logical_agent_ref:'agent:jhn.subagent:worker',capabilities:['agent.mail.receive']};
 const noMail=fixture();
 try{assert.equal(noMail.plan(opts).ok,false);}finally{noMail.close()}
 const f=fixture({mail:true});
 try{
  const {store}=f;
  assert.equal(f.plan({...opts,logical_agent_ref:AGENT}).ok,false);
  assert.equal(f.plan({...opts,capabilities:[RETURN,...opts.capabilities]}).ok,false);
  const planned=f.plan(opts);
  assert.equal(planned.ok,true,planned.error);
  const issued=f.issue(planned.proposal);
  assert.equal(issued.ok,true,issued.error);
  const config={store,mandate_ref:CHILD,verifyChildIssuer:f.verifier,now:()=>now};
  assert.throws(()=>createWorkerMailAuthorizer(config),/delegation_required/);
  const parent_ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ROOT,require_authority_grant:true});
  const delegation=reserveEventSourcedDelegatedBudget({store,parent_ledger,
    child_budget_id:'budget:'+CHILD,child_mandate_ref:CHILD,principal_ref:'principal:jhn',
    allocation:{max_steps:2},idempotency_key:'mail-test'});
  assert.equal(delegation.ok,true,delegation.error);
  const admit=createWorkerMailAuthorizer({...config,delegation});
  const own='john-worker@mail.fractavolta.com',john='john@mail.fractavolta.com';
  const read={capability:'agent.mail.receive',agent:own};
  const wrong=createWorkerMailAuthorizer({...config,delegation:{...delegation,child_ledger:parent_ledger}});
  await assert.rejects(wrong(read),/budget_mismatch/);
  await assert.rejects(admit({...read,agent:john}),/actor_scope_mismatch/);
  await assert.rejects(admit({capability:'agent.mail.send',actor:own,to:john,principal:'principal:jhn'}),/capability_out_of_scope/);
  assert.equal(delegation.child_ledger.snapshot().available.max_steps,2);
  const mail=createAgentMail({authorize:admit,
    credentialBroker:async address=>{assert.equal(address,own);return {password:'fixture'}},
    getSession:async()=>({primaryAccounts:{'urn:ietf:params:jmap:mail':'account'},accounts:{account:{}}}),
    post:async({methodCalls})=>{
      const [method,,id]=methodCalls[0];
      const result={'Mailbox/get':{list:[{id:'inbox',role:'inbox'}]},'Email/query':{ids:['m']},
        'Email/get':{list:[{id:'m',from:[{email:john}],to:[{email:own}],textBody:[{partId:'p'}],
          bodyValues:{p:{value:'mail-probe'}}}]}}[method];
      return {methodResponses:[[method,result,id]]};
    }});
  const received=await mail.receive({agent:own,limit:1});
  assert.equal(received.messages[0].text,'mail-probe');
  assert.equal(delegation.child_ledger.snapshot().settled.max_steps,1);
  assert.equal(recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok,true);
  await assert.rejects(admit(read),/issuer_unverified/);
  assert.equal(delegation.close().ok,true);
  assert.equal(parent_ledger.snapshot().settled.max_steps,1);
 }finally{f.close()}
});

import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {armMailJoin,createMailJoinHandler,createMailJoinScheduler} from './agent-mail-join-scheduler.js';
import {createMailPacketBridge} from './agent-mail-packet.js';
import {linkPacketChild,registerParentJoin} from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';

test('COP scheduler recovers only armed checks, verifies the sealed read and charges one resume',async()=>{
 const f=fixture({mail:true});
 const {store}=f;
 let scheduler;
 try{
  const actor='agent:jhn.subagent:worker',john='agent:jhn';
  const plan=f.plan({logical_agent_ref:actor,capabilities:['agent.mail.receive']});
  assert.ok(f.issue(plan.proposal).ok);
  const run='test-304',parent_ref='packet:mail-parent-'+run,child_ref='packet:mail-child-'+run;
  const receipt='read:'+run,join_id='inbox-'+run;
  const from='john@mail.fractavolta.com',to='john-worker@mail.fractavolta.com';
  const binding={principal:'principal:jhn',project:'project:jhn',twin:'twin:jhn',
    sender_ref:john,recipient_ref:actor,from,to,parent_ref,child_ref,join_id};
  assert.ok(linkPacketChild(store,{parent_ref,child_ref}).ok);
  assert.ok(registerParentJoin(store,{parent_ref,join_id}).ok);
  const bridge=createMailPacketBridge({store,binding,authorize:()=>true,execute:()=>assert.fail()});
  const msg=await bridge.prepareDispatch(receipt);
  const append=(key,payload,parents=[])=>store.append({topic_id:child_ref,actor_id:john,subject_ref:child_ref,
    idempotency_key:key,payload,parent_event_ids:parents,visibility:'restricted',epistemic_status:'observed'}).event;
  const digest=createHash('sha256').update(msg.body).digest('hex');
  const req=append('request:'+run,{action:'agent.mail.receive',expected:digest,correlation_id:msg.correlation_id});
  const parent_ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ROOT,require_authority_grant:true});
  const child_budget_id='budget:'+CHILD+':'+run;
  const delegation=reserveEventSourcedDelegatedBudget({store,parent_ledger,child_budget_id,
    child_mandate_ref:CHILD,principal_ref:'principal:jhn',allocation:{max_steps:1},idempotency_key:msg.correlation_id});
  const admit=createWorkerMailAuthorizer({store,mandate_ref:CHILD,verifyChildIssuer:f.verifier,delegation,now:()=>now});
  const grant=await admit({capability:'agent.mail.receive',agent:to});
  await grant.finalize({outcome:'completed'});
  const saved=await bridge.stageDispatch({id:'m1',text:msg.body,from:[{email:from}],to:[{email:to}]},receipt);
  const job={run,mandate_ref:CHILD,checkpoint:saved.checkpoint};
  const closed=delegation.close();
  assert.ok(closed.ok);
  const read=store.listTopic('execution-budget:'+child_budget_id).find(e=>e.event_type==='ExecutionBudgetSettlement');
  const paid=store.listTopic('execution-budget:budget:'+ROOT).at(-1);
  const runJoin=createMailJoinHandler({store,verifyChildIssuer:f.verifier,now:()=>now});
  assert.throws(()=>armMailJoin(store,{...job,run:'other'}),/bad_checkpoint/);
  assert.equal(armMailJoin(store,job).duplicate,false);
  assert.equal(armMailJoin(store,job).duplicate,true);
  scheduler=createMailJoinScheduler({store,runJoin});
  scheduler.start();await delay(400);scheduler.stop();
  assert.equal(parent_ledger.snapshot().settled.max_steps,1);
  append(receipt,{profile:'cop.continuation-dispatch/v1',phase:'handler_completed',
    parent_packet_status:'completed',digest,budget_hash:closed.evidence.source_hash},
    [req.event_id,read.event_id,paid.event_id,store.eventByIdempotency(job.checkpoint).event_id]);
  await assert.rejects(runJoin({...job,checkpoint:'wrong'}),/invalid_delivery_evidence/);
  scheduler=createMailJoinScheduler({store,runJoin});
  scheduler.start();
  // Allow the scheduler's 250 ms wakeup under parallel release tests and
  // CPU contention. The assertion below still requires the actual receipt.
  const deadline=Date.now()+10000;
  while(Date.now()<deadline&&!store.eventByIdempotency('mail-join:parent_resumed:'+run))await delay(50);
  scheduler.stop();
  assert.equal(store.listTopic('mail:joins:jhn').at(-1).payload.phase,'parent_resumed');
  assert.equal(await runJoin(job),'already_resumed');
  assert.equal(store.listTopic(parent_ref).filter(e=>e.payload.phase==='delivery_verified').length,1);
  assert.equal(parent_ledger.snapshot().settled.max_steps,2);
  assert.ok(recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok);
  await assert.rejects(runJoin(job),/issuer_denied/);
 }finally{scheduler?.stop();f.close()}
});

import {createMailDispatchProducer} from './agent-mail-collection-runtime.js';
test('packet dispatch registers collection once and never resends an ambiguous submission',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 const f=fixture({mail:true});
 try{
  const worker='agent:jhn.subagent:worker';
  const p=f.plan({logical_agent_ref:worker,capabilities:['agent.mail.receive']});
  assert.ok(p.ok);assert.ok(f.issue(p.proposal).ok);
  const dispatch=createMailDispatchProducer({store:f.store,verifyChildIssuer:f.verifier});
  let sends=0;
  const mail={send:async msg=>{sends++;assert.equal(JSON.parse(msg.body).profile,'cop.mail-dispatch/v1');
   return {ok:true,status:'submitted_not_delivery_verified',submission_id:'fixture'}}};
  assert.equal((await dispatch({run:'producer-test',mandate_ref:CHILD,mail})).status,'submitted_not_delivery_verified');
  assert.ok(f.store.eventByIdempotency('mail-collect:queued:producer-test'));
  assert.equal((await dispatch({run:'producer-test',mandate_ref:CHILD,mail})).status,'already_submitted');
  assert.equal(sends,1);
  const uncertain={send:async()=>{sends++;throw Error('transport_lost')}};
  await assert.rejects(dispatch({run:'producer-uncertain',mandate_ref:CHILD,mail:uncertain}),/transport_lost/);
  assert.equal((await dispatch({run:'producer-uncertain',mandate_ref:CHILD,mail:uncertain})).status,'submission_needs_reconciliation');
  assert.equal(sends,2);
  assert.ok(f.store.eventByIdempotency('mail-collect:queued:producer-uncertain'));
  assert.ok(!f.store.eventByIdempotency('mail-dispatch:submitted:producer-uncertain'));
  await assert.rejects(dispatch({run:'wrong-worker',mandate_ref:'mandate:jhn:missing',mail}),/issuer_denied/);
  assert.equal(sends,2);
 }finally{f.close()}
});

import {createAgentMailProvisioner} from './agent-mail-provision.mjs';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {declareLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
test('mail provisioning requires signed authority and reconciles the owner action once',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
  {headers:{authorization:'Bearer fixture','x-cogentia-actor':'agent:jhn',
   'x-cogentia-mandate':'mandate:chatgpt-corpus-coding'}});
 const member='agent:jhn.subagent:example';
 const declare=store=>assert.ok(declareLogicalAgent(store,{agent_ref:member,twin_root_ref:'twin:jhn',
  profile_ref:'profile:example',member_of:[],reports_to:'agent:jhn',issued_by_ref:'agent:jhn',declaration_id:'example'}).ok);
 const denied=fixture({mail:true});
 try{
  declare(denied.store);let calls=0;
  const p=createAgentMailProvisioner({store:denied.store,verifyIssuer:denied.args.verifyIssuer,verifyMailbox:async()=>{calls++;return true}});
  await assert.rejects(p({auth,agent_ref:member}));assert.equal(calls,0);
 }finally{denied.close()}
 const f=fixture({mail:true,provision:true});
 try{
  declare(f.store);let present=false,calls=0;
  const p=createAgentMailProvisioner({store:f.store,verifyIssuer:f.args.verifyIssuer,verifyMailbox:async address=>{
   assert.equal(address,'john-example@mail.fractavolta.com');calls++;return present}});
  await assert.rejects(p({auth,agent_ref:'agent:jhn.subagent:missing'}),/unbound/);
  const pending=await p({auth,agent_ref:member});
  assert.equal(pending.status,'owner_action_required');
  assert.match(pending.owner_command,/--account john-example --apply/);
  assert.equal(p.enrolled(pending.address),false);
  assert.equal((await p({auth,agent_ref:member})).status,'owner_action_required');
  present=true;
  assert.equal((await p({auth,agent_ref:member})).status,'provisioned');
  assert.equal(p.enrolled(pending.address),true);
  assert.equal((await p({auth,agent_ref:member})).status,'already_provisioned');assert.equal(calls,3);
 }finally{f.close()}
});

test('provisioning supports named JHN members and prevents mailbox alias collisions',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
  {headers:{authorization:'Bearer fixture','x-cogentia-actor':'agent:jhn',
   'x-cogentia-mandate':'mandate:chatgpt-corpus-coding'}});
 const f=fixture({mail:true,provision:true});
 try {
  for(const agent_ref of ['agent:jhn:chatgpt','agent:jhn.subagent:chatgpt']){
   assert.ok(declareLogicalAgent(f.store,{agent_ref,twin_root_ref:'twin:jhn',
    profile_ref:'profile:conversational.chatgpt',member_of:['twin:jhn'],
    reports_to:'agent:jhn',issued_by_ref:'agent:jhn',declaration_id:'test-'+agent_ref.replaceAll(':','-')}).ok);
  }
  const p=createAgentMailProvisioner({store:f.store,verifyIssuer:f.args.verifyIssuer,
   verifyMailbox:async address=>address==='john-chatgpt@mail.fractavolta.com'});
  const result=await p({auth,agent_ref:'agent:jhn:chatgpt'});
  assert.equal(result.status,'provisioned');assert.equal(p.enrolled(result.address),true);
  await assert.rejects(p({auth,agent_ref:'agent:jhn.subagent:chatgpt'}),/address_already_bound/);
 }finally{f.close()}
});


test('existing signed child retains historical provision-only continuity and rejects a ceiling decrease',(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 const f=fixture({mail:true});try{
  const proposal=f.plan().proposal;
  assert.equal(f.issue(proposal).ok,true);
  assert.equal(f.amend(s=>({...s,allowed_actions:[...s.allowed_actions,'agent.mail.provision']})).ok,true);
  const proof=f.verifyChild();
  assert.equal(proof.verified,true,JSON.stringify(proof));
  assert.equal(proof.parent_mandate_version,'v2');
  assert.equal(proof.signed_parent_mandate_version,'v1');
  assert.equal(f.issue(proposal).ok,false);
  assert.equal(f.amend(s=>({...s,allowed_actions:s.allowed_actions.filter(a=>a!=='agent.mail.provision')})).ok,true);
  assert.equal(f.verifyChild().verified,true);
  assert.equal(f.amend(s=>({...s,budget_ceiling:{max_steps:7}})).ok,true);
  assert.equal(f.verifyChild().verified,false);
 }finally{f.close()}
});
test('existing result and host children survive independent additions and Step increases without widening',(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 for(const host of [false,true]){
  const f=fixture({mail:true});try{
   const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
   const plan=host?f.plan({capabilities:[route.capability],routes:[route]}):f.plan();
   assert.equal(plan.ok,true,JSON.stringify(plan));
   assert.equal(f.issue(plan.proposal).ok,true);
   const child=resolveMandate(f.store,CHILD);
   assert.equal(f.amend(s=>({...s,allowed_actions:[...s.allowed_actions,'browser.navigation.instances']})).ok,true);
   assert.equal(f.verifyChild().verified,true);
   assert.equal(f.amend(s=>({...s,budget_ceiling:{max_steps:16}})).ok,true);
   const proof=f.verifyChild();
   assert.equal(proof.verified,true,JSON.stringify(proof));
   assert.equal(proof.parent_mandate_version,'v3');
   assert.equal(proof.signed_parent_mandate_version,'v1');
   assert.deepEqual(resolveMandate(f.store,CHILD),child);
   assert.equal(child.scope.allowed_actions.includes('browser.navigation.instances'),false);
   assert.equal(child.scope.budget_ceiling.max_steps,2);
   assert.equal(f.store.listTopic('execution-budget:budget:'+CHILD).length,0);
   // No stale proposal is usable to issue a fresh child.
   assert.equal(f.issue(plan.proposal).ok,false);
   assert.equal(f.amend(s=>({...s,allowed_actions:s.allowed_actions.filter(a=>a!=='browser.navigation.instances'),forbidden_actions:[...s.forbidden_actions,'browser.navigation.instances']})).ok,true);
   assert.equal(f.verifyChild().verified,false);
  }finally{f.close()}
 }
});
test('revoked parent never carries forward an existing child',(t)=>{
 t.mock.timers.enable({apis:['Date'],now});
 const f=fixture({mail:true});try{
  assert.equal(f.issue(f.plan().proposal).ok,true);
  assert.equal(f.amend(s=>({...s,allowed_actions:[...s.allowed_actions,'agent.mail.provision']})).ok,true);
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok,true);
  assert.equal(f.verifyChild().verified,false);
 }finally{f.close()}
});


// FBF 2026-12-21: the default route must work without creating any John
// signing key, new Principal approval, or per-child signature.
const delegationEnv={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'};
const delegationHeaders={'authorization':'Bearer fixture','x-cogentia-actor':'agent:jhn',
 'x-cogentia-mandate':'mandate:chatgpt-corpus-coding'};
const johnAuth=()=>resolveCallerAuth(delegationEnv,{headers:delegationHeaders});
test('canonical John delegates twice with existing authenticated actor and root authority, no new key or approval',()=>{
 const f=fixture();try{
  const issue=createCanonicalJohnChildIssuer({store:f.store,verifyIssuer:f.args.verifyIssuer,now:()=>now});
  const baseline=f.store.replay(),p=f.plan().proposal;
  for(const auth of [null,{...johnAuth()},resolveCallerAuth(delegationEnv,{headers:{...delegationHeaders,authorization:'Bearer wrong'}}),
    resolveCallerAuth(delegationEnv,{headers:{...delegationHeaders,'x-cogentia-actor':'agent:jhn.subagent:worker'}}),
    resolveCallerAuth(delegationEnv,{headers:{...delegationHeaders,'x-cogentia-logical-agent':'agent:jhn:claude'}}),
    resolveCallerAuth(delegationEnv,{headers:{...delegationHeaders,'x-cogentia-mandate':'wrong'}})])
   assert.equal(issue({auth,proposal:p}).ok,false);
  for(const proposal of [{...p,delegation_depth:2},{...p,parent_mandate_version:'v2'},
    {...p,scope:{...p.scope,allowed_actions:[RETURN,'gmail.send']}},
    {...p,scope:{...p.scope,budget_ceiling:{max_steps:9}}}])
   assert.equal(issue({auth:johnAuth(),proposal}).ok,false);
  assert.deepEqual(f.store.replay(),baseline);
  for(const proposal of [p,f.plan({mandate_id:'mandate:jhn:second-reviewer',logical_agent_ref:'agent:jhn:second-reviewer'}).proposal]){
   const r=issue({auth:johnAuth(),proposal});assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.budget_funded,false);
   const m=resolveMandate(f.store,proposal.mandate_id),proof=m.metadata.delegation.proof;
   assert.equal(proof.kind,CANONICAL_CHILD_PROOF);assert.equal(proof.evidence_ref,r.evidence_ref);
   const checked=f.verifier({store:f.store,mandate:m,mandate_ref:m.mandate_id});
   assert.equal(checked.verified,true);assert.equal(checked.issuing_agent_ref,'agent:jhn');
   assert.equal(checked.signing_agent_ref,undefined);assert.equal(checked.attestation_principal_ref,undefined);
   assert.equal(f.store.listTopic('execution-budget:budget:'+m.mandate_id).length,0);
   const after=f.store.replay();assert.equal(issue({auth:johnAuth(),proposal}).duplicate,true);assert.deepEqual(f.store.replay(),after);
   // A copied journal reference is not an importable portable proof.
   assert.equal(f.issue(proposal,proof).ok,false);
   assert.equal(issue({auth:johnAuth(),proposal:{...proposal,scope:{...proposal.scope,budget_ceiling:{max_steps:1}}}}).ok,false);
  }
  assert.equal(f.store.replay().filter(e=>e.event_type==='JohnDelegatedMandateIntent').length,2);
  assert.equal(f.store.replay().filter(e=>e.event_type==='PrincipalAuthenticatedMandateIntent').length,0);
  assert.equal(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke'}).ok,true);
  assert.equal(f.verifyChild().verified,false);assert.equal(issue({auth:johnAuth(),proposal:p}).ok,false);
 }finally{f.close()}
});
test('native delegation still refuses missing signed depth and invented issuer evidence',()=>{
 const f=fixture({depth:0});try{
  const issue=createCanonicalJohnChildIssuer({store:f.store,verifyIssuer:f.args.verifyIssuer,now:()=>now});
  const before=f.store.replay();assert.equal(issue({auth:johnAuth(),proposal:{}}).ok,false);assert.deepEqual(f.store.replay(),before);
 }finally{f.close()}
 const g=fixture();try{
  const p=g.plan().proposal,proof={kind:CANONICAL_CHILD_PROOF,proposal_hash:proposalHash(p),evidence_ref:'invented'};
  const before=g.store.replay();assert.equal(g.issue(p,proof).ok,false);assert.deepEqual(g.store.replay(),before);
  // The verifier must not treat a bare declaration as an attributed receipt.
  const signed=g.issue(p);assert.equal(signed.ok,true);
  const m=resolveMandate(g.store,p.mandate_id);
  assert.equal(g.verifier({store:g.store,mandate:{...m,metadata:{...m.metadata,delegation:{proposal:p,proof}}},mandate_ref:p.mandate_id}).verified,false);
 }finally{g.close()}
});
test('MCP default delegation route requires actual host composition and authenticated John, not a proof or signing key',async()=>{
 const f=fixture();try{
  const issue=createCanonicalJohnChildIssuer({store:f.store,verifyIssuer:f.args.verifyIssuer,now:()=>now});
  const core=createMcpCore(delegationEnv,{issueJohnChildMandate:issue});
  const name='cogentia_mandate_delegate',proposal=f.plan().proposal;
  const rpc=(method,params,headers={})=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params},{headers});
  const anon=await rpc('tools/list',{});assert.equal(anon.result.tools.some(t=>t.name===name),false);
  const list=await rpc('tools/list',{},delegationHeaders);assert.equal(list.result.tools.find(t=>t.name===name)?.annotations.readOnlyHint,false);
  assert.equal((await rpc('tools/call',{name,arguments:{proposal}})).result.isError,true);
  const absent=createMcpCore(delegationEnv);const unconfigured=await absent.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/list',params:{}},{headers:delegationHeaders});
  assert.equal(unconfigured.result.tools.some(t=>t.name===name),false);
  const before=f.store.replay();
  assert.equal((await rpc('tools/call',{name,arguments:{proposal,proof:{kind:CANONICAL_CHILD_PROOF}}},delegationHeaders)).result.isError,true);
  assert.deepEqual(f.store.replay(),before);
  const r=await rpc('tools/call',{name,arguments:{proposal}},delegationHeaders);
  const data=r.result.structuredContent.data??r.result.structuredContent;
  assert.equal(data.ok,true,JSON.stringify(r).slice(0,2000));assert.equal(f.verifyChild().verified,true);
 }finally{f.close()}
});
