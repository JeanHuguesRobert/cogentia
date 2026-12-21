// Composes the existing private COP artifact store, continuation repository,
// scoped gateway and Ubikia custody. No new scheduler or authorization issuer.
// The trusted runtime supplies actual, per-operation admissions and custody.
import {hashArtifactBody} from '../../../inseme/packages/cop-core/src/cop-event-artifacts.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {reconcileOwnCommentJournal} from '../../../ubikia/src/publication/appearance-journal.js';
import {ownCommentCompositionScope,registerOwnCommentWait,observeOwnCommentWait,verifyOwnCommentForReconciliation} from './own-comment-continuation.js';
import {callOwnCommentGesture,awaitOwnCommentGesture} from './facebook-comment-gesture.js';
import {projectEventWait} from './continuation-event-wait.js';
const profile='cogentia.own-comment-runtime/v1';
const capability='publication.reconcile-own-comment';
const handler='handler:own-comment-custody';
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const opaque=x=>typeof x==='string'&&/^priv:artifact:file:sha256:[a-f0-9]{64}$/.test(x);
const proofKey=id=>profile+':binding:'+id;
const status=(reason)=>({status:'waiting',reason});
export function createOwnCommentRuntime({store,repository,artifacts,openSession,authorize,custody,node='fracta2',clock=()=>new Date()}={}){
 if(typeof store?.transaction!=='function'||typeof repository?.load!=='function'||typeof repository?.save!=='function'||
    typeof repository?.list!=='function'||artifacts?.kind!=='fs_artifacts'||typeof openSession!=='function'||
    typeof authorize!=='function'||typeof custody?.read!=='function'||typeof custody?.append!=='function')
  throw Error('own_comment_runtime_not_configured');
 const now=()=>clock().toISOString();
 function put(kind,value){
  const body=JSON.stringify({profile,kind,value});
  const r=artifacts.put(body,{content_type:'application/json'});
  const ref='priv:'+r.artifact_ref;
  if(r.ok!==true||!opaque(ref)||r.payload_hash!==hashArtifactBody(body))throw Error('comment_artifact_write_unconfirmed');
  return ref;
 }
 function get(ref,kind){
  if(!opaque(ref))throw Error('comment_artifact_ref_invalid');
  const r=artifacts.get(ref.slice(5));
  if(!r||r.payload_hash!==hashArtifactBody(r.body)||r.payload_hash!=='sha256:'+ref.split(':').at(-1))
   throw Error('comment_artifact_integrity_conflict');
  const a=JSON.parse(r.body.toString('utf8'));
  if(a.profile!==profile||a.kind!==kind)throw Error('comment_artifact_kind_conflict');
  return a.value;
 }
 function own(c){return c?.kind===profile&&c.context?.profile===profile&&opaque(c.context.source_ref)&&c.version===1}
 function source(c){if(!own(c))throw Error('comment_continuation_scope_invalid');return get(c.context.source_ref,'composition')}
 function resolve(c){
  const base=source(c),p=store.eventByIdempotency(proofKey(c.id))?.payload;
  if(!p)return base;
  if(p.source_ref!==c.context.source_ref||!opaque(p.proof_ref))throw Error('comment_proof_conflict');
  const f=get(p.proof_ref,'gesture');
  return {...base,final_binding:{verified:true,request_id:f.ref,proof_ref:p.proof_ref,
    final_text:f.final_text,known_comment_url:f.known_comment_url,confirmed_at:f.observed_at}};
 }
 const withSession=async f=>{const s=await openSession();try{return await f(s)}finally{s.close?.()}};
 const admitted=async(scope)=>{const a=await authorize(scope);return a?.granted===true&&typeof a.authorization_ref==='string'&&a.authorization_ref?a:null};
 async function enroll({request,result,scope,review_at}={}){
  const s=ownCommentCompositionScope({request,result,scope}),at=now();
  if(!iso(review_at)||Date.parse(review_at)<=Date.parse(at)||Date.parse(review_at)-Date.parse(at)>1800000)
   throw Error('comment_review_window_invalid');
  const id='ctn_comment_'+hashPayload({request_id:s.request_id,target:s.target}).slice(7,45);
  const grant=await admitted({operation:'enroll',id,scope:s,review_at});
  if(!grant)return {status:'not_admitted'};
  let c=repository.load(id);
  if(c){
   if(!own(c)||hashPayload(source(c))!==hashPayload({request,result,scope,review_at}))throw Error('comment_enrollment_conflict');
  }else{
   const source_ref=put('composition',{request,result,scope,review_at});
   const registered=registerOwnCommentWait({store,id,version:'1',review_at,source_ref,request,result,scope});
   if(!registered.ok)throw Error('comment_wait_registration_failed');
   c={id,continuation_id:id,version:1,kind:profile,status:'active',created_at:at,
      resumeTo:'capability:'+capability,required_capabilities:[capability],context:{profile,source_ref}};
   repository.save(c);
  }
  if(projectEventWait(store,c,at).status!=='waiting')return {status:'already_observed',id};
  const ar=await withSession(session=>callOwnCommentGesture({session,plan:s.plan,target:s.target,request_id:s.request_id,review_at,operation:'arm',now:Date.parse(at)}));
  return {status:ar?.status==='armed'?'armed':'waiting',id,...(ar?.status==='armed'?{}:{reason:ar?.reason??'comment_arm_unconfirmed'})};
 }
 async function observe(c,{waitMs=0}={}){
  const base=source(c),s=ownCommentCompositionScope(base),at=now();
  const w=projectEventWait(store,c,at);
  if(w.status!=='waiting')return {status:w.status};
  const grant=await admitted({operation:'observe',id:c.id,scope:s,review_at:base.review_at});
  if(!grant)return {status:'not_admitted'};
  return withSession(async session=>{
   if(!store.eventByIdempotency(proofKey(c.id))){
    const f=await awaitOwnCommentGesture({session,plan:s.plan,target:s.target,request_id:s.request_id,review_at:base.review_at,waitMs});
    if(f?.status!=='candidate')return status(f?.reason??'comment_gesture_unconfirmed');
    const seen=now();
    if(f.ref!==s.request_id||f.method!=='same-editor-trusted-enter-new-own-comment'||typeof f.final_text!=='string'||!f.final_text.trim()||f.final_text.length>20000||
       typeof f.known_comment_url!=='string'||!iso(f.gesture_at)||!iso(f.observed_at)||
       Date.parse(f.gesture_at)<Date.parse(c.created_at)||Date.parse(f.observed_at)<Date.parse(f.gesture_at)||
       Date.parse(f.observed_at)>Date.parse(seen)||Date.parse(seen)>=Date.parse(base.review_at))
     return status('comment_gesture_receipt_invalid');
    const proof_ref=put('gesture',f);
    const saved=store.transaction(tx=>{
     const prior=tx.eventByIdempotency(proofKey(c.id));
     if(prior){if(prior.payload.proof_ref!==proof_ref)throw Error('comment_proof_conflict');return}
     if(projectEventWait(tx,c,seen).status!=='waiting')throw Error('comment_wait_changed');
     const r=tx.append({topic_id:'continuation:'+c.id,event_type:'cop.event/v1',visibility:'restricted',epistemic_status:'observed',
       idempotency_key:proofKey(c.id),actor_ref:'cop:publication-adapter',
       payload:{profile,source_ref:c.context.source_ref,proof_ref}});
     if(!r.ok)throw Error(r.error);
    });
    if(!saved.ok)throw Error(saved.error);
   }
   const observed=await observeOwnCommentWait({store,id:c.id,version:'1',session,now:now(),
     resolveEvidence:async ref=>{if(ref!==c.context.source_ref)throw Error('comment_source_mismatch');return resolve(c)},
     persistVerifiedObservation:async a=>put('verified-observation',a)});
   if(observed.status==='observed'){
    // A best-effort cleanup; the bounded page listener is already stopped and
    // expires autonomously. A failed cleanup is not a failed observation.
    try{await callOwnCommentGesture({session,plan:s.plan,target:s.target,request_id:s.request_id,review_at:base.review_at,operation:'dispose'})}catch{}
   }
   return observed;
  });
 }
 // Existing resident tick: inspect only own active continuations; one bounded
 // observation per entry. No registry of separate jobs or event scheduler.
 async function observePending({max_steps=3}={}){
  if(!Number.isSafeInteger(max_steps)||max_steps<1||max_steps>20)throw Error('comment_runtime_budget_invalid');
  const rows=repository.list().filter(c=>own(c)&&c.status==='active'&&projectEventWait(store,c,now()).status==='waiting').slice(0,max_steps);
  const findings=[];
  for(const c of rows){try{const r=await observe(c);findings.push({id:c.id,status:r.status,reason:r.reason??null})}
   catch{findings.push({id:c.id,status:'needs_reconciliation'})}}
  return {status:'observed',findings};
 }
 return {node,enroll,observe,observePending,
  handlers:async()=>[{id:handler,node,available:true,capabilities:[capability]}],
  admit:async({continuation:c,packet_ref,handler_id})=>{
   if(!own(c)||handler_id!==handler||packet_ref!=='continuation:'+c.id)return {granted:false};
   return await admitted({operation:'reconcile',id:c.id,event_ref:c.event_wait?.event_ref,scope:ownCommentCompositionScope(source(c))})??{granted:false};
  },
  handlerResolver:async(_cap,c,{admission}={})=>async()=>{
   if(!own(c)||!admission?.authorization_ref)throw Error('comment_effect_not_admitted');
   const verified=await verifyOwnCommentForReconciliation({store,id:c.id,version:'1',event_ref:c.event_wait?.event_ref,now:now(),
     resolveEvidence:async ref=>{if(ref!==c.context.source_ref)throw Error('comment_source_mismatch');return resolve(c)},
     loadVerifiedObservation:async ref=>get(ref,'verified-observation')});
   if(verified.status!=='verified')throw Error('comment_effect_observation_unconfirmed');
   // Exact effect authorization is rechecked immediately before the existing
   // writer, including visibility and integrity, never just routing readiness.
   const a=verified.observation.appearance;
   const grant=await admitted({operation:'append',id:c.id,event_ref:verified.event_ref,
     authorization_ref:admission.authorization_ref,visibility:a.visibility,integrity_sha256:a.integrity_sha256});
   if(!grant)throw Error('comment_custody_effect_not_admitted');
   const result=await reconcileOwnCommentJournal(verified.observation,custody,{write:true});
   if(!['reconciled','already_recorded'].includes(result.status))throw Error('comment_custody_conflict');
   const receipt_ref=put('custody-receipt',result);
   return {ok:true,receipt_ref,packet_status:'completed'};
  }};
}
