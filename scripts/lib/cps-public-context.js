// A local checkpoint is private by default. Only an independently observed
// public quotation may be disclosed through the public-text mission surface.
import {openCpsArchive,offlineCpsWorkControl,resolveCpsArtifactSource} from './cps-artifact-source.js';
import {latestCpsCheckpoint} from './cps-work-control.js';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
const schema='cogentia.cps-public-context/v1';
const artifact=/^artifact:file:sha256:[a-f0-9]{64}$/;
function read(store,ref){if(!artifact.test(ref))throw Error('invalid_public_context_ref');const a=store.get(ref);if(!a)throw Error('public_context_artifact_missing');return JSON.parse(a.body.toString('utf8'));}
export function resolvePublicCpsContext(archive,packetRef,{pinned=null}={}){
  if(typeof packetRef!=='string'||!packetRef.startsWith('packet:https://github.com/'))throw Error('unsupported_packet_reference');
  // An existing exact commissioned mission can retain its historical public
  // context while another handler advances the shared Issue's checkpoint.
  // The trusted mission journal supplies these immutable references. Do not
  // promote this projection to the current Issue checkpoint.
  if(pinned!==null){
    const s=resolveCpsArtifactSource(archive,packetRef.slice(7));
    const checkpoint=s.chain.find(e=>e.ref===pinned.checkpoint_ref);
    if(!checkpoint||![pinned.projection_ref,pinned.public_source_ref].every(x=>artifact.test(x||'')))throw Error('commissioned_context_binding_invalid');
    const previous=read(archive.objects,checkpoint.value.source_observation),current=read(archive.objects,s.sourceRef);
    const omit=({comments,updated_at,...rest})=>rest;
    if(current.issue.state!=='open'||!isDeepStrictEqual(omit(previous.issue),omit(current.issue))||
       !Array.isArray(previous.comments)||!Array.isArray(current.comments)||current.comments.length<previous.comments.length||
       !isDeepStrictEqual(previous.comments,current.comments.slice(0,previous.comments.length)))throw Error('commissioned_context_source_changed');
    const projection=publicProjection(archive,s.target.url,checkpoint.ref);
    if(projection.projection_ref!==pinned.projection_ref||projection.public_source_ref!==pinned.public_source_ref)throw Error('commissioned_context_binding_invalid');
    return projection;
  }
  const result=offlineCpsWorkControl(archive,{op:'resume',ref:packetRef.slice(7)});
  if(!result.ok||result.continuity!=='checkpoint_found'||!result.local_checkpoint)throw Error('local_checkpoint_unavailable_or_conflicting');
  return publicProjection(archive,result.packet_ref,result.local_checkpoint,result.provider_freshness);
}
function publicProjection(archive,packet_ref,checkpoint_ref,provider_freshness='last_observed_only'){
  const candidates=archive.listRefs().map(ref=>({ref,value:read(archive.refs,ref)})).filter(({value:v})=>v.schema===schema&&v.packet_ref===packet_ref&&v.checkpoint_ref===checkpoint_ref);
  if(candidates.length!==1)throw Error('explicit_public_checkpoint_projection_required');
  const {ref,value:v}=candidates[0],source=read(archive.objects,v.public_source_ref);
  // The trusted local publisher retains an unauthenticated observation. This
  // is evidence of disclosure at observation time, not a provider signature.
  if(v.visibility!=='public'||source.schema!=='cogentia.public-github-comment-observation/v1'||source.access!=='unauthenticated'||!Number.isFinite(Date.parse(source.observed_at))||!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/\d+#issuecomment-\d+$/.test(source.comment?.html_url||'')||typeof source.comment?.body!=='string'||typeof v.excerpt!=='string'||!v.excerpt.trim()||v.excerpt.length>1600||!source.comment.body.includes(v.excerpt))throw Error('public_checkpoint_projection_invalid');
  return {text:v.excerpt,source_url:source.comment.html_url,checkpoint_ref,projection_ref:ref,public_source_ref:v.public_source_ref,provider_freshness};
}
export async function hydratePublicCpsContext(packetRef,opts){return resolvePublicCpsContext(await openCpsArchive(),packetRef,opts);}

/** Explicitly reconcile a reviewed append-only provider observation. This
 * preserves the semantic checkpoint and its already-public quotation; it
 * neither authorizes execution nor treats new comments as instructions.
 * Other kinds of source changes require a separate semantic reconciliation.
 */
export function reconcilePublicCpsBaseline(archive,{ref,expected_checkpoint,expected_source,public_projection,review,now=new Date()}={}){
  if(![expected_checkpoint,expected_source,public_projection].every(x=>artifact.test(x||''))||
     typeof review!=='string'||!review.trim()||review.length>4000)throw Error('explicit_cps_reconciliation_review_required');
  const s=resolveCpsArtifactSource(archive,ref);
  if(!s.stale||s.head?.ref!==expected_checkpoint||s.sourceRef!==expected_source)throw Error('cps_reconciliation_baseline_advanced');
  const previous=read(archive.objects,s.head.value.source_observation),current=read(archive.objects,s.sourceRef);
  const omit=({comments,updated_at,...rest})=>rest;
  if(!isDeepStrictEqual(omit(previous.issue),omit(current.issue))||current.issue.state!=='open'||
     !Array.isArray(previous.comments)||!Array.isArray(current.comments)||current.comments.length<previous.comments.length||
     !isDeepStrictEqual(previous.comments,current.comments.slice(0,previous.comments.length)))throw Error('cps_reconciliation_not_append_only');
  const checkpoint=x=>latestCpsCheckpoint({ref:s.target.url,issue:{comments:x.comments}});
  if(!isDeepStrictEqual(checkpoint(previous),checkpoint(current)))throw Error('cps_reconciliation_semantic_checkpoint_changed');
  const prior=publicProjection(archive,s.target.url,s.head.ref);
  if(prior.projection_ref!==public_projection)throw Error('cps_reconciliation_projection_advanced');
  const v={...s.head.value,source_observation:s.sourceRef,source_manifest:s.manifestRef,source_sweep:s.sweepRef,
    previous_checkpoint:s.head.ref,recorded_at:now.toISOString(),
    evidence_refs:[...new Set([...s.head.value.evidence_refs,s.head.value.source_observation,s.sourceRef])],
    reconciliation:{kind:'reviewed_append_only_provider_observation',previous_source:s.head.value.source_observation,
      prior_public_projection:public_projection,review:review.trim(),added_comments:current.comments.length-previous.comments.length}};
  const bytes=Buffer.from(JSON.stringify(v,null,2)+'\n');
  const checkpoint_ref='artifact:file:sha256:'+createHash('sha256').update(bytes).digest('hex');
  const projection={schema,packet_ref:s.target.url,checkpoint_ref,visibility:'public',public_source_ref:prior.public_source_ref,excerpt:prior.text};
  const projected=Buffer.from(JSON.stringify(projection,null,2)+'\n');
  // Re-read before committing. Projection first: an interrupted operation
  // can leave an unselected immutable projection, not an unprojected head.
  const latest=resolveCpsArtifactSource(archive,ref);
  if(latest.head?.ref!==s.head.ref||latest.sourceRef!==s.sourceRef)throw Error('cps_reconciliation_baseline_advanced');
  const p=archive.refs.put(projected);if(!archive.refs.get(p.artifact_ref)?.body.equals(projected))throw Error('cps_projection_readback_failed');
  const c=archive.refs.put(bytes);if(c.artifact_ref!==checkpoint_ref||!archive.refs.get(checkpoint_ref)?.body.equals(bytes))throw Error('cps_checkpoint_readback_failed');
  const result=resolvePublicCpsContext(archive,'packet:'+s.target.url);
  if(result.checkpoint_ref!==checkpoint_ref||result.projection_ref!==p.artifact_ref)throw Error('cps_reconciliation_readback_failed');
  return {ok:true,checkpoint_ref,projection_ref:p.artifact_ref,previous_checkpoint:s.head.ref,source_observation:s.sourceRef,
    added_comments:v.reconciliation.added_comments,authority_granted:false,execution_performed:false,github_mutation:false};
}
