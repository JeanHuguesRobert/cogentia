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
export function registerReconciledPublication({store,observation,receipt,topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher}={}){
 const e=observation?.entry,p=receipt?.entry;
 if(![topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher].every(ref)||
    typeof store?.transaction!=='function')throw Error('publication_trace_scope_required');
 if(observation?.status!=='verified'||e?.status!=='published'||e.visibility!=='public'||
    e.evidence?.remote_verification!=='confirmed'||p?.status!=='published'||p.visibility!=='public'||
    e.id!==p.id||e.canonical_url!==p.canonical_url||e.platform!==p.platform||
    !['substack','facebook'].includes(e.platform)||
    !['repository','path','commit'].every(k=>p.source?.[k]===e.source?.[k])||
    (p.source?.source_sha256&&p.source.source_sha256!==e.source?.source_sha256))throw Error('publication_reconciliation_required');
 const field=e.platform==='substack'?'published_html':'published_text';
 const digestField=e.platform==='substack'?'body_html_sha256':'published_text_sha256';
 const snapshot=e[field],digest=e.evidence[digestField];
 if(typeof snapshot!=='string'||!snapshot.trim()||sha(snapshot)!==digest||p.evidence?.[digestField]!==digest)
   throw Error('publication_snapshot_conflict');
 const facts={id:e.id,locator:e.canonical_url,platform:e.platform,snapshot_sha256:digest,
   source:{repository:e.source.repository,path:e.source.path,commit:e.source.commit,source_sha256:e.source.source_sha256??null},
   topic_id,correlation_id,observer_ref,mandate_ref,principal_ref,logical_agent_ref,publisher};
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
     kind:e.platform==='substack'?'article_html':'post',text_snapshot:snapshot,visibility:'public',
     observed_at:observedAt,observed_at_precision:'millisecond',observed_by:observer_ref,publisher,
     locator:{canonical_url:e.canonical_url,platform_id:e.platform_id}});
   const registration=registerObservedAppearanceInCop(appearance,{cop,registered_at:observedAt,observer_ref,topic_id,mandate_ref,principal_ref,logical_agent_ref});
   const event={...registration.observation_event,correlation_id,idempotency_key:key,
     meta:{publication_fingerprint:fingerprint,publication_id:e.id,snapshot_sha256:digest,source:facts.source}};
   const append=tx.append(event);
   if(!append.ok)throw Error(append.error);
   return {duplicate:false,event_ref:append.event.event_id,trace_ref:registration.trace_ref};
 });
 if(!result.ok)throw Error(result.error);
 return result.value;
}
