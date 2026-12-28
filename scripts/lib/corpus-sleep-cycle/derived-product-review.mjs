// First bounded consumer of #266: a public editorial trail, not a rewrite.
// Reuse Ubikia's installed, published checker and the Sleep Cycle queue.
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as yaml from 'js-yaml';
import {publishedRepos,pinPublishedCorpus,readPublishedFileAtRevision} from './published-corpus.js';
import {SleepCycleReviewQueue} from './review-queue.js';

const GUIDE='research/trails/carnets.md', GRAPH='publications/ledger/substack-navigation.json',
 CHECKER='cli/substack-navigation-audit.py', phase='derived_product_review';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const keys=['missing_from_guide','links_outside_registered_inventory','newly_registered','absent_from_current_inventory',
 'changed_since_review','new_observed_relations','previous_relations_not_currently_observed','not_observed_in_latest_scan'];
const wrapper='import json,sys\np=json.load(sys.stdin)\nns={"__name__":"sleep_cycle_checker"}\nexec(compile(p["checker"],"ubikia/cli/substack-navigation-audit.py","exec"),ns)\nprint(json.dumps(ns["check_guide"](p["guide"],p["navigation"],p["reviewed"])))\n';

export function derivedReviewSignal({report,guide,graph,revision,reviewedRevision,navigation,now=new Date()}){
 if(!report.review_required)return null;
 // Semantic dependency identity excludes timestamps, unrelated commits and
 // proposal bookkeeping. Preserve the actual pinned evidence in the signal.
 const current=JSON.parse(navigation);
 const posts=current.posts.map(p=>[p.id,p.url,p.title,p.published_at,p.body_sha256,p.coverage]).sort((a,b)=>a[0].localeCompare(b[0]));
 const identity=sha(JSON.stringify([sha(guide.bytes),reviewedRevision,posts,
  current.relations.filter(r=>r.status==='observed_public').map(r=>[r.from,r.to]).sort(),keys.map(k=>report[k])]));
 const ref=(path,item)=>({id:'ubikia/'+path,repo:'ubikia',path,title:path,revision,blob:item.blob,excerpt:''});
 return {id:'sig_derived_'+identity,signal_kind:'projection_drift',severity:'warning',uncertainty:0,confidence:1,
  method:'reviewed_navigation_dependency_change',finding:'Carnets trail: registered dependencies changed or coverage incomplete. Review relevance; no semantic obsolescence or rewrite asserted.',
  doc_a:ref(GUIDE,guide),doc_b:ref(GRAPH,graph),review_status:'pending_review',
  provenance:{timestamp:now.toISOString(),run_id:'derived-review:'+identity,audit_version:'cogentia.sleep_cycle.audit.v1',reviewed_revision:reviewedRevision},
  maintenance:{packet_ref:'https://github.com/JeanHuguesRobert/ubikia/issues/45',report,may_execute:false}};
}
export function runDerivedProductReview({root,registryPath,cacheRoot,cacheOnly=false,scope='all',view='public',
 maxWallTimeMs=6000,isIdle=()=>false,queueRoot,reportOnly=false,expectedSourceRevision,includeCandidate=false,requireConcurrent=false}={}){
 const started=Date.now(),deadline=started+Math.min(6000,maxWallTimeMs);
 const receipt=(status,code,extra={})=>({phase,status,code,scope:'registered_public_observations_only',elapsed_ms:Date.now()-started,...extra});
 const stop=()=>Date.now()>=deadline?'review_wall_budget_exhausted':!isIdle()?'foreground_or_system_demand':null;
 const guard=()=>{const r=stop();if(r)throw Object.assign(Error(r),{deferred:true});};
 if(!Number.isFinite(maxWallTimeMs)||maxWallTimeMs<=0)return receipt('deferred','review_wall_budget_exhausted');
 if(view!=='public'||!['all','ubikia'].includes(scope))return receipt('skipped','outside_public_pilot_scope');
 if(requireConcurrent&&(reportOnly||!(/^[a-f0-9]{40}$/.test(expectedSourceRevision||''))))return receipt('failed','published_admission_requires_revision');
 try{
  guard();
  const options={root,registryPath,view:'public',scope:'all',cacheRoot,cacheOnly};
  const admitted=publishedRepos(options).find(r=>r.name==='ubikia'&&r.remote==='https://github.com/JeanHuguesRobert/ubikia.git');
  if(!admitted)return receipt('skipped','ubikia_not_admitted');
  // Never run an audit script fetched into a cache. Only the installed local
  // checker, verified against the pinned published source, may execute.
  if(admitted.cache)return receipt('PARTIAL','local_checker_not_installed');
  const [pin]=pinPublishedCorpus({...options,scope:'ubikia',deadlineMs:deadline});
  if(expectedSourceRevision!==undefined&&(!/^[a-f0-9]{40}$/.test(expectedSourceRevision)||pin.revision!==expectedSourceRevision))
   return receipt('PARTIAL','published_source_revision_mismatch',{source_revision:pin.revision});

  const read=(path,rev=pin.revision,maxBytes=1024*1024)=>{
   guard();return readPublishedFileAtRevision(admitted,rev,path,{deadline,maxBytes});
  };
  const guide=read(GUIDE,undefined,128*1024);
  const meta=yaml.load(guide.bytes.toString('utf8').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]||'');
  if(meta?.visibility!=='public'||meta.document_role!=='trail'||meta.update_policy!=='UP-DERIVED-SOURCE-LOCKED'||
     !/^[a-f0-9]{40}$/.test(meta.reviewed_navigation_revision||''))return receipt('PARTIAL','guide_review_contract_unavailable');
  const reviewedRevision=meta.reviewed_navigation_revision;
  const graph=read(GRAPH),reviewed=read(GRAPH,reviewedRevision),checker=read(CHECKER,undefined,128*1024);
  const installedPath=join(admitted.path,CHECKER),st=statSync(installedPath);
  if(!st.isFile()||st.size>128*1024)return receipt('PARTIAL','local_checker_not_installed');
  const installed=readFileSync(installedPath);
  if(!installed.equals(checker.bytes))return receipt('PARTIAL','checker_source_not_converged');
  guard();
  const navigation=graph.bytes.toString('utf8');
  const result=spawnSync('python3',['-I','-B','-c',wrapper],{
   input:JSON.stringify({checker:installed.toString('utf8'),guide:guide.bytes.toString('utf8'),navigation:JSON.parse(navigation),reviewed:JSON.parse(reviewed.bytes.toString('utf8'))}),
   encoding:'utf8',timeout:Math.max(1,deadline-Date.now()),maxBuffer:256*1024});
  guard();
  if(result.status!==0||result.error)return receipt('PARTIAL','guide_check_unavailable');
  const report=JSON.parse(result.stdout);
  if(report.schema!=='ubikia.substack-guide-check/v1'||report.scope!=='registered_observations_only'||
     !keys.every(k=>Array.isArray(report[k]))||!Number.isSafeInteger(report.article_count)||!Number.isSafeInteger(report.linked_count)||
     typeof report.review_required!=='boolean'||report.review_required!==keys.some(k=>report[k].length>0))
   return receipt('failed','guide_check_receipt_invalid');
  const signal=derivedReviewSignal({report,guide,graph,revision:pin.revision,reviewedRevision,navigation});
  let added=0;
  if(signal&&!reportOnly){
   guard();
   added=new SleepCycleReviewQueue({root:queueRoot||root}).appendSignals([signal],{
    requireConcurrent,maxWaitMs:Math.max(0,Math.min(250,deadline-Date.now())),beforeWrite:guard}).added;
  }
  return receipt('completed',signal?'editorial_review_candidate':'no_registered_drift',{
   article_count:report.article_count,linked_count:report.linked_count,review_required:report.review_required,
   candidate_count:signal?1:0,new_review_queue_signals:added,report_only:reportOnly,
   candidate_id:signal?.id??null,...(includeCandidate&&signal?{candidate:signal}:{}),
   admission:reportOnly?'report_only':!signal?'not_needed':added?'admitted':'already_present',
   source_revision:pin.revision,reviewed_revision:reviewedRevision,guide_blob:guide.blob,graph_blob:graph.blob,
   changes:Object.fromEntries(keys.map(k=>[k,report[k].length]))});
 }catch(e){if(e.deferred||e.code==='AUDIT_DEADLINE')return receipt('deferred',e.deferred?e.message:'review_wall_budget_exhausted');
  if(e.code==='REVIEW_QUEUE_BUSY')return receipt('deferred','review_queue_busy');
  if(e.code==='REVIEW_QUEUE_LOCK_UNAVAILABLE')return receipt('PARTIAL','review_queue_lock_unavailable');
  return receipt('PARTIAL','published_guide_review_unavailable');}
}
