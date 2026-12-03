import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createFsArtifactStore} from '../../../inseme/packages/cop-core/src/cop-event-artifacts.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {changePacketTemperature,deletePacketLogically} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {EventStorePacketClaimCoordinator} from '../../../inseme/packages/cop-kernel/src/packetCoordination.js';
import {assignPacketWork} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {ContinuationVM,freezeContinuation} from '../../../Inox/experiments/javascript-inox/graph-continuation.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createCanonicalInoxGraphWorker} from './canonical-inox-graph-worker.mjs';
import {createResidentInoxContinuationPull} from './resident-inox-continuation-pull.mjs';
import {cancelEventWait,projectEventWait} from './continuation-event-wait.js';
const now=()=>new Date('2026-12-03T22:00:00Z');
const context={root_id:'root-graph',packet_ref:'packet:fixture:graph',primary_store_id:'sqlite:fixture:graph',mandate_ref:'mandate:jhn:john-root',version_pin:'v1',budget_id:'budget:mandate:jhn:john-root',handler_ref:'handler:fixture:inox',review_at:'2026-12-04T22:00:00.000Z'};
function fixture(t,{steps=2,allowed=true}={}){
 const dir=mkdtempSync(join(tmpdir(),'canonical-graph-')),db=join(dir,'journal.sqlite');let store=createSqliteCopEventStore(db);
 const artifacts=createFsArtifactStore({rootDir:join(dir,'artifacts')});
 const pair=generateKeyPairSync('ed25519'),pub=pair.publicKey.export({type:'spki',format:'pem'});
 const proposal={kind:ROOT_MANDATE_KIND,mandate_id:context.mandate_ref,version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-01-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',scope:{allowed_actions:[allowed?'inox.graph.compute':'browser.hosted.inspect'],forbidden_actions:[...RESERVED_ACTIONS]},max_delegation_depth:2,budget_limits:{max_steps:steps}};
 const approval={kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pub),signature_base64:sign(null,canonicalProposalBytes(proposal),pair.privateKey).toString('base64')};
 assert(issueVerifiedJohnRoot({store,proposal,approval,trustedPublicKeyPem:pub,now:now()}).ok);
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'},{headers:{authorization:'Bearer fixture-only'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':context.mandate_ref}});
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pub,now});
 assert(assignPacketWork(store,{packet_ref:context.packet_ref,responsible_agent_ref:'agent:jhn',expected_revision:0,assignment_id:'initial',commissioned_by_principal_ref:'principal:jhn'}).ok);
 const vm=new ContinuationVM({maxSteps:100});vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));assert.equal(vm.run(1),'paused');const {artifacts:code,...snapshot}=freezeContinuation(vm);
 let root;const make=(extra={})=>createCanonicalInoxGraphWorker({store,artifacts,context,auth,verifyIssuer,now,...extra});let worker=make();
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 return {get store(){return store},get worker(){return worker},prepare:()=>root=worker.prepareRoot({snapshot,artifacts:[...code]}),run:()=>createResidentInoxContinuationPull({store,worker})({roots:[root],now:now().toISOString()}),reopen:()=>{store.close();store=createSqliteCopEventStore(db);worker=make()},ledger:()=>createEventSourcedExecutionBudgetLedger({store,budget_id:context.budget_id,require_authority_grant:true}).snapshot(),returnEvent:id=>{const d=store.eventByIdempotency('continuation:'+id+':declared').payload.continuation;assert(store.append({topic_id:'continuation:'+id,event_type:'InoxGraphReturn',correlation_id:id,recorded_at:now().toISOString(),idempotency_key:'return:'+id,payload:{id:d.wait.id,inputDigest:d.descriptor.state.stateDigest,failed:false,kind:'literal',value:42}}).ok);}};
}
test('signed mandate, atomic slice settlement, successor wait and funded wake survive store reopen',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run();assert.equal(a.findings[0].status,'waiting',JSON.stringify(a));const id=a.findings[0].frontier;
 assert.equal(f.ledger().settled.max_steps,1);assert.equal(f.ledger().reserved.max_steps,1);assert.equal(projectEventWait(f.store,{id},now().toISOString()).status,'waiting');
 f.returnEvent(id);f.reopen();const b=await f.run();assert.equal(b.findings[0].status,'complete',JSON.stringify(b));assert.equal(f.store.eventByIdempotency('inox-graph:result:'+id).payload.final[0].value,52);
 assert.equal(f.ledger().settled.max_steps,2);assert.equal(f.ledger().reserved.max_steps,0);assert.equal((await f.run()).dispatch_attempts,0);assert(f.store.auditCommitments().ok);
});
test('ungranted capability refuses root preparation with no reservation',t=>{const f=fixture(t,{allowed:false});assert.throws(()=>f.prepare(),/not_admitted/);assert.equal(f.ledger().reserved.max_steps,0);});
test('exhausted budget does not erase accepted result or execute successor',async t=>{const f=fixture(t,{steps:1});f.prepare();const a=await f.run();assert.equal(a.findings[0].status,'waiting',JSON.stringify(a));const id=a.findings[0].frontier;f.returnEvent(id);const b=await f.run();assert.equal(b.findings[0].status,'deferred',JSON.stringify(b));assert.equal(f.ledger().settled.max_steps,1);assert.equal(f.store.eventByIdempotency('inox-graph:result:'+id),null);});
test('revocation and cancellation prevent future graph execution',async t=>{const f=fixture(t);f.prepare();const a=await f.run();assert.equal(a.findings[0].status,'waiting',JSON.stringify(a));const id=a.findings[0].frontier;f.returnEvent(id);assert(cancelEventWait(f.store,{continuation_id:id,version:'1'}).ok);assert.equal((await f.run()).findings[0].status,'cancelled');assert(recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:context.mandate_ref,action:'revoke'}).ok);assert.equal((await f.run()).dispatch_attempts,0);assert.equal(f.ledger().settled.max_steps,1);});

test('post-commit claim completion failure recovers receipt and settled budget without duplicate charge',async t=>{
 const f=fixture(t);f.prepare();const original=f.store.transaction.bind(f.store);let interrupted=false;
 f.store.transaction=fn=>original(tx=>fn({...tx,append:e=>{
  if(!interrupted&&e.payload?.packet_coordination_event?.type==='PACKET_CLAIM_COMPLETED'){interrupted=true;throw Error('fixture_lost_claim_completion');}
  return tx.append(e);
 }}));
 const first=await f.run();assert(interrupted);assert.equal(first.findings[0].status,'needs_reconciliation',JSON.stringify(first));
 const saved=f.store.eventByIdempotency('inox-graph:result:'+context.root_id);assert(saved);assert.equal(f.ledger().settled.max_steps,1);
 f.reopen();const recovered=await f.run();assert.equal(recovered.findings[0].status,'waiting',JSON.stringify(recovered));assert.equal(f.store.eventByIdempotency('inox-graph:result:'+context.root_id).event_id,saved.event_id);assert.equal(f.ledger().settled.max_steps,1);assert.equal(f.ledger().reserved.max_steps,1);assert(f.store.auditCommitments().ok);
});
test('failed atomic result commit rolls back settlement and successor registration',async t=>{
 const f=fixture(t);f.prepare();const original=f.store.transaction.bind(f.store);let interrupted=false;
 f.store.transaction=fn=>original(tx=>fn({...tx,append:e=>{
  if(!interrupted&&e.idempotency_key==='inox-graph:result:'+context.root_id){interrupted=true;throw Error('fixture_result_rollback');}
  return tx.append(e);
 }}));
 const first=await f.run();assert(interrupted);assert.equal(first.findings[0].status,'needs_reconciliation');assert.equal(f.ledger().settled.max_steps,0);assert.equal(f.ledger().reserved.max_steps,1);assert.equal(f.store.eventByIdempotency('inox-graph:result:'+context.root_id),null);assert.equal(f.store.replay().filter(e=>e.payload?.profile==='cop/continuation').length,1);assert.equal(f.store.replay().filter(e=>e.payload?.profile==='cogentia.continuation-event-wait/v1').length,0);
 f.reopen();assert.equal((await f.run()).findings[0].status,'waiting');assert.equal(f.ledger().settled.max_steps,1);assert(f.store.auditCommitments().ok);
});

test('cancelled frontier releases exactly once, including after reopen',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run(),id=a.findings[0].frontier;
 assert.equal(f.ledger().reserved.max_steps,1);assert(cancelEventWait(f.store,{continuation_id:id,version:'1'}).ok);
 assert.deepEqual(f.worker.reconcileFunding(),{status:'cancelled',id,released:true});
 assert.equal(f.ledger().reserved.max_steps,0);assert.equal(f.ledger().settled.max_steps,1);
 f.reopen();assert.deepEqual(f.worker.reconcileFunding(),{status:'cancelled',id,released:false});assert.equal((await f.run()).dispatch_attempts,0);assert(f.store.auditCommitments().ok);
});
test('funding reconciliation never invents capacity or charges completed slices',async t=>{
 const f=fixture(t,{steps:1});f.prepare();assert.equal(f.worker.reconcileFunding().status,'funded');const a=await f.run();const id=a.findings[0].frontier;
 assert.deepEqual(f.worker.reconcileFunding(),{status:'unfunded',id});assert.equal(f.ledger().settled.max_steps,1);assert.equal(f.ledger().reserved.max_steps,0);
});

test('resident reconciliation releases cancelled reservation without a separate host call',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run(),id=a.findings[0].frontier;
 assert(cancelEventWait(f.store,{continuation_id:id,version:'1'}).ok);
 const b=await f.run();assert.equal(b.findings[0].status,'cancelled');assert.equal(b.findings[0].lifecycle.released,true);
 assert.equal(f.ledger().reserved.max_steps,0);assert.equal(f.ledger().settled.max_steps,1);
 f.reopen();assert.equal((await f.run()).findings[0].lifecycle.released,false);assert(f.store.auditCommitments().ok);
});
test('unfunded successor resumes once another allocation releases existing capacity',async t=>{
 const f=fixture(t);const ledger=createEventSourcedExecutionBudgetLedger({store:f.store,budget_id:context.budget_id,require_authority_grant:true});
 const hold=ledger.reserve({idempotency_key:'other-fixture-work',expected_version:ledger.snapshot().version,demand:{max_steps:1}});assert(hold.ok);
 f.prepare();const a=await f.run(),id=a.findings[0].frontier;f.returnEvent(id);
 assert.equal((await f.run()).findings[0].status,'deferred');assert.equal(f.ledger().settled.max_steps,1);
 assert(ledger.release({reservation_id:hold.reservation.reservation_id,expected_version:ledger.snapshot().version}).ok);
 f.reopen();const b=await f.run();assert.equal(b.findings[0].status,'complete',JSON.stringify(b));assert.equal(b.findings[0].lifecycle.reserved,true);
 assert.equal(f.store.eventByIdempotency('inox-graph:result:'+id).payload.final[0].value,52);
 assert.equal(f.ledger().settled.max_steps,2);assert.equal(f.ledger().reserved.max_steps,0);assert.equal((await f.run()).dispatch_attempts,0);
});
test('live claim fences cancellation release; suspension preserves reservation',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run(),id=a.findings[0].frontier;
 assert(changePacketTemperature(f.store,{packet_ref:context.packet_ref,temperature:'suspended',transition_id:'cold'}).ok);
 assert.equal((await f.run()).findings[0].status,'deferred');assert.equal(f.ledger().reserved.max_steps,1);
 assert(changePacketTemperature(f.store,{packet_ref:context.packet_ref,temperature:'active',transition_id:'warm'}).ok);
 const coordinator=new EventStorePacketClaimCoordinator({store:f.store,now:()=>now().getTime()});const c=await coordinator.tryClaim({packetRef:context.packet_ref,handlerRef:context.handler_ref,ttlMs:60000});assert(c.ok);
 assert(cancelEventWait(f.store,{continuation_id:id,version:'1'}).ok);assert.equal(f.worker.reconcileFunding().status,'busy');assert.equal(f.ledger().reserved.max_steps,1);
 assert((await coordinator.release({packetRef:context.packet_ref,handlerRef:context.handler_ref,claimId:c.claim.claim_id,epoch:c.claim.epoch})).ok);
 assert.equal(f.worker.reconcileFunding().released,true);assert.equal(f.ledger().reserved.max_steps,0);assert.equal(f.ledger().settled.max_steps,1);
});

test('cancellation after claim acquisition before acceptance blocks commit and later releases reservation',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run(),id=a.findings[0].frontier;f.returnEvent(id);
 const original=f.store.transaction.bind(f.store),coordinator=new EventStorePacketClaimCoordinator({store:f.store,now:()=>now().getTime()});let cancelled=false;
 f.store.transaction=fn=>{
  if(!cancelled&&coordinator.inspect(context.packet_ref).active_claim){cancelled=true;assert(cancelEventWait({transaction:original},{continuation_id:id,version:'1'}).ok);}
  return original(fn);
 };
 const interrupted=await f.run();assert(cancelled);assert.equal(interrupted.findings[0].status,'needs_reconciliation');assert.equal(f.store.eventByIdempotency('inox-graph:result:'+id),null);assert.equal(f.ledger().settled.max_steps,1);
 f.reopen();assert.equal((await f.run()).findings[0].status,'cancelled');assert.equal(f.ledger().reserved.max_steps,0);assert(f.store.auditCommitments().ok);
});

test('logical deletion of an ancestor releases its unaccepted successor but preserves accepted history',async t=>{
 const f=fixture(t);f.prepare();const a=await f.run(),id=a.findings[0].frontier;
 const accepted=f.store.eventByIdempotency('inox-graph:result:'+context.root_id);
 assert(deletePacketLogically(f.store,{packet_ref:'continuation:'+context.root_id,transition_id:'delete-root'}).ok);
 const b=await f.run();assert.equal(b.findings[0].status,'cancelled');assert.equal(b.findings[0].lifecycle.id,id);assert.equal(b.findings[0].lifecycle.released,true);
 assert.equal(f.store.eventByIdempotency('inox-graph:result:'+context.root_id).event_id,accepted.event_id);
 assert.equal(f.ledger().settled.max_steps,1);assert.equal(f.ledger().reserved.max_steps,0);assert(f.store.auditCommitments().ok);
});
