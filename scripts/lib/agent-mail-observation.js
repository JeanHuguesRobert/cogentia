import {createHash} from 'node:crypto';
import {mailJoinBinding,mailPacketReferences} from './agent-mail-references.js';

const digest=value=>createHash('sha256').update(value).digest('hex');
const validThread=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);

// Read-only projection of an existing join. Never treats a mail as proof of completion.
export function projectMailThread(store,thread){
  if(!validThread(thread))return null;
  const topic='mail:collection:jhn';
  const rows=store.listTopic(topic);
  const event=rows.find(e=>e.actor_ref==='agent:jhn'&&e.mandate_ref==='mandate:jhn:john-root'&&
    e.payload?.profile==='cop.mail-collection/v1'&&
    typeof e.payload.run==='string'&&/^[A-Za-z0-9._-]{1,70}$/.test(e.payload.run)&&
    mailPacketReferences(mailJoinBinding(e.payload.run)).thread===thread);
  if(!event)return null;
  const run=event.payload.run,binding=mailJoinBinding(run);
  const refs=mailPacketReferences(binding),receipt='read:'+run;
  const request=store.eventByIdempotency('request:'+run);
  if(!store.auditTopicCommitment(topic).ok||
     !store.auditTopicCommitment(binding.child_ref).ok||
     request?.topic?.id!==binding.child_ref||request.actor_ref!=='agent:jhn'||
     request.mandate_ref!=='mandate:jhn:john-root'||
     request.payload?.action!=='agent.mail.receive'||
     request.payload.expected!==digest(JSON.stringify({profile:'cop.mail-dispatch/v1',...refs,receipt})))
    throw Error('mail_thread_evidence_unverified');
  const result=store.eventByIdempotency(receipt);
  const checkpoint=store.eventByIdempotency('mail-inbox:'+digest(JSON.stringify([refs.route,receipt])));
  const recorded=result?.topic?.id===binding.child_ref&&result?.actor_ref==='agent:jhn'&&
    result.mandate_ref==='mandate:jhn:john-root'&&result?.payload?.profile==='cop.continuation-dispatch/v1'&&
    result?.payload?.phase==='handler_completed'&&result.payload.parent_packet_status==='completed'&&
    result.payload.digest===request.payload.expected&&checkpoint?.topic?.id===binding.child_ref&&
    checkpoint.actor_ref==='agent:jhn.subagent:worker'&&checkpoint.payload?.profile==='cop.mail-inbox/v1'&&
    checkpoint.payload.thread===refs.thread&&checkpoint.payload.route===refs.route&&
    checkpoint.payload.receipt===receipt&&checkpoint.payload.body_sha256===request.payload.expected&&
    [request.event_id,checkpoint.event_id].every(id=>result.parent_event_ids?.includes(id));
  const done=store.eventByIdempotency('done:'+run);
  const resumed=recorded&&done?.topic?.id===binding.parent_ref&&done?.actor_ref==='agent:jhn'&&
    done.mandate_ref==='mandate:jhn:john-root'&&done?.payload?.profile==='cop.mail-join/v1'&&
    done?.payload?.phase==='delivery_verified'&&done.payload.digest===result.payload.digest&&
    done.parent_event_ids?.includes(result.event_id)&&store.auditTopicCommitment(binding.parent_ref).ok;
  return {thread:refs.thread,route:refs.route,receipt,parent_ref:binding.parent_ref,
    child_ref:binding.child_ref,from:binding.from,to:binding.to,
    receipt_status:recorded?'recorded':'pending',join_status:resumed?'delivery_verified':'pending'};
}
