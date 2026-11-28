/** Projection of existing funded COP work into an Operium one-shot wake.
 * The calendar is transport only. It carries neither an executable act
 * nor a credential; the canonical dispatcher owns claims and receipts.
 */
const KIND='cop.work.wake';
const fail=error=>({ok:false,delivered:false,error,grants_authority:false});
const refOk=r=>typeof r==='string'&&/^pkt-mcp-[0-9a-f-]{36}$/.test(r);
const nodeOk=r=>typeof r==='string'&&/^resource:\/\/[a-z0-9][a-z0-9-]{0,62}$/.test(r);
const idFor=r=>'work-wake:'+r;

export function projectCommissionedWake(dispatcher,packet_ref,node_id){
 if(!refOk(packet_ref)||!nodeOk(node_id))throw Error('invalid_work_wake_reference');
 const spec=dispatcher.describeWake(packet_ref);
 if(!spec||spec.packet_ref!==packet_ref)throw Error('funded_work_wake_unavailable');
 const id=idFor(packet_ref);
 return {id:'cop:wake:'+id,packet_type:'cop/node.wake.v1',payload:{
   schema:'cop/node.wake.v1',due_at:spec.not_before,deadline:spec.review_at,
   cadence:{kind:'once'},stop_condition:{type:'predicate',field:'delivered',equals:true},
   authorized:false,
   packet:{envelope:{packet_kind:KIND,transmission_mode:'copy',status:'active'},
     payload:{kind:KIND,id,packet_ref,target_node:node_id}},
 }};
}

/** Host composition only. Resolve actual current credentials externally;
 * never synthesize identity from stored work or trust a calendar flag.
 * No legacy daemon/CLI/stigmergic fallback, no second executor.
 */
export function createCommissionedWakeHandler({dispatcher,node_id,authorizationForWork,invoke}={}){
 if(!nodeOk(node_id)||typeof dispatcher?.wake!=='function'||
    typeof authorizationForWork!=='function'||typeof invoke!=='function')
   throw TypeError('trusted_work_wake_dependencies_required');
 return async obligation=>{
   const work=obligation?.config?.wake?.payload?.packet?.payload;
   if(obligation?.kind!==KIND||work?.kind!==KIND||!refOk(work.packet_ref)||
      obligation.id!==idFor(work.packet_ref)||work.id!==obligation.id||
      work.target_node!==node_id||obligation.target_node!==node_id)
     return fail('invalid_work_wake_projection');
   const auth=await authorizationForWork(work.packet_ref);
   if(!auth)return fail('work_wake_authority_unavailable');
   return dispatcher.wake({packet_ref:work.packet_ref,auth,
     invoke:(act,context)=>invoke(act,context,auth)});
 };
}
