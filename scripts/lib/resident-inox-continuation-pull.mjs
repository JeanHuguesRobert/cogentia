// Composition only. The server-owned worker binds canonical receipts, the
// existing COPScheduler and mandate/budget admission. Packet data is not a
// worker or a grant. No generic dispatch-intent replay is enabled here.
import {projectEventWait} from './continuation-event-wait.js';
import {projectPacketTemperature} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export const INOX_GRAPH_CAPABILITY='inox.graph.compute';
const ref=x=>typeof x==='string'&&x.length>0&&x.length<=256;
const idOf=c=>c?.id||c?.continuation_id;
const canonicalId=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,160}$/.test(x);
export const isInoxGraphRoot=c=>c?.status==='active'&&Array.isArray(c.required_capabilities)&&c.required_capabilities.length===1&&c.required_capabilities[0]===INOX_GRAPH_CAPABILITY&&c.resumeTo==='capability:'+INOX_GRAPH_CAPABILITY;
export function createResidentInoxContinuationPull({store,worker}={}){
 if(typeof store?.transaction!=='function'||typeof worker?.read!=='function'||typeof worker?.admit!=='function'||typeof worker?.execute!=='function')throw Error('inox_graph_runtime_not_configured');
 return async function pull({roots=[],max_steps=3,now=new Date().toISOString()}={}){
  if(!Array.isArray(roots)||!Number.isSafeInteger(max_steps)||max_steps<1||max_steps>20||new Date(now).toISOString()!==now)throw Error('invalid_inox_pull');
  const {driveGraphChain}=await import('../../../Inox/experiments/javascript-inox/graph-chain.mjs');
  let attempted=0;const findings=[];
  // Use the existing repository snapshot, bounded scan, deterministic order.
  const unique=new Map();
  for(const c of roots.filter(isInoxGraphRoot)){
   const id=idOf(c);if(unique.has(id)&&hashPayload(unique.get(id))!==hashPayload(c))throw Error('conflicting_graph_roots');
   unique.set(id,c);
  }
  const candidates=[...unique.values()].slice(0,100);
  for(const root of candidates){
   if(attempted>=max_steps)break;
   const rootId=idOf(root),packetRef=root.packetRef||root.packet_ref;
   if(!canonicalId(rootId)||!/^packet:[a-zA-Z0-9_.:-]{1,160}$/.test(packetRef??'')){findings.push({id:rootId??null,status:'invalid_graph_root'});continue;}
   const temperature=()=>projectPacketTemperature(store,{packet_ref:packetRef});
   async function read(id){
    const view=await worker.read({root_id:rootId,continuation_id:id,packet_ref:packetRef,store});
    if(!canonicalId(id)||!view||view.id!==id||view.packet_ref!==packetRef||view.root_id!==rootId||view.capability!==INOX_GRAPH_CAPABILITY)throw Error('graph_projection_binding_mismatch');
    const temp=temperature(),local=projectPacketTemperature(store,{packet_ref:'continuation:'+id});
    const wait=projectEventWait(store,{id,version:view.version??1},now);
    // Do not infer eligibility from a worker's returned flag alone. A
    // committed receipt remains recoverable only through its governed worker.
    const returned=view.waiting?wait.status==='eligible'&&view.event_ref===wait.event_ref:false;
    if(view.waiting&&wait.status==='unregistered')throw Error('graph_wait_not_registered');
    if(!view.waiting&&wait.status!=='unregistered')throw Error('runnable_graph_has_wait');
    return {...view,returned,admitted:view.admitted===true&&temp.runnable&&local.runnable,
     cancelled:view.cancelled===true||temp.deleted||local.deleted||wait.status==='cancelled',
     event_wait:wait};
   }
   try{
    const lifecycle=typeof worker.reconcileFunding==='function'?await worker.reconcileFunding({root_id:rootId,packet_ref:packetRef}):null;
    const result=await driveGraphChain({root:rootId,maxSlices:max_steps-attempted,read,
     execute:async id=>{
      attempted++;
      const before=await read(id);
      if(!before.admitted||before.cancelled||before.waiting&&!before.returned&&!before.receipt)return {status:'deferred'};
      // Read-only admission of an already authorized, funded slice. The
      // worker verifies the reservation and owns settlement/reconciliation.
      // This callback must not create a new reservation that the adapter
      // might strand if readiness changes before execute.
      const binding=hashPayload({root_id:rootId,continuation_id:id,packet_ref:packetRef,
       input_digest:before.input_digest,event_ref:before.event_ref??null});
      if(!/^[a-f0-9]{64}$/.test(before.input_digest??''))throw Error('missing_graph_input_digest');
      const grant=await worker.admit({root_id:rootId,continuation_id:id,packet_ref:packetRef,binding,view:before});
      if(grant?.granted!==true||grant.binding!==binding||!ref(grant.authorization_ref)||!ref(grant.budget_reservation_ref))return {status:'deferred'};
      const fresh=await read(id);
      if(!fresh.admitted||fresh.cancelled||fresh.busy||fresh.settled&&fresh.receipt||String(fresh.version??1)!==String(before.version??1)||fresh.input_digest!==before.input_digest||fresh.event_ref!==before.event_ref||fresh.event_wait.status!==before.event_wait.status||fresh.event_wait.cursor!==before.event_wait.cursor)return {status:'deferred'};
      // No direct VM execution here. Existing scheduler/claim/budget recovery
      // must be supplied by the host. It must recheck inside its commit.
      return worker.execute({root_id:rootId,continuation_id:id,packet_ref:packetRef,binding,grant,view:fresh});
     }});
    findings.push({root_id:rootId,status:result.status,frontier:result.id,dispatch_attempts:result.dispatched,...(lifecycle?{lifecycle}: {})});
   }catch(error){findings.push({root_id:rootId,status:'needs_reconciliation',reason:error.message});}
  }
  return {ok:findings.every(f=>!['needs_reconciliation','invalid_graph_root'].includes(f.status)),status:'observed',dispatch_attempts:attempted,findings,root_overflow:unique.size>100};
 };
}
