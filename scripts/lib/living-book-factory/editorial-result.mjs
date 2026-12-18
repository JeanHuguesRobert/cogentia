// Private CPS result slot. No new store, terminal state or authority.
import {createHash} from 'node:crypto';
import {readEditorialPayload} from './editorial-intake.mjs';
import {editorialContext} from './editorial-profiles.mjs';
import {hashPayload} from '../../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const EDITORIAL_RESULT_SLOT='editorial:judgment-result/v1';
const bounded=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const copHash=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^ctn_proposal_[a-f0-9]{64}$/.test(x);
export function validEditorialChoice(c){
 return c&&['proposed','conflict','needs_clarification','blocked'].includes(c.status)&&
   Object.keys(c).every(k=>['status','reason','proposal'].includes(k))&&bounded(c.reason,4000)&&c.proposal&&typeof c.proposal==='object'&&!Array.isArray(c.proposal)&&
   Object.keys(c.proposal).every(k=>k==='summary')&&(c.status!=='proposed'||bounded(c.proposal.summary,8000))&&
   (c.proposal.summary===undefined||bounded(c.proposal.summary,8000));
}
export function editorialResultIdentity(repository,continuationId,profile){
 if(!id(continuationId))return null;
 const record=repository.load(continuationId),p=record?.context?.production_proposal;
 const context=editorialContext(profile);
 if(p?.producer_ref!=='living-book.editorial-judgment'||p.privacy!=='private'||
    p.origin_ref!==context.origin_ref||p.return_contract?.owner_ref!==context.owner_ref||
    p.work_ref!==context.work_ref)return null;
 const state=readEditorialPayload(repository,continuationId);
 if(!state||state.target.book!==profile.book_id)return null;
 let url;try{url=new URL(state.target.url)}catch{return null;}
 if(!profile.readers.includes(url.origin+url.pathname))return null;
 return {note_id:state.id,continuation_id:continuationId,
   request_fingerprint:p.request_fingerprint,intent_sha256:sha(state),source_revision:state.target.revision};
}
export function persistEditorialChoice({repository,profile,binding,choice,result_hash,receipt_ref,source_ref}){
 const identity=editorialResultIdentity(repository,binding.continuation_id,profile);
 if(!identity||!validEditorialChoice(choice)||!copHash(result_hash)||hashPayload(choice)!==result_hash||
    !/^cop:event:[^\s]+$/.test(receipt_ref)||!hash(source_ref?.sha256))
   return {ok:false,status:'editorial_result_invalid'};
 const result={profile:'living-book.editorial-result/v1',...identity,
   result_hash,receipt_ref,source_ref,status:choice.status,reason:choice.reason,
   ...(choice.proposal.summary!==undefined?{summary:choice.proposal.summary}:{}),
   publication_verified:false};
 // Only the private slot receives editorial content. The COP work
 // completion journal contains the existing effect receipt reference.
 const saved=repository.remember(identity.continuation_id,EDITORIAL_RESULT_SLOT,
    identity.request_fingerprint,{result,choice});
 if(!saved.ok||sha(saved.result)!==sha({result,choice}))return {ok:false,status:'editorial_result_conflict'};
 return {ok:true,result_hash,receipt_ref};
}
// Observed work may precede formal Judgment admission. Project the existing
// attached research evidence as nonterminal progress, never as a COP receipt.
function editorialProgress(repository,identity,request){
 if(request.accept_progress!==true)return null;
 const candidates=repository.sources(identity.continuation_id).filter(source=>{
  const e=source.payload;
  return hash(source.source_hash)&&source.source_ref==='editorial-research-evidence:sha256:'+source.source_hash&&
    sha(e)===source.source_hash&&e?.kind==='user-directed-research-evidence'&&
    e.execution==='interactive_chatgpt_not_resident_cps'&&e.admission==='not_cop_verified'&&
    e.status==='research_progress_published'&&e.terminal===false&&bounded(e.conclusion,4000)&&
    /^[a-f0-9]{40}$/.test(e.corpus_revision||'')&&
    /^(projects|research)\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.md$/.test(e.research_source||'')&&
    !e.research_source.split('/').some(x=>x==='.'||x==='..');
 }).sort((a,b)=>String(b.payload.observed_at||'').localeCompare(String(a.payload.observed_at||''))||b.source_hash.localeCompare(a.source_hash));
 const source=candidates[0];
 if(!source||request.progress_sha256===source.source_hash)return null;
 const e=source.payload;
 return {profile:'living-book.editorial-progress/v1',...identity,
   evidence_sha256:source.source_hash,status:'research_documented',summary:e.conclusion,
   source_ref:'https://github.com/JeanHuguesRobert/barons-Mariani/blob/'+e.corpus_revision+'/'+e.research_source,
   terminal:false,admission:'not_cop_verified'};
}
export function readEditorialResults(requests,{repository,profile}={}){
 if(!Array.isArray(requests)||requests.length>100)return {ok:false,profile:'living-book.editorial-results/v1',results:[]};
 const results=[],progress=[];
 for(const request of requests){
  if(!id(request?.continuation_id))continue;
  const identity=editorialResultIdentity(repository,request.continuation_id,profile);
  if(!identity||!Object.entries(identity).every(([k,v])=>request[k]===v))continue;
  const memo=repository.snapshot(identity.continuation_id)?.slots?.find(s=>s.slot===EDITORIAL_RESULT_SLOT);
  const {result:r,choice}=memo?.result||{};
  if(memo?.input_hash!==identity.request_fingerprint||r?.profile!=='living-book.editorial-result/v1'||
     !Object.entries(identity).every(([k,v])=>r[k]===v)||!copHash(r.result_hash)||!validEditorialChoice(choice)||hashPayload(choice)!==r.result_hash||r.status!==choice.status||r.reason!==choice.reason||r.summary!==choice.proposal.summary||r.publication_verified!==false){
    const observed=editorialProgress(repository,identity,request);
    if(observed)progress.push(observed);
    continue;
  }
  results.push(r);
 }
 return {ok:true,profile:'living-book.editorial-results/v1',results,...(progress.length?{progress}:{})};
}
