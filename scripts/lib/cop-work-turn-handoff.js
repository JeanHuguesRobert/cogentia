/** A packet projection of the EXISTING commissioned work-turn capability.
 * Transport identity is not work identity, and a packet does not commission
 * work, issue a grant, reserve another allocation, or choose a return URL. */
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';

export const WORK_TURN_HANDOFF='cop.work.turn/v1';
export const isCanonicalWorkPacketRef=ref=>typeof ref==='string'&&/^pkt-mcp-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(ref);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const only=(value,keys)=>record(value)&&Object.keys(value).every(key=>keys.includes(key));
export const isWorkTurnHandoff=packet=>[packet?.envelope?.kind,packet?.envelope?.packetKind].includes(WORK_TURN_HANDOFF);
export const isHandoffYield=packet=>[packet?.envelope?.kind,packet?.envelope?.packetKind].some(k=>k==='john.yield.handoff'||k==='cop.work.turn.yield/v1');

export async function receiveWorkTurnHandoff(packet,{auth,execute,nodeId}={}){
 const fail=(status,error)=>({status,body:{ok:false,error,grants_authority:false}});
 const e=packet?.envelope,a=packet?.payload;
 if(!isResolvedCallerAuth(auth)||auth.reason!=='jhn_attested'||auth.auth!=='jhn'||auth.allowMutate!==true)
   return fail(403,'authenticated_work_turn_caller_required');
 // No caller-supplied authority, token, handler or outbound destination.
 // Use the existing semantic arguments unchanged; the canonical work
 // dispatcher validates the exact act and responsible agent independently.
 if(!only(packet,['envelope','payload'])||
    !only(e,['kind','packetKind','id','protocol'])||
    !isWorkTurnHandoff(packet)||
    [e.kind,e.packetKind].some(k=>k!==undefined&&k!==WORK_TURN_HANDOFF)||
    (e.protocol!==undefined&&e.protocol!=='cognitive_packet.v0')||
    typeof e.id!=='string'||!/^[A-Za-z0-9_.:-]{1,200}$/.test(e.id)||
    !only(a,['work_ref','work_turn','capability','arguments','wait_timeout_ms'])||
    !isCanonicalWorkPacketRef(a.work_ref)||!record(a.work_turn)||
    typeof a.work_turn.id!=='string'||!a.work_turn.id)
   return fail(400,'invalid_work_turn_handoff');
 if(typeof execute!=='function')return fail(503,'commissioned_work_runtime_not_enabled');
 let result;
 try{result=await execute(a,auth);}
 catch{return fail(409,'work_turn_outcome_requires_reconciliation');}
 // Only a canonical, matching turn receipt may produce a terminal Yield.
 // An unresolved or denied turn is NOT a completed handoff or a new act.
 const receipt=result?.turn_receipt;
 if(!receipt||receipt.turn?.id!==a.work_turn.id||receipt.turn?.kind!==a.work_turn.kind||
    result.packet_ref!==a.work_ref||receipt.packet_ref!==a.work_ref||
    typeof receipt.work_complete!=='boolean')
   return {status:409,body:{ok:false,status:result?.status==='pending'?'pending':'reconciliation_required',
     error:result?.error||'work_turn_receipt_unconfirmed',packet_id:e.id,
     work_ref:a.work_ref,turn_id:a.work_turn.id,grants_authority:false}};
 // A terminal transport turn is NOT closure, delivery to Ithaca or
 // assimilation of the underlying Cognitive Packet. Preserve the canonical
 // receipt's work_complete / packet_status without inferring any of them.
 const status=result.ok===true?'solved':'failed';
 return {status:200,body:{ok:result.ok===true,status,status_scope:'work_turn',packet_id:e.id,duplicate:result.duplicate===true,
   return_packet:{envelope:{id:'pkt-yield-'+e.id,packetKind:'cop.work.turn.yield/v1',status,status_scope:'work_turn',
     lineage:{upstream_packet_id:e.id,solved_by_node:nodeId||'local-node'}},
     yield:receipt},grants_authority:false}};
}
