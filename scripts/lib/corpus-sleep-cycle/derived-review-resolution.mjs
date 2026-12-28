// First closed-loop pilot: verify the editorial handler's published effect,
// then record its terminal Judgment in the existing decisions log.
// No editor, Git writer, authority issuer or automatic Judgment here.
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import * as yaml from 'js-yaml';
import {publishedRepos,pinPublishedCorpus,readPublishedFileAtRevision} from './published-corpus.js';
import {runDerivedProductReview} from './derived-product-review.mjs';
import {SleepCycleReviewQueue} from './review-queue.js';
const GUIDE='research/trails/carnets.md',GRAPH='publications/ledger/substack-navigation.json';
const rev=/^[a-f0-9]{40}$/;
const id=/^sig_derived_[a-f0-9]{64}$/;
function guideParts(bytes){
 const t=bytes.toString('utf8'),m=t.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
 if(!m)throw Error('guide_frontmatter_missing');
 const meta=yaml.load(m[1]);
 if(meta?.visibility!=='public'||meta.document_role!=='trail'||meta.update_policy!=='UP-DERIVED-SOURCE-LOCKED'||
   !rev.test(meta.reviewed_navigation_revision||''))throw Error('guide_review_contract_unavailable');
 return {pin:meta.reviewed_navigation_revision,body:t.slice(m[0].length),
  withoutPin:t.replace(/^reviewed_navigation_revision:[^\r\n]*$/m,'reviewed_navigation_revision: <reviewed>')};
}
export function resolveDerivedReview({root,registryPath,queueRoot=root,signalId,expectedSourceRevision,outcome,reason,reviewer='operator',maxWallTimeMs=6000}={}){
 const deadline=Date.now()+Math.min(6000,maxWallTimeMs);
 const fail=(code,status='PARTIAL')=>({schema:'cogentia.derived-review-resolution/v1',status,code,signal_id:signalId,changed:false});
 if(!id.test(signalId||'')||!rev.test(expectedSourceRevision||'')||!['applied','maintained'].includes(outcome)||
   typeof reason!=='string'||!reason.trim()||reason.length>2000||typeof reviewer!=='string'||!reviewer.trim()||reviewer.length>128||
   !Number.isFinite(maxWallTimeMs)||maxWallTimeMs<=0)return fail('resolution_arguments_invalid','failed');
 try{
  // A resolution never creates a new queue just because a signal is absent.
  if(!existsSync(join(queueRoot,'.cogentia','sleep_cycle_review_queue.jsonl')))return fail('signal_not_found');
  const q=new SleepCycleReviewQueue({root:queueRoot}),signal=q.loadAllSignalsMap().get(signalId);
  if(!signal||signal.method!=='reviewed_navigation_dependency_change'||signal.doc_a?.repo!=='ubikia'||signal.doc_b?.repo!=='ubikia'||
    signal.doc_a?.path!==GUIDE||signal.doc_b?.path!==GRAPH||signal.doc_a?.revision!==signal.doc_b?.revision||
    !rev.test(signal.doc_b?.revision||'')||signal.maintenance?.packet_ref!=='https://github.com/JeanHuguesRobert/ubikia/issues/45')
    return fail('signal_not_found_or_not_supported');
  // Return the already recorded historical decision even if the published tip
  // has since advanced. This is receipt recovery, not a fresh effect claim.
  const prior=signal.review_decision?.derived_resolution;
  if(prior){
   if(prior.schema!=='cogentia.derived-review-resolution/v1'||prior.candidate_id!==signalId||
      prior.published_revision!==expectedSourceRevision||prior.outcome!==outcome||
      prior.reason!==reason.trim()||prior.reviewer!==reviewer.trim())return fail('derived_resolution_conflict');
   return {schema:prior.schema,status:'completed',code:'already_restituted',signal_id:signalId,changed:false,resolution:prior};
  }
  const options={root,registryPath,scope:'ubikia',view:'public'};
  const repo=publishedRepos(options).find(r=>r.name==='ubikia'&&r.remote==='https://github.com/JeanHuguesRobert/ubikia.git'&&!r.cache);
  if(!repo)return fail('ubikia_not_admitted');
  const assertCurrent=()=>{
   const [pin]=pinPublishedCorpus({...options,deadlineMs:deadline});
   if(pin.revision!==expectedSourceRevision)throw Error('published_source_revision_mismatch');
  };
  assertCurrent();
  const read=(revision,path)=>readPublishedFileAtRevision(repo,revision,path,{deadline,maxBytes:1024*1024});
  const oldGuide=read(signal.doc_a.revision,GUIDE),oldGraph=read(signal.doc_b.revision,GRAPH);
  const currentGuide=read(expectedSourceRevision,GUIDE),currentGraph=read(expectedSourceRevision,GRAPH);
  if(oldGuide.blob!==signal.doc_a.blob||oldGraph.blob!==signal.doc_b.blob)return fail('candidate_evidence_mismatch');
  if(currentGraph.blob!==oldGraph.blob)return fail('graph_changed_since_candidate');
  const before=guideParts(oldGuide.bytes),after=guideParts(currentGuide.bytes);
  if(before.pin!==signal.provenance?.reviewed_revision||after.pin!==signal.doc_b.revision)return fail('reviewed_frontier_not_published');
  if(outcome==='maintained'&&before.withoutPin!==after.withoutPin)return fail('maintained_requires_unchanged_guide');
  if(outcome==='applied'&&before.body===after.body)return fail('applied_requires_guide_change');
  const audit=runDerivedProductReview({root,registryPath,reportOnly:true,expectedSourceRevision,maxWallTimeMs:deadline-Date.now(),isIdle:()=>true});
  if(audit.status!=='completed'||audit.code!=='no_registered_drift'||audit.guide_blob!==currentGuide.blob||audit.graph_blob!==currentGraph.blob)
   return fail('published_effect_not_verified');
  const resolution={schema:'cogentia.derived-review-resolution/v1',outcome,reason:reason.trim(),reviewer:reviewer.trim(),
    packet_ref:signal.maintenance.packet_ref,candidate_id:signalId,reviewed_revision:after.pin,
    published_revision:expectedSourceRevision,previous_guide_blob:oldGuide.blob,guide_blob:currentGuide.blob,graph_blob:currentGraph.blob,
    verification:{code:audit.code,article_count:audit.article_count,linked_count:audit.linked_count}};
  const result=q.recordDerivedResolution(signalId,resolution,{beforeWrite:assertCurrent});
  return {schema:resolution.schema,status:'completed',code:result.changed?'judgment_restituted':'already_restituted',
    signal_id:signalId,changed:result.changed,resolution};
 }catch(e){
  if(e.code==='REVIEW_QUEUE_BUSY'||e.code==='AUDIT_DEADLINE')return fail('resolution_deferred','deferred');
  return fail(['published_source_revision_mismatch','derived_resolution_conflict','derived_resolution_not_pending'].includes(e.message)?e.message:'resolution_unavailable');
 }
}
