// Source adapter for an existing COP continuation, not a scheduler or grant.
// Trusted host supplies the original composition receipt and resolves durable
// private evidence. The caller must separately admit observation and effects.
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {registerEventWaitWithinTransaction,projectEventWait} from './continuation-event-wait.js';
import {classifyFacebookCompositionReceipt,classifyFacebookCompositionLifecycle} from './browser-rendered-composition.js';
import {validElementTarget} from './browser-element-target.js';
import {compileFacebookCommentObservation,inspectOwnFacebookComment} from './facebook-comment-observer.js';
import {createObservedAppearance} from '../../../ubikia/src/publication/appearance-trace.js';

const profile='cogentia.own-comment-continuation/v1';
const ref=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(x);
const privateRef=x=>ref(x)&&x.startsWith('priv:')&&x.length>5;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const sha=x=>createHash('sha256').update(x).digest('hex');
const key=(id,version,phase)=>profile+':'+hashPayload({id,version,phase});
const topic=(id,version)=>'publication:'+hashPayload({id,version});
const eventType='OwnCommentObserved';
export function ownCommentCompositionScope({request,result,scope}={}){
 const a=request?.input?.arguments,t=a?.element_target;
 if(request?.capability!=='browser.form.fill'||a?.semantic_role!=='facebook.comment-composer'||
    a.field_kind!=='contenteditable'||!ref(request.request_id)||!a.browser_instance_id||
    !validElementTarget(t,{tabId:a.tab_id,browserId:a.browser_instance_id})||
    request.execution_budget?.max_external_effects!==0||request.execution_budget?.max_internal_effects!==1||
    scope?.platform!=='facebook'||scope.parent_url!==a.expected_url||typeof a.text!=='string')
   throw Error('comment_composition_scope_invalid');
 // Reuse the canonical form receipt classifier, not a browser click.
 const classified=classifyFacebookCompositionReceipt({request,status:'prepared_not_dispatched',
    text_sha256:sha(a.text),size:{utf16_units:a.text.length}},result);
 if(classified.status!=='confirmed')throw Error('comment_composition_unconfirmed');
 const plan={platform:scope.platform,parent_url:scope.parent_url,publisher_url:scope.publisher_url,
    publisher:scope.publisher,observed_by:scope.observed_by,final_text:a.text};
 compileFacebookCommentObservation(plan);
 return {request_id:request.request_id,target:t,plan};
}
const fingerprint=s=>hashPayload(s);
export function registerOwnCommentWait({store,id,version,review_at,source_ref,request,result,scope}={}){
 if(!ref(id)||!ref(version)||!iso(review_at)||!privateRef(source_ref))throw Error('comment_wait_invalid');
 const s=ownCommentCompositionScope({request,result,scope});
 const w={continuation_id:id,version,source_topic:topic(id,version),event_type:eventType,
    correlation_id:s.request_id,after_seq:0,review_at};
 const payload={profile,phase:'composition_confirmed',source_ref,scope_sha256:fingerprint(s),wait:w};
 return store.transaction(tx=>{
  const prior=tx.eventByIdempotency(key(id,version,'composition'));
  if(prior&&hashPayload(prior.payload)!==hashPayload(payload))throw Error('comment_wait_conflict');
  if(!prior){
   const r=tx.append({topic_id:'continuation:'+id,event_type:'cop.event/v1',visibility:'restricted',
    epistemic_status:'observed',actor_ref:'cop:publication-adapter',idempotency_key:key(id,version,'composition'),payload});
   if(!r.ok)throw Error(r.error);
  }
  return registerEventWaitWithinTransaction(tx,w);
 });
}
// One bounded recheck, including on the unchanged page after a human gesture.
// A navigation/mutation notification may request this check, never prove it.
// resolveEvidence is installed by the trusted host; it must verify the
// original receipt and the author's final binding from existing private
// custody. A changed text, or an old identical comment, is not inferred.
export async function observeOwnCommentWait({store,id,version,session,resolveEvidence,persistVerifiedObservation,now=new Date().toISOString()}={}){
 if(!ref(id)||!ref(version)||!iso(now)||typeof resolveEvidence!=='function')throw Error('comment_observation_invalid');
 const prior=store.eventByIdempotency(key(id,version,'composition'));
 if(!prior)return {status:'waiting',reason:'composition_unregistered'};
 const p=prior.payload,w=p.wait;
 const ready=projectEventWait(store,{id,version},now);
 if(ready.status==='eligible'){
  const recorded=store.eventByIdempotency(key(id,version,'observed'));
  if(recorded?.event_id!==ready.event_ref)throw Error('comment_untrusted_source_event');
  return {status:'observed',duplicate:true,event_ref:ready.event_ref};
 }
 if(ready.status!=='waiting')return {status:ready.status};
 const verified=await readBoundObservation({p,w,session,resolveEvidence,now});
 if(verified.status!=='verified')return verified;
 const {payload}=verified;
 const lifecycle=classifyFacebookCompositionLifecycle({write_receipt:{status:'confirmed',ok:true,submitted:false,inserted_length:verified.observation?.appearance?.text_snapshot?.length ?? 0},publication_observation:{confirmed:true,permalink:verified.observation?.appearance?.locator?.canonical_url}});
 if(lifecycle.state!=='published')return {status:'waiting',reason:'publication_lifecycle_unconfirmed'};

 if(persistVerifiedObservation!==undefined){
  if(typeof persistVerifiedObservation!=='function')throw Error('comment_observation_custody_invalid');
  const observation_ref=await persistVerifiedObservation(verified.observation);
  if(!privateRef(observation_ref))throw Error('comment_observation_custody_unconfirmed');
  payload.observation_ref=observation_ref;
 }
 const r=store.transaction(tx=>{
   const existing=tx.eventByIdempotency(key(id,version,'observed'));
   if(existing){
     if(hashPayload({...existing.payload,observation_ref:null})!==hashPayload({...payload,observation_ref:null}))throw Error('comment_observation_conflict');
     return {status:'observed',duplicate:true,event_ref:existing.event_id};
   }
   if(projectEventWait(tx,{id,version},now).status!=='waiting')return {status:'waiting',reason:'wait_changed'};
   const appended=tx.append({topic_id:w.source_topic,event_type:w.event_type,correlation_id:w.correlation_id,
     recorded_at:now,visibility:'restricted',epistemic_status:'observed',actor_ref:'cop:publication-adapter',
     idempotency_key:key(id,version,'observed'),payload});
   if(!appended.ok)throw Error(appended.error);
   return {status:'observed',duplicate:false,event_ref:appended.event.event_id};
 });
 if(!r.ok)throw Error(r.error);
 return {...r.value,lifecycle:{state:'published',proof:'independent_publication_observation'}};
}

async function readBoundObservation({p,w,session,resolveEvidence,now}){
 const e=await resolveEvidence(p.source_ref);
 const s=ownCommentCompositionScope(e);
 if(fingerprint(s)!==p.scope_sha256)throw Error('comment_composition_conflict');
 const f=e.final_binding;
 if(f?.verified!==true||f.request_id!==s.request_id||!privateRef(f.proof_ref)||
    typeof f.final_text!=='string'||typeof f.known_comment_url!=='string'||
    !iso(f.confirmed_at)||Date.parse(f.confirmed_at)>Date.parse(now)||
    Date.parse(f.confirmed_at)>=Date.parse(w.review_at))
    return {status:'waiting',reason:'final_binding_unconfirmed'};
 // A verified, specific locator binds the final text to this gesture.
 // Do not use a historical same-text match as evidence for a new publication.
 const observation=await inspectOwnFacebookComment({session,browserId:s.target.browser_instance_id,
    tabId:s.target.tab_id,plan:{...s.plan,final_text:f.final_text,known_comment_url:f.known_comment_url}});
 if(observation.status!=='verified')return {status:'waiting',reason:observation.reason};
 const a=observation.appearance;
 const payload={profile,phase:'appearance_observed',proof_ref:f.proof_ref,
   scope_sha256:p.scope_sha256,appearance_sha256:appearanceCommitment(a)};
 return {status:'verified',observation,payload};
}

const appearanceCommitment=a=>hashPayload({id:a.id,locator:a.locator,
   text_sha256:a.text_snapshot_sha256,visibility:a.visibility,publisher:a.publisher});
// Consumer-side readback: validate the exact observed event and reconstruct the
// appearance from private evidence. The admitted handler, not this function,
// may invoke the existing Ubikia custody writer. No effect or grant here.
export async function verifyOwnCommentForReconciliation({store,id,version,event_ref,session,resolveEvidence,loadVerifiedObservation,now=new Date().toISOString()}={}){
 if(!ref(id)||!ref(version)||!ref(event_ref)||!iso(now)||typeof resolveEvidence!=='function')throw Error('comment_reconciliation_scope_invalid');
 const p=store.eventByIdempotency(key(id,version,'composition'))?.payload;
 const e=store.eventByIdempotency(key(id,version,'observed'));
 if(!p||e?.event_id!==event_ref||e.topic.id!==p.wait.source_topic||e.correlation_id!==p.wait.correlation_id)
   throw Error('comment_observation_event_mismatch');
 const ready=projectEventWait(store,{id,version},now);
 if(ready.status!=='eligible'||ready.event_ref!==event_ref)throw Error('comment_wait_not_eligible');
 if(e.payload.observation_ref){
  if(typeof loadVerifiedObservation!=='function')throw Error('comment_observation_custody_unavailable');
  const source=await resolveEvidence(p.source_ref),scope=ownCommentCompositionScope(source);
  if(fingerprint(scope)!==p.scope_sha256||source.final_binding?.proof_ref!==e.payload.proof_ref)
   throw Error('comment_observation_conflict');
  const observation=await loadVerifiedObservation(e.payload.observation_ref);
  const a=observation?.appearance;
  if(observation?.status!=='verified'||a?.kind!=='comment'||
     createObservedAppearance(a).integrity_sha256!==a.integrity_sha256||
     appearanceCommitment(a)!==e.payload.appearance_sha256||
     a.locator?.retrieval_locator!==scope.plan.parent_url||
     a.locator?.canonical_url!==source.final_binding.known_comment_url||
     a.text_snapshot.replace(/\s+/gu,' ').trim()!==source.final_binding.final_text.replace(/\s+/gu,' ').trim())
   throw Error('comment_observation_conflict');
  return {status:'verified',observation,event_ref};
 }
 const verified=await readBoundObservation({p,w:p.wait,session,resolveEvidence,now});
 if(verified.status!=='verified')return verified;
 if(hashPayload(verified.payload)!==hashPayload(e.payload))throw Error('comment_observation_conflict');
 return {status:'verified',observation:verified.observation,event_ref};
}
