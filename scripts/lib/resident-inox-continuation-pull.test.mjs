import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore as open} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createEventSourcedExecutionBudgetLedger,recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {COPScheduler} from '../../../inseme/packages/cop-kernel/src/scheduler.js';
import {COPBus} from '../../../inseme/packages/cop-kernel/src/bus.js';
import {EventStorePacketClaimCoordinator} from '../../../inseme/packages/cop-kernel/src/packetCoordination.js';
import {projectPacketCoordination,validateCurrentPacketClaim} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {changePacketTemperature,projectPacketTemperature} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {ContinuationVM,freezeContinuation} from '../../../Inox/experiments/javascript-inox/graph-continuation.js';
import {createInoxHandler} from '../../../Inox/experiments/javascript-inox/graph-handler.js';
import {composeGraph,putArtifact} from '../../../Inox/experiments/javascript-inox/graph-cache.js';
import {createResidentEventContinuationPull as compose} from './resident-event-continuation-pull.js';
import {INOX_GRAPH_CAPABILITY as capability} from './resident-inox-continuation-pull.mjs';
import {registerEventWait,projectEventWait,cancelEventWait} from './continuation-event-wait.js';
const now='2026-12-03T22:00:00.000Z',review='2026-12-04T22:00:00.000Z';
const root={id:'graph-root',status:'active',version:1,packetRef:'packet:fixture:graph',resumeTo:'capability:'+capability,required_capabilities:[capability]};
const other={id:'effect-root',status:'active',version:1,resumeTo:'capability:effect',required_capabilities:['fixture.effect']};
const wait=id=>({continuation_id:id,version:'1',source_topic:'source:fixture',event_type:'GraphReturn',correlation_id:id,after_seq:0,review_at:review});
const event=(s,id,value)=>s.append({topic_id:'source:fixture',event_type:'GraphReturn',correlation_id:id,recorded_at:now,idempotency_key:'return:'+id,payload:value});
const decl=id=>'fixture:graph:decl:'+id,receipt=id=>'fixture:graph:receipt:'+id;
function fixture(t){
 const s=open(':memory:');t.after(()=>s.close());
 const packet=root.packetRef,handler='handler:fixture:graph',budget='budget:fixture:graph';
 recordExecutionBudgetGrant(s,{budget_id:budget,mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{max_steps:2}});
 const ledger=createEventSourcedExecutionBudgetLedger({store:s,budget_id:budget,require_authority_grant:true});
 const reservations=new Map();for(const id of [root.id,'graph-next']){const r=ledger.reserve({idempotency_key:id,expected_version:ledger.snapshot().version,demand:{max_steps:1}});assert(r.ok);reservations.set(id,r.reservation.reservation_id);}
 const vm=new ContinuationVM({maxSteps:100});vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));assert.equal(vm.run(1),'paused');
 const {artifacts,...snapshot}=freezeContinuation(vm);
 function declaration(id,request,waiting=false){return {topic_id:'continuation:'+id,event_type:'cop.event/v1',idempotency_key:decl(id),payload:{profile:'cop/continuation',id,request,waiting}};}
 assert(s.append(declaration(root.id,{snapshot,artifacts:[...artifacts]})).ok);
 const coordinator=new EventStorePacketClaimCoordinator({store:s});
 let computations=0,admissions=0,effects=0,allowed=true,wrongBinding=false,wrongPacket=false,cancelOnAdmission=false;
 const get=id=>s.eventByIdempotency(decl(id))?.payload;
 const graph={
  read({continuation_id:id}){
   const d=get(id);if(!d)return null;const p=coordinator.inspect(packet),r=s.eventByIdempotency(receipt(id))?.payload??null;
   const w=projectEventWait(s,{id},now);
   return {id,root_id:root.id,packet_ref:wrongPacket?'packet:wrong':packet,capability,input_digest:d.request.snapshot.stateDigest,waiting:d.waiting,version:1,event_ref:w.event_ref??null,admitted:true,busy:!!p.active_claim,receipt:r,settled:p.completed_claims.some(c=>c.result_ref===`continuation:${id}:execution`)};
  },
  admit({continuation_id:id,binding}){
   admissions++;if(cancelOnAdmission)cancelEventWait(s,{continuation_id:id,version:'1'});
   const reservation=reservations.get(id);
   const rows=s.replay().filter(e=>e.payload?.reservation?.reservation_id===reservation||e.payload?.reservation_id===reservation);
   if(!allowed||!rows.some(e=>e.event_type==='ExecutionBudgetReservation')||rows.some(e=>['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type)))return {granted:false};
   return {granted:true,binding:wrongBinding?'wrong':binding,authorization_ref:'fixture:mandate',budget_reservation_ref:reservations.get(id)};
  },
  async execute({continuation_id:id,view,grant,binding}){
   assert.equal(grant.binding,binding);assert.equal(grant.budget_reservation_ref,reservations.get(id));
   const d=get(id),coordinator=new EventStorePacketClaimCoordinator({store:s});
   const scheduler=new COPScheduler(new COPBus(),{packetClaimCoordinator:coordinator,
    coordinationResolver:()=>({mode:'MUTATE',packetRef:packet,handlerRef:handler}),
    admissionResolver:()=>projectPacketTemperature(s,{packet_ref:packet}).runnable,
    handlerResolver:async()=>async({executionContext})=>{
     const selected=d.waiting?s.listTopic('source:fixture').find(e=>e.event_id===view.event_ref):null;
     const req=d.request,cache=new Map(req.artifacts);
     const result=createInoxHandler({maxSteps:100}).execute({...req,...(selected?{event:selected.payload}:{})});computations++;
     for(const [h,b] of result.artifacts)putArtifact(cache,h,b);
     let next=null,final=null;
     if(result.status==='waiting'){
      const needed=new Set(JSON.parse(result.output.manifest).nodes.filter(n=>n.kind==='code').map(n=>n.digest));
      next=declaration('graph-next',{snapshot:result.output,artifacts:[...cache].filter(([h])=>needed.has(h))},true);
     }else{assert.equal(result.status,'complete');final=composeGraph(result.output.manifest,result.output.digest,cache).roots;}
     const c=executionContext.packetClaim;
     const saved=s.transaction(tx=>{
      const p=projectPacketCoordination(tx.listTopic('packet-coordination:'+packet).map(e=>e.payload?.packet_coordination_event).filter(Boolean));
      assert(validateCurrentPacketClaim(p,{claimId:c.claim_id,handlerRef:handler,epoch:c.epoch}).ok);
      if(next)assert(tx.append(next).ok);
      assert(tx.append({topic_id:'continuation:'+id,event_type:'cop.event/v1',idempotency_key:receipt(id),payload:{continuation_id:id,status:result.status,next_id:next?'graph-next':null,final}}).ok);
     });assert(saved.ok,saved.error);
     if(next)assert(registerEventWait(s,wait('graph-next')).ok);
     assert(ledger.settle({reservation_id:grant.budget_reservation_ref,expected_version:ledger.snapshot().version,usage:{max_steps:1}}).ok);
     return {ok:true};
    }});
   await scheduler.execute({continuationId:id,resumeTo:root.resumeTo,packetRef:packet});return {status:'executed'};
  }
 };
 let snapshotRows=[root];const worker={inoxGraph:graph,handlers:()=>[{id:'handler:effect',node:'fracta2',available:true,capabilities:['fixture.effect']}],admit:async()=>({granted:true,authorization_ref:'fixture:effect-authorized'}),handlerResolver:async()=>async()=>{effects++;return {ok:true,receipt_ref:'fixture:effect',packet_status:'completed'}}};
 return {s,ledger,worker,run:options=>compose({store:s,repository:{list:()=>snapshotRows},node:'fracta2',worker})({now,...options}),counts:()=>({computations,admissions,effects}),setAllowed:x=>allowed=x,wrongBinding:()=>wrongBinding=true,wrongPacket:()=>wrongPacket=true,cancelOnAdmission:()=>cancelOnAdmission=true,mixed:()=>{snapshotRows=[root,other];assert(registerEventWait(s,wait(other.id)).ok);event(s,other.id,{ok:true});},returnGraph:()=>event(s,'graph-next',{id:'io:fixture',inputDigest:get('graph-next').request.snapshot.stateDigest,failed:false,kind:'literal',value:42})};
}
test('resident composition executes actual Inox graph via COP claim, canonical return and funded slices; replay is idle',async t=>{
 const f=fixture(t);f.mixed();
 assert.equal((await f.run({dryRun:true})).work_executed,0);assert.equal(f.counts().computations,0);
 const first=await f.run({max_steps:1});assert.equal(first.inox_graph.findings[0].status,'waiting');assert.equal(f.counts().effects,0);assert.equal(f.counts().computations,1);
 assert.equal((await f.run({max_steps:1})).work_executed,1);assert.equal(f.counts().computations,1);
 event(f.s,'unrelated',{value:99});assert.equal((await f.run()).inox_graph.findings[0].status,'waiting');
 f.returnGraph();const complete=await f.run();assert.equal(complete.inox_graph.findings[0].status,'complete');assert.equal(f.s.eventByIdempotency(receipt('graph-next')).payload.final[0].value,52);
 assert.equal(f.ledger.snapshot().settled.max_steps,2);assert.equal(f.ledger.snapshot().reserved.max_steps,0);
 assert.equal((await f.run()).inox_graph.dispatch_attempts,0);assert.deepEqual(f.counts(),{computations:2,admissions:2,effects:1});assert(f.s.auditCommitments().ok);
});
test('refused, mismatched and cold admission cannot execute; missing worker cannot fall through to generic',async t=>{
 const f=fixture(t);f.setAllowed(false);assert.equal((await f.run()).inox_graph.findings[0].status,'deferred');assert.equal(f.counts().computations,0);
 f.setAllowed(true);f.wrongBinding();assert.equal((await f.run()).inox_graph.findings[0].status,'deferred');assert.equal(f.counts().computations,0);
 assert(changePacketTemperature(f.s,{packet_ref:root.packetRef,temperature:'suspended',transition_id:'cold'}).ok);
 const before=f.counts().admissions;assert.equal((await f.run()).inox_graph.findings[0].status,'deferred');assert.equal(f.counts().admissions,before);
 delete f.worker.inoxGraph;const r=await f.run();assert.equal(r.inox_graph.status,'inox_graph_runtime_not_configured');assert.equal(r.work_executed,0);assert.equal(f.counts().effects,0);
});
test('canonical cancellation between observation and admission stops dispatch',async t=>{
 const f=fixture(t);await f.run();f.returnGraph();f.cancelOnAdmission();const r=await f.run();assert.equal(r.inox_graph.findings[0].status,'deferred');assert.equal(f.counts().computations,1);
 assert.equal((await f.run()).inox_graph.findings[0].status,'cancelled');assert.equal(f.counts().computations,1);
});
test('mismatched packet binding is not routed or executed',async t=>{
 const f=fixture(t);f.wrongPacket();const r=await f.run();assert.equal(r.ok,false);assert.match(r.inox_graph.findings[0].reason,/binding_mismatch/);assert.equal(f.counts().computations,0);
});
