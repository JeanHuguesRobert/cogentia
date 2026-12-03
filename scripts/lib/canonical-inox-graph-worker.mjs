// Narrow same-primary-store pure computation worker. Only server-owned
// packet context, independently verified issuer and existing funded budget.
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {hashArtifactBody} from '../../../inseme/packages/cop-core/src/cop-event-artifacts.js';
import {declaredContinuationRecord} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {projectPacketTemperature} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {projectPacketCoordination,validateCurrentPacketClaim,isClaimExpired} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {COPScheduler} from '../../../inseme/packages/cop-kernel/src/scheduler.js';
import {COPBus} from '../../../inseme/packages/cop-kernel/src/bus.js';
import {EventStorePacketClaimCoordinator} from '../../../inseme/packages/cop-kernel/src/packetCoordination.js';
import {createContinuationDescriptor} from '../../../inseme/packages/cop-kernel/src/continuation.js';
import {createPrimaryPlacementPacketClaimResolver} from '../../../inseme/packages/cop-kernel/src/packetClaimLocality.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {projectEventWait,registerEventWaitWithinTransaction} from './continuation-event-wait.js';
import {INOX_GRAPH_CAPABILITY as capability} from './resident-inox-continuation-pull.mjs';
import {createInoxHandler} from '../../../Inox/experiments/javascript-inox/graph-handler.js';
import {composeGraph,putArtifact} from '../../../Inox/experiments/javascript-inox/graph-cache.js';
const profile='cogentia.inox-graph-slice/v1',key=id=>'inox-graph:result:'+id;
const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,160}$/.test(x);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
function append(tx,e){const r=tx.append(e);assert(r.ok,r.error);return r.event;}
export function createCanonicalInoxGraphWorker({store,artifacts,context,auth,verifyIssuer,now=()=>new Date(),slice=100,maxSteps=10000}={}){
 const {root_id,packet_ref,primary_store_id,mandate_ref,version_pin,budget_id,handler_ref,review_at}=context??{};
 assert(store?.transaction&&artifacts?.get&&artifacts?.put&&idOk(root_id)&&/^packet:[\w.:-]+$/.test(packet_ref??'')&&primary_store_id&&mandate_ref&&version_pin&&budget_id&&handler_ref&&typeof review_at==='string'&&Number.isFinite(Date.parse(review_at))&&new Date(review_at).toISOString()===review_at&&typeof verifyIssuer==='function','invalid_graph_worker_context');
 assert(Number.isSafeInteger(slice)&&slice>0&&slice<=1000&&Number.isSafeInteger(maxSteps)&&maxSteps>=slice&&maxSteps<=100000,'invalid_graph_worker_limits');
 const placement=[{store_id:primary_store_id,store_kind:'sqlite',locator:primary_store_id+'#'+packet_ref,is_primary:true}];
 const ledger=s=>createEventSourcedExecutionBudgetLedger({store:s,budget_id,require_authority_grant:true});
 const authority=s=>assessJohnCopAuthority({store:s,auth,mandate_ref,version_pin,capability,ledger:ledger(s),verifyIssuer,at_time:now()});
 const assignment=s=>projectPacketWorkAssignment(s,{packet_ref});
 const warm=(s,id)=>[packet_ref,'continuation:'+id].every(packet_ref=>projectPacketTemperature(s,{packet_ref}).runnable===true);
 const coord=s=>projectPacketCoordination(s.listTopic('packet-coordination:'+packet_ref).map(e=>e.payload?.packet_coordination_event).filter(Boolean));
 const binding=(id,d,event_ref)=>hashPayload({root_id,continuation_id:id,packet_ref,input_digest:d.descriptor.state.stateDigest,event_ref});
 const reservationKey=id=>'inox-slice:'+hashPayload({packet_ref,root_id,id});
 const reservationId=id=>`reservation:${budget_id}:${reservationKey(id)}`;
 function reservationState(s,id){
  const rows=s.listTopic('execution-budget:'+budget_id),r=rows.find(e=>e.event_type==='ExecutionBudgetReservation'&&e.payload.reservation?.reservation_id===reservationId(id));
  const end=rows.filter(e=>e.payload?.reservation_id===reservationId(id)&&['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type));
  if(!r){assert(!end.length,'graph_reservation_history_mismatch');return 'absent';}
  assert(r.payload.reservation.demand.max_steps===1&&end.length<=1,'graph_reservation_history_mismatch');
  if(!end.length)return 'reserved';
  if(end[0].event_type==='ExecutionBudgetRelease')return 'released';
  assert(end[0].payload.usage.max_steps===1,'graph_settlement_mismatch');return 'settled';
 }
 function funded(s,id,receipt){return reservationState(s,id)===(receipt?'settled':'reserved');}
 function reserve(tx,id){const l=ledger(tx),r=l.reserve({idempotency_key:reservationKey(id),expected_version:l.snapshot().version,demand:{max_steps:1}});assert(r.ok,r.error);assert(r.reservation.reservation_id===reservationId(id)&&r.reservation.status==='reserved','invalid_slice_reservation');}
 function declaration(id,request,wait=null){
  assert(request&&Object.keys(request).length===2&&request.snapshot&&Array.isArray(request.artifacts),'invalid_graph_request');
  const body=JSON.stringify(request);assert(Buffer.byteLength(body)<=262144,'graph_request_limit');
  const artifact=artifacts.put(body,{content_type:'application/json'});assert(artifact.ok,'graph_artifact_write_failed');
  const descriptor=createContinuationDescriptor({continuationId:id,resumeTo:'capability:'+capability,packetRef:packet_ref,packetPlacementWitness:placement,state:request.snapshot});
  return declaredContinuationRecord({continuation_id:id,profile,root_id,packet_ref,mandate_ref,version_pin,budget_id,descriptor,request:artifact,wait});
 }
 function get(s,id){
  const d=s.eventByIdempotency('continuation:'+id+':declared')?.payload?.continuation;
  assert(d?.profile===profile&&d.root_id===root_id&&d.packet_ref===packet_ref&&d.mandate_ref===mandate_ref&&d.version_pin===version_pin&&d.budget_id===budget_id&&d.descriptor?.continuationId===id&&d.descriptor.packetRef===packet_ref&&d.descriptor.resumeTo==='capability:'+capability&&hashPayload(d.descriptor.packetPlacementWitness)===hashPayload(placement),'graph_declaration_binding_mismatch');return d;
 }
 function load(d){const a=artifacts.get(d.request.artifact_ref);assert(a&&hashArtifactBody(a.body)===d.request.payload_hash&&a.body.length<=262144,'graph_artifact_mismatch');const r=JSON.parse(a.body);assert(hashPayload(r.snapshot)===hashPayload(d.descriptor.state),'graph_snapshot_mismatch');return r;}
 function observe(s,id,d){
  const w=projectEventWait(s,{id,version:1},now().toISOString());
  if(!d.wait){assert(w.status==='unregistered','unexpected_graph_wait');return {w,event:null};}
  assert(w.status!=='unregistered','missing_graph_wait');
  if(w.status!=='eligible')return {w,event:null};
  const e=s.listTopic(w.source_topic).find(e=>e.event_id===w.event_ref);
  assert(e&&e.payload?.id===d.wait.id&&e.payload.inputDigest===d.descriptor.state.stateDigest,'graph_return_binding_mismatch');return {w,event:e};
 }
 function read({root_id:r,continuation_id:id,packet_ref:p}){
  assert(r===root_id&&p===packet_ref,'graph_worker_scope_mismatch');const d=get(store,id),receipt=store.eventByIdempotency(key(id))?.payload??null,ob=observe(store,id,d),c=coord(store);
  if(receipt)assert(receipt.profile===profile&&receipt.binding===binding(id,d,receipt.event_ref)&&funded(store,id,receipt),'graph_receipt_or_budget_mismatch');
  return {id,root_id,packet_ref,capability,version:1,input_digest:d.descriptor.state.stateDigest,waiting:!!d.wait,event_ref:receipt?.event_ref??ob.event?.event_id??null,receipt,settled:!!receipt&&c.completed_claims.some(x=>x.result_ref===`continuation:${id}:execution`),busy:!!c.active_claim&&!isClaimExpired(c.active_claim,now()),admitted:authority(store).preflight_ok===true&&assignment(store).responsible_agent_ref===auth.actor,cancelled:ob.w.status==='cancelled'};
 }
 // Verify ancestry at admission and again at acceptance; a direct call
 // cannot bypass a cancelled ancestor or an unsettled predecessor.
 function reachableFrontier(s,target){
  let id=root_id;const visited=new Set(),c=coord(s);
  for(let hops=0;hops<1024;hops++){
   if(visited.has(id))return false;visited.add(id);
   const d=get(s,id);if(!warm(s,id)||projectEventWait(s,{id,version:1},now().toISOString()).status==='cancelled')return false;
   if(id===target)return !c.completed_claims.some(x=>x.result_ref===`continuation:${id}:execution`);
   const r=s.eventByIdempotency(key(id))?.payload;
   if(!r||r.profile!==profile||r.continuation_id!==id||r.binding!==binding(id,d,r.event_ref)||!funded(s,id,r)||!c.completed_claims.some(x=>x.result_ref===`continuation:${id}:execution`)||!['paused','waiting'].includes(r.status)||r.next_id!=='g:'+hashPayload({root_id,id}).replace(/^sha256:/,''))return false;
   id=r.next_id;
  }
  return false;
 }
 function admit(q){const v=read(q),id=q.continuation_id,d=get(store,id);if(!v.admitted||!warm(store,id)||v.cancelled||v.busy||!reachableFrontier(store,id)||!funded(store,id,v.receipt)||q.binding!==binding(id,d,v.event_ref))return {granted:false};return {granted:true,binding:q.binding,authorization_ref:mandate_ref+'@'+version_pin,budget_reservation_ref:reservationId(id)};}
 // The only lifecycle changes are to a reservation of this canonical chain.
 // No cancellation is inferred from temperature, expiry or lack of authority.
 // An active packet claim fences reconciliation as well as result acceptance.
 function reconcileFunding(q={root_id,packet_ref}){
  assert(q.root_id===root_id&&q.packet_ref===packet_ref,'graph_worker_scope_mismatch');
  const t=store.transaction(tx=>{
   const c=coord(tx);if(c.active_claim&&!isClaimExpired(c.active_claim,now()))return {status:'busy'};
   let id=root_id,cancelled=false,ready=true,unsettled=false;const visited=new Set();
   for(let hops=0;hops<1024;hops++){
    assert(!visited.has(id),'cyclic_graph_chain');visited.add(id);
    const d=get(tx,id),r=tx.eventByIdempotency(key(id))?.payload??null;
    const local=projectPacketTemperature(tx,{packet_ref:'continuation:'+id}),parent=projectPacketTemperature(tx,{packet_ref});
    const w=projectEventWait(tx,{id,version:1},now().toISOString());
    assert(local.ok&&parent.ok,'graph_temperature_invalid');
    cancelled||=local.deleted||parent.deleted||w.status==='cancelled';
    ready&&=local.runnable&&parent.runnable;
    if(r){
     assert(r.profile===profile&&r.continuation_id===id&&r.binding===binding(id,d,r.event_ref)&&funded(tx,id,r),'graph_receipt_or_budget_mismatch');
     unsettled||=!c.completed_claims.some(x=>x.result_ref===`continuation:${id}:execution`);
     if(r.status==='complete'){assert(r.next_id===null,'graph_terminal_successor');return {status:cancelled?'cancelled':unsettled?'claim_pending':'complete',id};}
     assert(['paused','waiting'].includes(r.status)&&r.next_id==='g:'+hashPayload({root_id,id}).replace(/^sha256:/,''),'invalid_graph_successor');id=r.next_id;continue;
    }
    const state=reservationState(tx,id);assert(state!=='settled','graph_settlement_without_receipt');
    if(cancelled){
     if(state==='reserved'){
      const l=ledger(tx),released=l.release({reservation_id:reservationId(id),expected_version:l.snapshot().version});assert(released.ok,released.error);
      return {status:'cancelled',id,released:true};
     }
     return {status:'cancelled',id,released:false};
    }
    if(state==='released')throw Error('graph_unexpected_released_reservation');
    if(unsettled)return {status:'claim_pending',id};
    if(state==='reserved')return {status:'funded',id};
    if(!ready||!authority(tx).preflight_ok||assignment(tx).responsible_agent_ref!==auth.actor)return {status:'deferred',id};
    if(ledger(tx).snapshot().available.max_steps<1)return {status:'unfunded',id};
    const ob=observe(tx,id,d);if(d.wait&&!ob.event)return {status:'waiting_unfunded',id};
    reserve(tx,id);return {status:'funded',id,reserved:true};
   }
   throw Error('graph_lifecycle_hop_limit');
  });assert(t.ok,t.error);return t.value;
 }
 // Called by trusted host only, AFTER exact packet commissioning. No root
 // discovery, budget grants, mandate changes or production activation here.
 function prepareRoot(request){
  assert(authority(store).preflight_ok&&assignment(store).responsible_agent_ref===auth.actor&&warm(store,root_id),'graph_root_not_admitted');
  assert(!JSON.parse(request.snapshot.state).wait,'initial_wait_requires_registration');
  const d=declaration(root_id,request),r=store.transaction(tx=>{
   assert(authority(tx).preflight_ok&&assignment(tx).responsible_agent_ref===auth.actor&&warm(tx,root_id),'graph_root_not_admitted');
   assert(!tx.eventByIdempotency('continuation:'+root_id+':declared'),'graph_root_already_declared');reserve(tx,root_id);append(tx,d);
  });assert(r.ok,r.error);return {id:root_id,packetRef:packet_ref,status:'active',version:1,resumeTo:'capability:'+capability,required_capabilities:[capability]};
 }
 async function execute(q){
  const id=q.continuation_id,d=get(store,id),grant=admit(q);assert(grant.granted&&hashPayload(grant)===hashPayload(q.grant),'graph_execution_not_admitted');
  const expected=assignment(store).revision,coordinator=new EventStorePacketClaimCoordinator({store,now:()=>now().getTime()});
  const scheduler=new COPScheduler(new COPBus({name:'inox-graph'}),{
   packetClaimCoordinatorResolver:createPrimaryPlacementPacketClaimResolver({resolveCoordinator:({storeId})=>storeId===primary_store_id?coordinator:null}),
   coordinationResolver:()=>({mode:'MUTATE',packetRef:packet_ref,handlerRef:handler_ref,ttlMs:60000}),
   admissionResolver:()=>authority(store).preflight_ok===true&&assignment(store).revision===expected&&warm(store,id),
   handlerResolver:async()=>async({executionContext})=>{
    const claim=executionContext.packetClaim;
    function check(s){assert(authority(s).preflight_ok&&assignment(s).revision===expected&&assignment(s).responsible_agent_ref===auth.actor&&warm(s,id)&&reachableFrontier(s,id),'graph_authority_changed');assert(validateCurrentPacketClaim(coord(s),{claimId:claim.claim_id,handlerRef:handler_ref,epoch:claim.epoch,now:now()}).ok,'graph_stale_claim');const current=get(s,id),old=s.eventByIdempotency(key(id))?.payload??null,ob=observe(s,id,current);assert(ob.w.status!=='cancelled'&&(!current.wait||old||ob.event),'graph_return_unavailable');assert(q.binding===binding(id,current,old?.event_ref??ob.event?.event_id??null)&&funded(s,id,old),'graph_funding_or_binding_changed');return {current,old,ob};}
    const first=check(store);if(first.old)return {output:first.old,continuations:[]};
    const request=load(d),cache=new Map(request.artifacts),result=createInoxHandler({maxSteps,maxSlice:slice}).execute({...request,slice,...(first.ob.event?{event:first.ob.event.payload}:{})});
    assert(result.inputDigest===d.descriptor.state.stateDigest,'graph_result_input_mismatch');for(const [h,b] of result.artifacts)putArtifact(cache,h,b);
    let next=null,final=null;const nextId='g:'+hashPayload({root_id,id}).replace(/^sha256:/,'');
    if(result.status==='complete')final=composeGraph(result.output.manifest,result.output.digest,cache).roots;
    else{assert(['paused','waiting'].includes(result.status),'invalid_graph_status');const needed=new Set(JSON.parse(result.output.manifest).nodes.filter(n=>n.kind==='code').map(n=>n.digest));next=declaration(nextId,{snapshot:result.output,artifacts:[...cache].filter(([h])=>needed.has(h))},result.wait??null);}
    const saved=store.transaction(tx=>{
     const checked=check(tx);assert(!checked.old,'graph_result_already_committed');
     const l=ledger(tx),settled=l.settle({reservation_id:reservationId(id),expected_version:l.snapshot().version,usage:{max_steps:1}});assert(settled.ok,settled.error);
     if(next){append(tx,next);if(result.wait)registerEventWaitWithinTransaction(tx,{continuation_id:nextId,version:'1',source_topic:'continuation:'+nextId,event_type:'InoxGraphReturn',correlation_id:nextId,after_seq:0,review_at});
      // Do not lose a committed computation merely because the next slice
      // cannot be funded. It remains declared, awaiting explicit funding.
      if(ledger(tx).snapshot().available.max_steps>=1)reserve(tx,nextId);
     }
     const payload={profile,continuation_id:id,binding:q.binding,event_ref:first.ob.event?.event_id??null,status:result.status,next_id:next?nextId:null,final,steps:result.steps,budget_reservation_ref:reservationId(id),claim};
     append(tx,{topic_id:'continuation:'+id,event_type:'cop.event/v1',idempotency_key:key(id),payload});return payload;
    });assert(saved.ok,saved.error);return {output:saved.value,continuations:[]};
   }});
  const r=await scheduler.execute(d.descriptor);return r.deferred?{status:'deferred'}:{status:'executed'};
 }
 return {read,admit,execute,prepareRoot,reconcileFunding};
}
