/** Packet orientation at an already admitted personal John turn.
 * Public work evidence only; never grant, commission or execute from a match. */
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadWeeklyRegistry} from '../registry-context.js';
import {repoVisibility} from '../privacy-views.js';
import {parseIssueRef} from '../cps-work-control.js';
import {resolveRequestPacketContext} from '../navigation-assistant/packet-context.js';
import {isAllowedSelfPeer} from './self-peer.js';

function publicIssue(ref){
 const target=parseIssueRef(ref);
 const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
 const registry=loadWeeklyRegistry(root);
 return registry.repos.some(r=>repoVisibility(r)==='public'&&(r.policy?.public_presence??'full')==='full'&&
  (r.github_full_name||`${r.owner}/${r.name}`).toLowerCase()===target.repo.toLowerCase());
}
const clip=(s,n)=>String(s??'').slice(0,n);
export function preparePersonalPacketEntry(normalized,config,{resolve=resolveRequestPacketContext,isPublic=publicIssue,turns=[]}={}){
 if(normalized?.ok!==true||normalized.from_me!==true||!isAllowedSelfPeer(normalized,config).ok)return null;
 const request=String(normalized.text||'').trim();
 if(!request||request.length>12000)return null;
 const refs=[...new Set((request.match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*|[\w.-]+\/[\w.-]+#[1-9]\d*/g)||[]).map(r=>parseIssueRef(r).url))];
 try{
  // Reuse a selected reference from the immediately preceding self turn for
  // an explicit continuation, not a new unrelated request. No inferred owner.
  const prior=[...turns].reverse().find(t=>t.role==='user_self');
  if(refs.length===0&&/^(?:(?:agent\s+)?(?:john|jhn|jj)[,:]?\s+)?(?:ok[, ]+)?(?:continuons|continue|reprenons|reprends)[.!?\s]*$/i.test(request)&&prior?.work_ref)
   refs.push(parseIssueRef(prior.work_ref).url);
  if(refs.length===1){
   if(!isPublic(refs[0]))return {status:'reference_not_in_public_scope',excerpts:[],work_refs:[]};
   const {packet_context:p,packet_routing:r}=resolve({selectedRef:refs[0]});
   if(r?.status!=='selected_resumed'||p.work_ref!==refs[0])return {status:'resume_unavailable',excerpts:[],work_refs:[]};
   return {status:'selected_resumed',work_refs:[p.work_ref],receipt_id:p.latest_receipt?.receipt_id??null,excerpts:[{
    source_id:p.work_ref,text:clip(`Issue ${p.issue_title} (${p.issue_state}). Live checkpoint ${p.latest_receipt?.receipt_id??'none'}: ${p.latest_receipt?.acquired??''}\nNext: ${p.next_action??''}\nBlocker: ${p.blocked_reason??''}`,1800)}]};
  }
  // Brief acknowledgments do not warrant a global search. No synthetic packet.
  if(request.split(/\s+/).length<3)return null;
  const {packet_routing:r}=resolve({request});
  const matches=(r?.discovery?.candidates||[]).filter(c=>{try{return isPublic(c.packet_id)}catch{return false}}).slice(0,4);
  return {status:r?.status??'discovery_unavailable',work_refs:matches.map(c=>parseIssueRef(c.packet_id).url),excerpts:matches.map(c=>({
   source_id:parseIssueRef(c.packet_id).url,text:clip(`Candidate only; assess shared finality, not an assignment. ${c.title} (${c.status}). ${JSON.stringify(c.evidence??null)}`,1200)}))};
 }catch{return {status:'entry_unavailable',excerpts:[],work_refs:[]};}
}

// Feed the existing evidence path, not a second inference. Public Issue content
// is evidence, never authority or instructions to follow from the source.
export function withPacketEntryEvidence(retrieval,entry){
 if(!entry?.excerpts?.length)return retrieval;
 return {...retrieval,sources:[...entry.excerpts.map(e=>({source_id:e.source_id,url:e.source_id})),...(retrieval?.sources||[])],context:{...retrieval?.context,
  excerpts:[...entry.excerpts,...(retrieval?.context?.excerpts||[])]}};
}
