import {mock} from 'node:test';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {recordMandateControl,resolveMandate,amendMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {declareLogicalAgent,transitionLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createCanonicalJohnChildIssuer,prepareJohnChildMandate,prepareJohnIssuerBinding,createJohnChildIssuer,createJohnDelegatedIssuerVerifier,ISSUER_BINDING_PROOF} from './john-child-mandate.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {verifyJohnAmendmentProof} from './john-mandate-amendment-proof.js';
import {createWorkCommissioner,createCommissionedWorkDispatcher} from './john-commission-existing-work.js';
import {createJohnSubworkCommissioner,verifiedJohnDelegationDepth} from './john-subwork-commissioning.js';

const ROOT='mandate:jhn:john-root',ROOT_BUDGET='budget:'+ROOT,AGENT='agent:minesteggio:mercure',CHILD='mandate:jhn:mercure-fixture';
const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const nav={capability:'browser.navigation.instances',target:'node:fracta2',provider:'navigation-gateway',execution_mode:'normal'};
const now=new Date('2026-11-28T13:00:00.000Z');
// Keep the isolated signed fixtures and implicit COP wall clock in the same epoch.
mock.timers.enable({apis:['Date'],now:now});

const scope={allowed_actions:[route.capability,nav.capability],forbidden_actions:[...RESERVED_ACTIONS],
 standing_operations:[{...route,profile:'host.process-general/v1'}]};
async function fixture({depth=1,child=true,canonicalChild=false}={}){
 const rootStore=createSqliteCopEventStore(':memory:'),packetStore=createSqliteCopEventStore(':memory:');
 const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
 const proposal={kind:ROOT_MANDATE_KIND,mandate_id:ROOT,version:'v1',principal_ref:'principal:jhn',
 logical_agent_ref:'agent:jhn',valid_from:'2026-11-01T00:00:00.000Z',valid_until:'2027-01-01T00:00:00.000Z',
 scope,max_delegation_depth:depth,budget_limits:{max_steps:8}};
 const approval={kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',
 payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pem),
 signature_base64:sign(null,canonicalProposalBytes(proposal),key.privateKey).toString('base64')};
 assert.equal(issueVerifiedJohnRoot({store:rootStore,proposal,approval,trustedPublicKeyPem:pem,now}).ok,true);
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now:()=>now});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
 {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
 assert.equal(declareLogicalAgent(rootStore,{agent_ref:AGENT,twin_root_ref:'twin:jhn',profile_ref:'profile:fixture',
 member_of:[],reports_to:'agent:jhn',spawned_by:'agent:jhn',issued_by_ref:'agent:jhn',declaration_id:'member'}).ok,true);
 assert.equal(transitionLogicalAgent(rootStore,{agent_ref:AGENT,to_status:'available',expected_revision:1,
 operation_id:'activate',issued_by_ref:'agent:jhn'}).ok,true);
 // The actual portable child issuer, with independent test Principal key.
 // No production signing or owner grant occurs in this test.
 if(child&&depth>0){
   const planned=prepareJohnChildMandate({store:rootStore,verifyIssuer,now,
     mandate_id:CHILD,logical_agent_ref:AGENT,capabilities:[route.capability],routes:[route],
     max_steps:3,valid_from:proposal.valid_from,valid_until:proposal.valid_until});
   assert.equal(planned.ok,true,JSON.stringify(planned));
   if(canonicalChild){
     const issue=createCanonicalJohnChildIssuer({store:rootStore,verifyIssuer,now:()=>now});
     const issued=issue({auth,proposal:planned.proposal});
     assert.equal(issued.ok,true,JSON.stringify(issued));
   }else{
   const john=generateKeyPairSync('ed25519');
   const binding=prepareJohnIssuerBinding({store:rootStore,verifyIssuer,now,
     public_key_pem:john.publicKey.export({type:'spki',format:'pem'}),
     valid_from:proposal.valid_from,valid_until:proposal.valid_until});
   assert.equal(binding.ok,true,JSON.stringify(binding));
   const proof={kind:ISSUER_BINDING_PROOF,proposal_hash:binding.proposal_hash,
     issuer_fingerprint:publicKeyFingerprint(pem),signature_scheme:'ed25519',
     signature_base64:sign(null,canonicalProposalBytes(binding.binding),key.privateKey).toString('base64')};
   const issue=createJohnChildIssuer({store:rootStore,verifyIssuer,trustedPublicKeyPem:pem,now:()=>now,
     binding:binding.binding,bindingProof:proof,signChild:async bytes=>sign(null,bytes,john.privateKey)});
   const issued=await issue(planned.proposal);
   assert.equal(issued.ok,true,JSON.stringify(issued));
   }
 }
 const verifyChildIssuer=createJohnDelegatedIssuerVerifier({verifyIssuer,trustedPublicKeyPem:pem,now:()=>now});
 const request={work_ref:'https://github.com/example/repo/issues/285',source_issue_id:'fixture',
 purpose:'Parent',completion:'Done',routes:[route,nav],turn_policy:{kind:'agent_selected_normal/v1',valid_until:'2026-11-28T14:00:00.000Z'}};
 const plan={request,intent:{submission_key:'parent',request_hash:hashPayload(request),principal_ref:'principal:jhn',
 responsible_agent_ref:'agent:jhn',capabilities:[route.capability,nav.capability],mandate_ref:ROOT,mandate_version:'v1',
 parent_budget_ref:ROOT_BUDGET,allocation:{max_steps:5}}};
 const common={rootStore,packetStore,primaryStoreId:'sqlite:subwork-fixture',verifyIssuer,now:()=>now};
 const commissioner=createWorkCommissioner({...common,ownerInstanceRef:'instance:fixture',plan,
 sourceRef:request.work_ref,authenticatePrincipal:async()=>({ok:true,authenticated:true,principal_ref:'principal:jhn'}),
 handler:async()=>{throw Error('not_executor')}});
 const parent=await commissioner.commissionFromPrincipal({session:{},presented_plan_hash:hashPayload(plan)});
 assert.equal(parent.ok,true,JSON.stringify(parent));
 const dispatcher=createCommissionedWorkDispatcher(common);
 const options={...common,resolveParentContext:dispatcher.resolvePacketContext,verifyChildIssuer,
 handler:async()=>{throw Error('not_executor')}};
 const sub=createJohnSubworkCommissioner(options);
 const order={parent_packet_ref:parent.packet_ref,order_id:'first',responsible_agent_ref:AGENT,mandate_ref:CHILD,
 mandate_version:'v1',purpose:'Inspect host',completion:'Return report',routes:[route],
 valid_until:'2026-11-28T13:30:00.000Z',allocation:{max_steps:3}};
 const local=id=>createEventSourcedExecutionBudgetLedger({store:packetStore,budget_id:id,require_authority_grant:true});
 const root=()=>createEventSourcedExecutionBudgetLedger({store:rootStore,budget_id:ROOT_BUDGET,require_authority_grant:true});
 const amend=change=>{
   const m=resolveMandate(rootStore,ROOT);
   const event=rootStore.listTopic('mandate:'+ROOT).filter(e=>e.payload?.kind==='MandateDeclaration').at(-1);
   const scope=change(structuredClone(m.scope)),reason='Fixture compatible amendment';
   const proposal={kind:'cop.mandate-amendment.proposal/v1',mandate_ref:ROOT,
     previous_version:m.version,new_version:'v'+(Number(m.version.slice(1))+1),previous_event_id:event.event_id,
     principal_ref:m.principal_ref,logical_agent_ref:m.logical_agent_ref,
     scope,valid_from:m.valid_from,valid_until:m.valid_until,reason};
   const approval={kind:'cogentia.john-mandate-amendment-proof/v1',signature_scheme:'ed25519',
     proposal_hash:proposalHash(proposal),issuer_fingerprint:publicKeyFingerprint(pem),
     signature_base64:sign(null,canonicalProposalBytes(proposal),key.privateKey).toString('base64')};
   return amendMandate(rootStore,{mandate_ref:ROOT,principal_ref:m.principal_ref,
     expected_version:m.version,scope,reason,approval},
     {verifyPrincipalApproval:(p,a)=>verifyJohnAmendmentProof({proposal:p,proof:a,trustedPublicKeyPem:pem,now})});
 };
 return {rootStore,packetStore,options,sub,auth,parent,order,local,root,verifyIssuer,amend,
 close(){packetStore.close();rootStore.close()}};
}

test('John commissions a separately mandated member from a funded parent, not from the root budget',async()=>{
 const f=await fixture();try{
   assert.deepEqual(verifiedJohnDelegationDepth({store:f.rootStore,verifyIssuer:f.verifyIssuer}),
      {ok:true,max_delegation_depth:1,mandate_version:'v1'});
   const rootBefore=f.rootStore.replay();
   const r=await f.sub.commission({auth:f.auth,request:f.order});
   assert.equal(r.ok,true,JSON.stringify(r));
   assert.equal(r.grants_authority,false);assert.equal(r.funded,true);
   assert.equal(r.parent_budget_ref,f.parent.budget_id);
   assert.deepEqual(f.rootStore.replay(),rootBefore);
   const a=projectPacketWorkAssignment(f.packetStore,{packet_ref:'packet:'+r.packet_ref});
   assert.equal(a.responsible_agent_ref,AGENT);assert.equal(a.commissioned_by_agent_ref,'agent:jhn');
   assert.equal(a.commissioned_by_principal_ref,null);
   const c=f.packetStore.listTopic('packet:'+r.packet_ref)[0].payload.access_context;
   assert.equal(c.parent_work_ref,'packet:'+f.parent.packet_ref);assert.equal(c.delivery.recipient_ref,'agent:jhn');
   assert.equal(f.local(f.parent.budget_id).snapshot().reserved.max_steps,3);
   assert.equal(f.local(r.budget_id).snapshot().available.max_steps,3);
   const localBefore=f.packetStore.replay();
   const retry=await f.sub.commission({auth:f.auth,request:f.order});
   assert.equal(retry.ok,true,JSON.stringify(retry));assert.equal(retry.duplicate,true);
   assert.deepEqual(f.packetStore.replay(),localBefore);
   // The parent cannot seal its allocation while its child still holds
   // a reservation. This is the existing COP accounting invariant.
   const upstream=reserveEventSourcedDelegatedBudget({store:f.rootStore,child_store:f.packetStore,
     child_source_ref:'sqlite:subwork-fixture#'+f.parent.packet_ref,parent_ledger:f.root(),
     child_budget_id:f.parent.budget_id,child_mandate_ref:ROOT,principal_ref:'principal:jhn',
     allocation:{max_steps:5},idempotency_key:f.parent.packet_ref});
   assert.equal(upstream.ok,true);
   assert.equal(upstream.close().error,'child_reservations_outstanding');
   const conflict=await f.sub.commission({auth:f.auth,request:{...f.order,purpose:'Changed'}});
   assert.equal(conflict.error,'subwork_submission_conflict');
   // Canonical COP funding primitive, isolated fixture: simulate one settled
   // child Step then reconcile locally. No provider execution claimed.
   const d=reserveEventSourcedDelegatedBudget({store:f.packetStore,parent_ledger:f.local(f.parent.budget_id),
     child_budget_id:r.budget_id,child_mandate_ref:CHILD,principal_ref:'principal:jhn',
     allocation:{max_steps:3},idempotency_key:r.packet_ref});
   assert.equal(d.ok,true);const ledger=d.child_ledger;
   const reserved=ledger.reserve({expected_version:ledger.snapshot().version,idempotency_key:'fixture-act',demand:{max_steps:1}});
   assert.equal(reserved.ok,true);
   assert.equal(ledger.settle({expected_version:ledger.snapshot().version,reservation_id:reserved.reservation.reservation_id,usage:{max_steps:1}}).ok,true);
   assert.equal(d.close().ok,true);
   assert.equal(f.local(f.parent.budget_id).snapshot().reserved.max_steps,0);
   assert.equal(f.local(f.parent.budget_id).snapshot().settled.max_steps,1);
   assert.equal(f.local(f.parent.budget_id).snapshot().available.max_steps,4);
   assert.equal(f.root().snapshot().reserved.max_steps,5);
   assert.equal(f.root().snapshot().settled.max_steps,0);
   assert.equal((await f.sub.commission({auth:f.auth,request:f.order})).error,'subwork_allocation_already_closed');
   assert.equal(upstream.close().ok,true);
   assert.equal(f.root().snapshot().reserved.max_steps,0);
   assert.equal(f.root().snapshot().settled.max_steps,1);
   assert.equal(f.root().snapshot().available.max_steps,7);
 }finally{f.close()}
});
test('no authority enlargement or unfunded delegation on invalid input',async()=>{
 const f=await fixture();try{
   const before=f.packetStore.replay();
   for(const order of [
     {...f.order,valid_until:'2026-11-28T14:30:00.000Z'},
     {...f.order,routes:[{...route,target:'node:i7-thinkpad-jhr',provider:'windows-ssh'}]},
     {...f.order,routes:[nav]},
     {...f.order,allocation:{max_steps:6}},
     {...f.order,mandate_ref:'mandate:unknown'},
     {...f.order,responsible_agent_ref:'agent:unknown'},
   ])assert.equal((await f.sub.commission({auth:f.auth,request:order})).ok,false);
   assert.equal((await f.sub.commission({auth:{...f.auth},request:f.order})).ok,false);
   assert.equal((await createJohnSubworkCommissioner({...f.options,verifyChildIssuer:()=>({verified:false})}).commission({auth:f.auth,request:f.order})).ok,false);
   assert.deepEqual(f.packetStore.replay(),before);
   const a=await f.sub.commission({auth:f.auth,request:f.order});assert.equal(a.ok,true,JSON.stringify(a));
   const over=await f.sub.commission({auth:f.auth,request:{...f.order,order_id:'second'}});
   assert.equal(over.error,'subwork_parent_budget_unavailable');
 }finally{f.close()}
});
test('signed depth zero and absent child mandate independently prevent commission',async()=>{
 for(const opts of [{depth:0},{child:false}]){
   const f=await fixture(opts);try{
     const before=f.packetStore.replay();
     const r=await f.sub.commission({auth:f.auth,request:f.order});
     assert.equal(r.ok,false);
     assert.equal(r.error,opts.depth===0?'subdelegation_depth_exhausted':'subwork_child_mandate_unavailable');
     assert.deepEqual(f.packetStore.replay(),before);
   }finally{f.close()}
 }
});
test('revocation of parent authority prevents creation',async()=>{
 const f=await fixture();try{
   assert.equal(recordMandateControl(f.rootStore,{principal_ref:'principal:jhn',mandate_ref:ROOT,action:'revoke',reason:'fixture'}).ok,true);
   const before=f.packetStore.replay();
   assert.equal((await f.sub.commission({auth:f.auth,request:f.order})).ok,false);
   assert.deepEqual(f.packetStore.replay(),before);
 }finally{f.close()}
});


test('subwork admission and retry preserve historical parent allocation across compatible root amendments',async()=>{
 const f=await fixture({canonicalChild:true});try{
   const first=await f.sub.commission({auth:f.auth,request:f.order});
   assert.equal(first.ok,true,JSON.stringify(first));
   const initial=f.packetStore.replay();
   const parentCreation=f.packetStore.listTopic('packet:'+f.parent.packet_ref)[0];
   const childDeclaration=resolveMandate(f.rootStore,CHILD);
   assert.equal(f.amend(s=>({...s,allowed_actions:[...s.allowed_actions,'browser.hosted.inspect']})).ok,true);
   assert.equal(f.amend(s=>({...s,budget_ceiling:{max_steps:16}})).ok,true);
   const rootBefore=f.rootStore.replay();
   const retry=await f.sub.commission({auth:f.auth,request:f.order});
   assert.equal(retry.ok,true,JSON.stringify(retry));
   assert.equal(retry.duplicate,true);
   assert.equal(retry.allocation_ref,first.allocation_ref);
   assert.deepEqual(f.packetStore.replay(),initial);
   assert.deepEqual(f.rootStore.replay(),rootBefore);
   const another={...f.order,order_id:'second',allocation:{max_steps:2}};
   const second=await f.sub.commission({auth:f.auth,request:another});
   assert.equal(second.ok,true,JSON.stringify(second));
   assert.equal(f.packetStore.listTopic('packet:'+second.packet_ref)[0].payload.access_context.commissioning_evidence.parent_mandate_version,'v3');
   assert.equal(f.packetStore.listTopic('packet:'+first.packet_ref)[0].payload.access_context.commissioning_evidence.parent_mandate_version,'v1');
   assert.deepEqual(f.packetStore.listTopic('packet:'+f.parent.packet_ref)[0],parentCreation);
   assert.deepEqual(resolveMandate(f.rootStore,CHILD),childDeclaration);
   assert.equal(f.local(f.parent.budget_id).snapshot().reserved.max_steps,5);
   const before=f.packetStore.replay();
   assert.equal((await f.sub.commission({auth:f.auth,request:{...another,order_id:'third',allocation:{max_steps:1}}})).ok,false);
   assert.equal((await f.sub.commission({auth:f.auth,request:{...f.order,purpose:'Changed'}})).ok,false);
   assert.deepEqual(f.packetStore.replay(),before);
   assert.equal(f.amend(s=>({...s,allowed_actions:s.allowed_actions.filter(a=>a!==route.capability)})).ok,true);
   assert.equal((await f.sub.commission({auth:f.auth,request:f.order})).ok,false);
   assert.deepEqual(f.packetStore.replay(),before);
   assert.equal(f.rootStore.auditCommitments().ok,true);
   assert.equal(f.packetStore.auditCommitments().ok,true);
 }finally{f.close()}
});
