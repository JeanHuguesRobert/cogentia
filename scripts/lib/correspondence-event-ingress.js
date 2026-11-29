// Source-owned bridge from the existing private Mail Artifact to a COP event.
// No mail retrieval, consent interpretation, authority grant or business write.
// The host MUST supply an independently admitted private evidence resolver;
// transport metadata alone (e.g. a Gmail thread match) is not that resolver.
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {validWorkEventCondition} from './work-commissioning-contract.js';
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9:._-]{1,255}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const instant=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const deny=reason=>({ok:false,reason,grants_authority:false});
export function createCorrespondenceEventIngress({store,resolvePrivateEvidence,clock=()=>new Date()}={}){
 if(store?.kind!=='sqlite'||typeof resolvePrivateEvidence!=='function')throw Error('trusted_correspondence_dependencies_required');
 return async function observe({packet_ref,occurrence_id}={}){
  if(!ref(packet_ref)||!packet_ref.startsWith('pkt-')||!ref(occurrence_id))return deny('invalid_reference');
  // Input supplies locators only. Resolver is installed by the trusted host,
  // reads existing proof, verifies source access and parses original bytes.
  let evidence;
  try{evidence=await resolvePrivateEvidence({packet_ref,occurrence_id})}catch{return deny('private_evidence_unavailable')}
  const {artifact:a,rawBytes,proposal:p,replyToMessageId,originVerified,sourceAuthorized}=evidence??{};
  if(sourceAuthorized!==true||originVerified!==true)return deny('source_or_origin_unverified');
  if(a?.schema_version!=='cogentia.mail-artifact.v1'||a.artifact_type!=='email_received'||
     a.occurrence_id!==occurrence_id||a.direction!=='inbound'||
     !['private','raw_private','restricted','do_not_publish'].includes(a.visibility)||
     a.transport?.stage!=='mailbox_stored'||a.transport?.status!=='stored'||
     !Buffer.isBuffer(rawBytes)||rawBytes.length===0||rawBytes.length>8*1024*1024||
     a.integrity?.algorithm!=='sha256'||!sha(a.integrity.raw_message_sha256)||!a.integrity.raw_message_ref)
   return deny('mail_artifact_incomplete');
  const digest=createHash('sha256').update(rawBytes).digest('hex');
  if(a.integrity.raw_message_sha256!==digest||a.artifact_id!=='urn:cogentia:mail:sha256:'+digest)
   return deny('mail_artifact_integrity_mismatch');
  // The existing artifact does not contain a trusted proposal match; that
  // association is resolved independently from the sent proposition and
  // the original message's parsed In-Reply-To, not supplied by the caller.
  if(!p||p.packet_ref!==packet_ref||!ref(p.proposal_ref)||!ref(p.version)||
     !validWorkEventCondition(p.event_condition)||p.event_condition.event_type!=='MailObserved'||
     !instant(p.sent_at)||!instant(a.observed_at)||!p.sent_message_id||
     replyToMessageId!==p.sent_message_id||typeof p.expected_sender!=='string'||
     a.header_from!==p.expected_sender||typeof p.expected_mailbox!=='string'||
     !Array.isArray(a.rcpt_to)||!a.rcpt_to.includes(p.expected_mailbox)||
     !ref(p.private_evidence_ref)||!p.private_evidence_ref.startsWith('priv:')||
     !ref(p.transport_ref)||!p.transport_ref.startsWith('priv:')||
     !/^sha256:[a-f0-9]{64}$/.test(p.plan_hash||'')||
     a.authentication?.dmarc!=='pass')
   return deny('correspondence_not_verified');
  const w=p.event_condition,now=clock().toISOString();
  if(Date.parse(a.observed_at)<Date.parse(p.sent_at)||Date.parse(a.observed_at)>Date.parse(now)||
     Date.parse(a.observed_at)>=Date.parse(w.review_at)||Date.parse(now)>=Date.parse(w.review_at))
   return deny('correspondence_outside_window');
  // Only opaque private aliases and content commitment cross into restricted
  // COP history. Never persist sender, raw headers, body, or a judgment.
  const payload={proposal_ref:p.proposal_ref,proposal_version:p.version,proof_ref:p.private_evidence_ref,
   transport_ref:p.transport_ref,artifact_sha256:digest,observed_at:a.observed_at,disposition:'requires_judgment'};
  const result=store.transaction(tx=>{
   const rows=tx.listTopic('packet:'+packet_ref),created=rows[0]?.payload;
   if(created?.access_context?.commissioning_evidence?.plan_hash!==p.plan_hash||
      hashPayload(created?.args?.request?.event_condition??null)!==hashPayload(w))
    throw Error('commissioned_condition_mismatch');
   const prior=tx.listTopic(w.source_topic).filter(e=>e.event_type==='MailObserved'&&e.correlation_id===w.correlation_id&&e.payload?.proposal_ref===p.proposal_ref&&e.payload?.proposal_version===p.version);
   const collision=prior.find(e=>e.payload.transport_ref===p.transport_ref&&e.payload.artifact_sha256!==digest);
   if(collision)throw Error('transport_evidence_conflict');
   const duplicate=prior.find(e=>e.payload.artifact_sha256===digest);
   if(duplicate)return {duplicate:true,event_ref:duplicate.event_id,cursor:duplicate.topic.seq};
   if(rows.some(e=>['cancel_requested','cancelled','failed','completed','claimed','input_received'].includes(e.payload?.phase)))
    throw Error('work_not_awaiting_observation');
   // No stale source cursor: all evidence for this exact reviewed condition
   // is committed in the same journal as the consumer's claim.
   const r=tx.append({topic_id:w.source_topic,event_type:w.event_type,correlation_id:w.correlation_id,
     recorded_at:now,visibility:'restricted',epistemic_status:'observed',actor_ref:'cop:correspondence-ingress',
     idempotency_key:'correspondence-observation:'+hashPayload({packet_ref,plan_hash:p.plan_hash,digest}),payload});
   if(!r.ok||r.event.topic.seq<=w.after_seq)throw Error('observation_not_after_cursor');
   return {duplicate:r.duplicate,event_ref:r.event.event_id,cursor:r.event.topic.seq};
  });
  return result.ok?{ok:true,...result.value,grants_authority:false}:deny(result.error);
 };
}
