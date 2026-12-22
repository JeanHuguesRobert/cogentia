// A local checkpoint is private by default. Only an independently observed
// public quotation may be disclosed through the public-text mission surface.
import {openCpsArchive,offlineCpsWorkControl} from './cps-artifact-source.js';
const schema='cogentia.cps-public-context/v1';
const artifact=/^artifact:file:sha256:[a-f0-9]{64}$/;
function read(store,ref){if(!artifact.test(ref))throw Error('invalid_public_context_ref');const a=store.get(ref);if(!a)throw Error('public_context_artifact_missing');return JSON.parse(a.body.toString('utf8'));}
export function resolvePublicCpsContext(archive,packetRef){
  if(typeof packetRef!=='string'||!packetRef.startsWith('packet:https://github.com/'))throw Error('unsupported_packet_reference');
  const result=offlineCpsWorkControl(archive,{op:'resume',ref:packetRef.slice(7)});
  if(!result.ok||result.continuity!=='checkpoint_found'||!result.local_checkpoint)throw Error('local_checkpoint_unavailable_or_conflicting');
  const candidates=archive.listRefs().map(ref=>({ref,value:read(archive.refs,ref)})).filter(({value:v})=>v.schema===schema&&v.packet_ref===result.packet_ref&&v.checkpoint_ref===result.local_checkpoint);
  if(candidates.length!==1)throw Error('explicit_public_checkpoint_projection_required');
  const {ref,value:v}=candidates[0],source=read(archive.objects,v.public_source_ref);
  // The trusted local publisher retains an unauthenticated observation. This
  // is evidence of disclosure at observation time, not a provider signature.
  if(v.visibility!=='public'||source.schema!=='cogentia.public-github-comment-observation/v1'||source.access!=='unauthenticated'||!Number.isFinite(Date.parse(source.observed_at))||!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/\d+#issuecomment-\d+$/.test(source.comment?.html_url||'')||typeof source.comment?.body!=='string'||typeof v.excerpt!=='string'||!v.excerpt.trim()||v.excerpt.length>1600||!source.comment.body.includes(v.excerpt))throw Error('public_checkpoint_projection_invalid');
  return {text:v.excerpt,source_url:source.comment.html_url,checkpoint_ref:result.local_checkpoint,projection_ref:ref,public_source_ref:v.public_source_ref,provider_freshness:result.provider_freshness};
}
export async function hydratePublicCpsContext(packetRef){return resolvePublicCpsContext(await openCpsArchive(),packetRef);}
