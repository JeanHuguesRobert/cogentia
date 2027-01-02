// Bridge a verified, reconciled public appearance into the existing COP trace
// vocabulary. The caller supplies its admitted store and actual authority;
// this adapter does not open a production journal or grant authority.
import {createHash} from 'node:crypto';
import {createObservedAppearance} from '../../../ubikia/src/publication/appearance-trace.js';
import {registerObservedAppearanceInCop} from '../../../ubikia/src/publication/cop-trace-adapter.js';
import {createExternalTraceRef,createTraceDescriptor,createTraceObservationEvent} from '../../../inseme/packages/cop-core/src/trace.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
const ref=x=>typeof x==='string'&&x.length>0&&x.length<=256;
const cop={createExternalTraceRef,createTraceDescriptor,createTraceObservationEvent};
const hex=/^[a-f0-9]{64}$/;
function sourceIdentity(e){
 const s=e?.source;
 if(e?.platform==='youtube'&&s?.kind==='facebook_snapshot'){
  if(!/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(?:pfbid[A-Za-z0-9]+|[0-9]+)$/.test(s.url||'')||!hex.test(s.sha256||''))return null;
  return {kind:s.kind,url:s.url,source_sha256:s.sha256};
 }
 if(e?.platform==='youtube'&&(!s||!s.repository||!s.path||!s.commit||!hex.test(s.source_sha256??s.sha256??'')))return null;
 if(!s)return null;
 return {repository:s.repository,path:s.path,commit:s.commit,source_sha256:s.source_sha256??s.sha256??null};
}
function youtubeMetadata(e){
 const v=e?.evidence,id=e?.platform_id;
 if(e?.platform!=='youtube'||! /^[A-Za-z0-9_-]{11}$/.test(id||'')||
    e.id!=='youtube:'+id||e.canonical_url!=='https://www.youtube.com/watch?v='+id||
    v?.type!=='youtube_bound_draft_and_public_oembed_atom'||v.remote_verification!=='confirmed'||
    v.video_id!==id||!/^UC[A-Za-z0-9_-]{22}$/.test(v.channel_id||'')||
    v.public_atom_feed!=='https://www.youtube.com/feeds/videos.xml?channel_id='+v.channel_id||
    v.public_oembed_http!==200||v.remote_media_hash_verified!==false||!hex.test(v.video_sha256||'')||
    !Number.isFinite(Date.parse(e.published_at))||!Number.isFinite(Date.parse(v.public_atom_published_at))||
    Date.parse(e.published_at)!==Date.parse(v.public_atom_published_at)||
    !Number.isFinite(Date.parse(v.bound_at))||Date.parse(v.bound_at)>Date.parse(e.published_at)||
    typeof e.title!=='string'||!e.title.trim())return null;
 return {video_id:id,channel_id:v.channel_id,title:e.title,
   published_at:new Date(e.published_at).toISOString(),visibility:e.visibility};
}
export function registerReconciledPublication({store,observation,receipt,topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher}={}){
 const e=observation?.entry,p=receipt?.entry;
 if(![topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher].every(ref)||
    typeof store?.transaction!=='function')throw Error('publication_trace_scope_required');
 if(observation?.status!=='verified'||e?.status!=='published'||e.visibility!=='public'||
    e.evidence?.remote_verification!=='confirmed'||p?.status!=='published'||p.visibility!=='public'||
    e.id!==p.id||e.canonical_url!==p.canonical_url||e.platform!==p.platform||
    !['substack','facebook','youtube'].includes(e.platform))throw Error('publication_reconciliation_required');
 const isVideo=e.platform==='youtube';
 const source=sourceIdentity(e),priorSource=sourceIdentity(p);
 if(!source||!priorSource||hashPayload(source)!==hashPayload(priorSource))
   throw Error('publication_reconciliation_required');
 const field=e.platform==='substack'?'published_html':'published_text';
 const digestField=e.platform==='substack'?'body_html_sha256':'published_text_sha256';
 let snapshot,digest,extra={};
 if(isVideo){
   const current=youtubeMetadata(e),previous=youtubeMetadata(p);
   if(!current||!previous||hashPayload(current)!==hashPayload(previous)||
      e.evidence.video_sha256!==p.evidence.video_sha256||e.evidence.bound_at!==p.evidence.bound_at)
      throw Error('publication_snapshot_conflict');
   snapshot=JSON.stringify(current);digest=sha(snapshot);
   // Hash only the public metadata snapshot; preserve the local artifact hash
   // as a separate linkage, never as proof of the transcoded media bytes.
   extra={snapshot_kind:'public_video_metadata',local_video_sha256:e.evidence.video_sha256,
     remote_media_hash_verified:false,bound_at:e.evidence.bound_at};
 }else{
   snapshot=e[field];digest=e.evidence[digestField];
   if(typeof snapshot!=='string'||!snapshot.trim()||sha(snapshot)!==digest||p.evidence?.[digestField]!==digest)
     throw Error('publication_snapshot_conflict');
 }
 const facts={id:e.id,locator:e.canonical_url,platform:e.platform,snapshot_sha256:digest,
   source,...extra,topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher};
 const key='ubikia:publication-observed:'+hashPayload({id:e.id,topic_id,correlation_id,observer_ref});
 const fingerprint=hashPayload(facts);
 const result=store.transaction(tx=>{
   const prior=tx.eventByIdempotency(key);
   if(prior){
     if(prior.meta?.publication_fingerprint!==fingerprint)throw Error('publication_trace_conflict');
     return {duplicate:true,event_ref:prior.event_id,trace_ref:prior.payload.trace_ref};
   }
   const observedAt=new Date(e.recorded_at).toISOString();
   const appearance=createObservedAppearance({id:e.id+':'+digest,platform:e.platform,
     kind:isVideo?'video_metadata':e.platform==='substack'?'article_html':'post',text_snapshot:snapshot,visibility:'public',
     observed_at:observedAt,observed_at_precision:'millisecond',observed_by:observer_ref,publisher,
     locator:{canonical_url:e.canonical_url,platform_id:e.platform_id}});
   const registration=registerObservedAppearanceInCop(appearance,{cop,registered_at:observedAt,observer_ref,topic_id,mandate_ref,principal_ref,logical_agent_ref});
   const event={...registration.observation_event,correlation_id,idempotency_key:key,
     meta:{publication_fingerprint:fingerprint,publication_id:e.id,snapshot_sha256:digest,source:facts.source,...extra}};
   const append=tx.append(event);
   if(!append.ok)throw Error(append.error);
   return {duplicate:false,event_ref:append.event.event_id,trace_ref:registration.trace_ref};
 });
 if(!result.ok)throw Error(result.error);
 return result.value;
}
