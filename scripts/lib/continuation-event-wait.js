// Event readiness on the existing COP journal; not execution authority.
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const PROFILE='cogentia.continuation-event-wait/v1';
const ref=x=>typeof x==='string'&&x.length>0&&x.length<=256;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const topic=id=>'continuation:'+id;
const key=(id,version,phase)=>PROFILE+':'+hashPayload({id,version,phase});
export function validEventCondition(w){
 return w!==null&&typeof w==='object'&&ref(w.source_topic)&&ref(w.event_type)&&ref(w.correlation_id)&&Number.isSafeInteger(w.after_seq)&&w.after_seq>=0&&iso(w.review_at);
}
const valid=(w)=>ref(w?.continuation_id)&&ref(w.version)&&validEventCondition(w);
const fact=(w,phase,payload)=>({topic_id:topic(w.continuation_id),event_type:'cop.event/v1',actor_ref:'cop:event-wait-adapter',visibility:'restricted',epistemic_status:'observed',idempotency_key:key(w.continuation_id,w.version,phase),payload:{profile:PROFILE,phase,...payload}});
export function registerEventWait(store,wait){
 if(!valid(wait))throw Error('invalid_event_wait');
 return store.transaction(tx=>registerEventWaitWithinTransaction(tx,wait));
}
export function registerEventWaitWithinTransaction(tx,wait){
 if(!valid(wait))throw Error('invalid_event_wait');
 const w={continuation_id:wait.continuation_id,version:wait.version,source_topic:wait.source_topic,event_type:wait.event_type,correlation_id:wait.correlation_id,after_seq:wait.after_seq,review_at:wait.review_at};
  const prior=tx.eventByIdempotency(key(w.continuation_id,w.version,'registered'));
  if(prior){if(hashPayload(prior.payload.wait)!==hashPayload(w))throw Error('event_wait_conflict');return {duplicate:true};}
  const r=tx.append(fact(w,'registered',{wait:w}));if(!r.ok)throw Error(r.error);return {duplicate:false};
}
export function cancelEventWait(store,{continuation_id,version}){
 if(!ref(continuation_id)||!ref(version))throw Error('invalid_wait_ref');
 return store.transaction(tx=>{
  if(!tx.eventByIdempotency(key(continuation_id,version,'registered')))throw Error('unknown_event_wait');
  const r=tx.append(fact({continuation_id,version},'cancelled',{continuation_id,version}));if(!r.ok)throw Error(r.error);return {duplicate:!!r.duplicate};
 });
}
export function projectEventWait(store,continuation,now){
 if(!iso(now))throw Error('invalid_observation_time');
 const id=continuation.id||continuation.continuation_id,version=String(continuation.version??1);
 const r=store.eventByIdempotency(key(id,version,'registered'));
 if(!r)return {status:'unregistered'};
 const w=r.payload.wait;
 if(store.eventByIdempotency(key(id,version,'cancelled')))return {status:'cancelled'};
 return projectEventCondition(store,w,now);
}
// Shared predicate, no execution authority. Source adapter must commit the
// observation to the same canonical journal as the work's claim.
export function projectEventCondition(store,w,now){
 if(!validEventCondition(w)||!iso(now))throw Error('invalid_event_condition');
 if(Date.parse(now)>=Date.parse(w.review_at))return {status:'review_required'};
 const event=store.listTopic(w.source_topic).find(e=>e.topic.seq>w.after_seq&&e.event_type===w.event_type&&e.correlation_id===w.correlation_id&&Date.parse(e.time.recorded_at)<=Date.parse(now));
 return event?{status:'eligible',event_ref:event.event_id,cursor:event.topic.seq,source_topic:w.source_topic}:{status:'waiting'};
}
// Use the settled dispatch fact, not a later projection of an expired wait,
// to advance the cursor. No competing record of consumption is introduced.
export function consumedEventWait(store,continuation){
 const id=continuation.id||continuation.continuation_id,version=String(continuation.version??1);
 return store.listTopic(topic(id)).find(e=>e.payload?.profile==='cogentia.continuation-work-pull/v1'&&e.payload?.phase==='dispatch_settled'&&e.payload?.version===version)?.payload?.event_wait??null;
}
