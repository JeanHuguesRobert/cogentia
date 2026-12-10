/** Durable delivery of a pre-funded CPS assignment to its intended OAuth
 * reviewer. Internal supervisor registration; no new scheduler, issuer,
 * budget allocation, claim acquisition or browser action. Reuse the existing
 * continuation topic and inspect surface with explicit acceptance.
 */
import {createHash,timingSafeEqual} from 'node:crypto';
import {readAdmittedMcpOAuthContext} from './mcp-oauth-admission.js';
import {createOAuthCpsAssignmentPreparer,oauthCpsAssignmentId,oauthCpsReservationKey} from './oauth-cps-assignment.js';
import {inspectOAuthCpsAuthority} from './cogentia-mcp-oauth-result-host.js';
import {projectPacketCoordination} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';

const PROFILE='cogentia.oauth-cps-offer/v1';
const fields=['principal_ref','twin_root_ref','logical_agent_ref','client_ref','oauth_client_id'];
const text=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const offerKey=id=>'oauth-offer:'+id;
const same=(a,b)=>a&&b&&fields.every(k=>text(a[k])&&a[k]===b[k]);
const deny=()=>({ok:false,error:'oauth_offer_unavailable',grants_authority:false});
function parse(ref){
 const m=/^offer:(ctn_oauth_[a-f0-9]{32}):([a-f0-9]{64})$/.exec(ref||'');
 return m?{id:m[1],nonce:m[2]}:null;
}
function lookup(store,parsed,context,request=null){
 const row=store.eventByIdempotency(offerKey(parsed.id)),p=row?.payload;
 if(row?.topic?.id!=='continuation:'+parsed.id||p?.profile!==PROFILE||
    p.continuation_id!==parsed.id||!hex(p.wake_sha256)||
    !timingSafeEqual(Buffer.from(p.wake_sha256,'hex'),Buffer.from(sha(parsed.nonce),'hex'))||
    !same(p.reviewer,context)||!Number.isFinite(Date.parse(p.expires_at))||Date.parse(p.expires_at)<=Date.now()||
    (request&&hashPayload(request)!==hashPayload(p.request)))return null;
 return p;
}

export function createOAuthCpsOfferHost({store,verifyIssuer,channelPermission,freshAdmission}={}){
 const prepare=createOAuthCpsAssignmentPreparer({store,verifyIssuer,channelPermission,
   ...(freshAdmission?{freshAdmission}:{})});
 return {
  // Trusted supervisor provides a fresh random correlation nonce, not a
  // bearer credential. Persist only its hash, preserve it for exact replay.
  // Never send the actual audit question until OAuth admission succeeds.
  register({request,reviewer,wake_nonce,expires_at}={}){
   try{
    if(!request||!same(reviewer,reviewer)||reviewer.client_ref!=='client:'+request.provider||
       !hex(wake_nonce)||!hex(request.scope_sha256)||!text(request.question)||request.question.length>4500||
       !Number.isFinite(Date.parse(expires_at))||Date.parse(expires_at)<=Date.now()||
       Date.parse(expires_at)>Date.now()+3600000)return deny();
    const id=oauthCpsAssignmentId(request),packet='packet:'+id;
    const r={provider:request.provider,assignment_ref:request.assignment_ref,scope_sha256:request.scope_sha256,
      question:request.question,mandate_ref:request.mandate_ref,version_pin:request.version_pin,
      budget_id:request.budget_id,budget_reservation_id:request.budget_reservation_id};
    if(Object.entries(r).some(([k,x])=>k!=='question'&&!text(x)))return deny();
    const selected=Object.fromEntries(fields.map(k=>[k,reviewer[k]]));
    const base={profile:PROFILE,continuation_id:id,reviewer:selected,request:r,
      wake_sha256:sha(wake_nonce),expires_at};
    const result=store.transaction(tx=>{
     const prior=tx.eventByIdempotency(offerKey(id));
     if(tx.listTopic('continuation:'+id).some(e=>e.payload?.profile==='cop/continuation'||
        e.payload?.surface==='mcp'))throw Error('offer_already_assigned');
     const projection=projectPacketCoordination(tx.listTopic('packet-coordination:'+packet)
       .map(e=>e.payload?.packet_coordination_event).filter(Boolean));
     const claim=projection.active_claim;
     const reservation=tx.listTopic('execution-budget:'+r.budget_id).find(e=>
       e.event_type==='ExecutionBudgetReservation'&&
       e.payload?.reservation?.reservation_id===r.budget_reservation_id&&
       e.payload.reservation.idempotency_key===oauthCpsReservationKey(id));
     if(!claim||Date.parse(claim.expires_at)<Date.parse(expires_at)||!reservation||
       !resolveMandate(tx,r.mandate_ref)?.parent_mandate_ref)throw Error('offer_work_not_commissioned');
     const payload={...base,claim:{claim_id:claim.claim_id,epoch:claim.epoch,expected_generation:projection.generation}};
     if(prior&&hashPayload(prior.payload)!==hashPayload(payload))throw Error('offer_conflict');
     const control=inspectOAuthCpsAuthority(tx,{
       ...r,packet_ref:packet,channel:'mcp',claim:{claim_id:claim.claim_id,epoch:claim.epoch,expected_generation:projection.generation}
     },selected,{verifyIssuer,channelPermission});
     if(!control.channel_permitted||!control.mandate_valid||!control.budget_admitted||!control.claim_valid)
       throw Error('offer_authority_unavailable');
     if(!prior){
      const recorded=tx.append({topic_id:'continuation:'+id,event_type:'cop.event/v1',
        actor_id:'cop:oauth-cps-supervisor',subject_ref:'continuation:'+id,visibility:'restricted',
        epistemic_status:'declared',idempotency_key:offerKey(id),payload});
      if(!recorded.ok)throw Error('offer_append_failed');
     }
     return {ok:true,status:'offered_not_dispatched',duplicate:!!prior,
       offer_ref:'offer:'+id+':'+wake_nonce,continuation_id:id,provider:r.provider,grants_authority:false};
    });
    return result.ok?result.value:deny();
   }catch{return deny();}
  },
  async pickup({offer_ref,token,admission,env}={}){
   const parsed=parse(offer_ref),context=readAdmittedMcpOAuthContext(admission,token);
   if(!parsed||!context)return deny();
   const offer=lookup(store,parsed,context);
   if(!offer)return deny();
   const result=await prepare({token,admission,env,request:offer.request,
     checkOffer:(tx,fresh,r)=>{
       const current=lookup(tx,parsed,fresh,r);
       if(!current)return false;
       const projection=projectPacketCoordination(tx.listTopic('packet-coordination:packet:'+parsed.id)
         .map(e=>e.payload?.packet_coordination_event).filter(Boolean));
       return current.claim?.claim_id===projection.active_claim?.claim_id&&
         current.claim?.epoch===projection.active_claim?.epoch&&
         current.claim?.expected_generation===projection.generation;
     }});
   if(!result.ok)return deny();
   return {...result,question:offer.request.question,scope_sha256:offer.request.scope_sha256};
  }
 };
}
