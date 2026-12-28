import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {runDerivedProductReview} from './derived-product-review.mjs';
import {resolveDerivedReview} from './derived-review-resolution.mjs';
import {SleepCycleReviewQueue} from './review-queue.js';
import {runCorpusSleepCycle} from '../../run-corpus-sleep-cycle.js';

const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const guide='research/trails/carnets.md',graph='publications/ledger/substack-navigation.json',checker='cli/substack-navigation-audit.py';
const fixtureChecker=`def check_guide(guide,navigation,reviewed):
    old={x["id"]:x for x in reviewed["posts"]}
    new={x["id"]:x for x in navigation["posts"]}
    added=sorted(set(new)-set(old))
    missing=[i for i in new if new[i]["url"] not in guide]
    changed=[i for i in old if i in new and old[i]["body_sha256"]!=new[i]["body_sha256"]]
    return dict(schema="ubikia.substack-guide-check/v1",scope="registered_observations_only",article_count=len(new),linked_count=len(new)-len(missing),missing_from_guide=missing,links_outside_registered_inventory=[],newly_registered=added,absent_from_current_inventory=[],changed_since_review=changed,new_observed_relations=[],previous_relations_not_currently_observed=[],not_observed_in_latest_scan=[],review_required=bool(added or missing or changed))
`;
test('pinned public trail review uses the existing queue, stable across unrelated commits; never edits sources',t=>{
 const root=mkdtempSync(join(tmpdir(),'derived-sleep-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=join(root,'ubikia'),queueRoot=join(root,'state');mkdirSync(repo);mkdirSync(queueRoot);
 git(repo,'init','-b','main');git(repo,'config','user.name','Fixture');git(repo,'config','user.email','fixture@example.invalid');
 const put=(p,s)=>{mkdirSync(join(repo,p,'..'),{recursive:true});writeFileSync(join(repo,p),s)};
 const publish=()=>{git(repo,'add','.');git(repo,'commit','-m','published fixture');const rev=git(repo,'rev-parse','HEAD');git(repo,'update-ref','refs/remotes/origin/main',rev);return rev};
 const a={id:'substack:1',url:'https://jeanhugues.substack.com/p/a',title:'A',published_at:'2026-06-01',body_sha256:'a'.repeat(64),coverage:'observed_in_latest_scan'};
 const b={...a,id:'substack:2',url:'https://jeanhugues.substack.com/p/b',title:'B'};
 const data=posts=>JSON.stringify({posts,relations:[]});
 put(graph,data([a]));put(checker,fixtureChecker);const reviewed=publish();
 put(guide,'---\nvisibility: public\ndocument_role: trail\nupdate_policy: UP-DERIVED-SOURCE-LOCKED\nreviewed_navigation_revision: "'+reviewed+'"\n---\n[A]('+a.url+')\n');publish();
 const registryPath=join(root,'.cogentia.json');
 const registry=visibility=>writeFileSync(registryPath,JSON.stringify({repos:[{name:'cogentia',path:'.',branch:'main',visibility:'public'},{name:'ubikia',path:'ubikia',branch:'main',visibility}]}));
 registry('public');
 const opts={root,registryPath,queueRoot,isIdle:()=>true};
 const original=readFileSync(join(repo,guide),'utf8');
 assert.equal(runDerivedProductReview(opts).code,'no_registered_drift');
 assert.equal(existsSync(join(queueRoot,'.cogentia')),false);
 put(graph,data([a,b]));const changedRevision=publish();
 const immediate=runDerivedProductReview({...opts,reportOnly:true,includeCandidate:true,expectedSourceRevision:changedRevision});
 assert.equal(immediate.code,'editorial_review_candidate');assert.equal(immediate.candidate.id,immediate.candidate_id);
 assert.equal(immediate.new_review_queue_signals,0);assert.equal(existsSync(join(queueRoot,'.cogentia')),false);
 assert.equal(runDerivedProductReview({...opts,reportOnly:true,expectedSourceRevision:reviewed}).code,'published_source_revision_mismatch');
 const admitted=runDerivedProductReview({...opts,requireConcurrent:process.platform==='linux',expectedSourceRevision:changedRevision,includeCandidate:true});
 assert.equal(admitted.candidate_id,immediate.candidate_id);assert.equal(admitted.admission,'admitted');assert.equal(admitted.new_review_queue_signals,1);
 const result=runDerivedProductReview(opts);assert.equal(result.candidate_id,immediate.candidate_id);assert.equal(result.status,'completed');assert.equal(result.new_review_queue_signals,0);assert.equal(result.admission,'already_present');assert.equal(result.changes.missing_from_guide,1);
 assert.equal(runDerivedProductReview({...opts,requireConcurrent:true}).code,'published_admission_requires_revision');
 const queue=join(queueRoot,'.cogentia/sleep_cycle_review_queue.jsonl'),before=readFileSync(queue,'utf8');
 assert.equal(JSON.parse(before).maintenance.may_execute,false);
 assert.equal(runDerivedProductReview(opts).new_review_queue_signals,0);
 put('unrelated.md','Unrelated');publish();assert.equal(runDerivedProductReview(opts).new_review_queue_signals,0);
 assert.equal(readFileSync(queue,'utf8'),before);assert.equal(readFileSync(join(repo,guide),'utf8'),original);
 put(graph,data([{...a,body_sha256:'c'.repeat(64)},b]));publish();assert.equal(runDerivedProductReview({...opts,reportOnly:true}).new_review_queue_signals,0);
 assert.equal(readFileSync(queue,'utf8'),before);
 const later=runDerivedProductReview(opts);assert.equal(later.new_review_queue_signals,1);
 const laterRevision=git(repo,'rev-parse','HEAD');
 const foregroundReplay=runDerivedProductReview({...opts,expectedSourceRevision:laterRevision,requireConcurrent:process.platform==='linux'});
 assert.equal(foregroundReplay.candidate_id,later.candidate_id);assert.equal(foregroundReplay.admission,'already_present');assert.equal(foregroundReplay.new_review_queue_signals,0);
 assert.equal(runDerivedProductReview({...opts,isIdle:()=>false}).status,'deferred');
 assert.equal(runDerivedProductReview({...opts,maxWallTimeMs:0}).status,'deferred');
 if(process.platform==='linux'){
 const decision={root,registryPath,queueRoot,signalId:later.candidate_id,expectedSourceRevision:laterRevision,outcome:'applied',reason:'Add the missing article B to the trail',reviewer:'fixture-handler'};
 assert.equal(resolveDerivedReview(decision).code,'reviewed_frontier_not_published');
 assert.throws(()=>new SleepCycleReviewQueue({root:queueRoot}).recordReviewDecision(later.candidate_id,{decision:'accepted'}),/derived_resolution_requires_verified_effect/);
 // Publishing the pin without actually adding the missing article cannot close.
 put(guide,original.replace(reviewed,laterRevision));const incomplete=publish();
 assert.equal(resolveDerivedReview({...decision,expectedSourceRevision:incomplete,outcome:'maintained'}).code,'published_effect_not_verified');
 put(guide,original.replace(reviewed,laterRevision)+'[B]('+b.url+')\n');const appliedRevision=publish();
 const appliedOpts={...decision,expectedSourceRevision:appliedRevision};
 const resolved=resolveDerivedReview(appliedOpts);
 assert.equal(resolved.code,'judgment_restituted');assert.equal(resolved.resolution.outcome,'applied');
 const decisions=join(queueRoot,'.cogentia/sleep_cycle_review_decisions.jsonl'),appliedBytes=readFileSync(decisions,'utf8');
 assert.equal(resolveDerivedReview(appliedOpts).code,'already_restituted');
 assert.equal(readFileSync(decisions,'utf8'),appliedBytes);
 assert.equal(resolveDerivedReview({...appliedOpts,reason:'different reason'}).code,'derived_resolution_conflict');
 assert.equal(new SleepCycleReviewQueue({root:queueRoot}).listPending().some(x=>x.id===later.candidate_id),false);
 assert.equal(runDerivedProductReview(opts).code,'no_registered_drift');
 // A real content change can leave the thematic guide entirely pertinent.
 put(graph,data([{...a,body_sha256:'d'.repeat(64)},b]));const delta=publish();
 const candidate=runDerivedProductReview(opts);
 assert.equal(candidate.new_review_queue_signals,1);
 const existingGuide=readFileSync(join(repo,guide),'utf8');
 put(guide,existingGuide.replace(laterRevision,delta));const maintainedRevision=publish();
 const noop={...decision,signalId:candidate.candidate_id,expectedSourceRevision:maintainedRevision,outcome:'maintained',reason:'A changed article remains appropriately described; no editorial change'};
 assert.equal(resolveDerivedReview({...noop,outcome:'applied'}).code,'applied_requires_guide_change');
 const no=resolveDerivedReview(noop);assert.equal(no.code,'judgment_restituted');assert.equal(no.resolution.outcome,'maintained');
 const both=readFileSync(decisions,'utf8');assert.equal(resolveDerivedReview(noop).code,'already_restituted');assert.equal(readFileSync(decisions,'utf8'),both);
 assert.equal(runDerivedProductReview(opts).code,'no_registered_drift');
 assert.throws(()=>new SleepCycleReviewQueue({root:queueRoot}).recordReviewDecision(candidate.candidate_id,{decision:'rejected'}),/derived_resolution_requires_explicit_correction/);
 assert.equal(resolveDerivedReview(appliedOpts).code,'already_restituted');
 // An old candidate may not close against a newer graph.
 assert.equal(resolveDerivedReview({...decision,signalId:immediate.candidate_id,expectedSourceRevision:maintainedRevision}).code,'graph_changed_since_candidate');
 }

 put(checker,'raise Exception("unpublished")');assert.equal(runDerivedProductReview(opts).code,'checker_source_not_converged');
 registry('private');assert.equal(runDerivedProductReview(opts).code,'ubikia_not_admitted');
});
test('ordinary cycle consumes derived review after sync boundary; embedding-only excludes it',async()=>{
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY','COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_STANDING_MISSION_ENABLED','COGENTIA_INTERACTION_CONFIG','COGENTIA_REGISTRY'];const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const k of keys)delete process.env[k];
  let calls=0;
  const opts={json:true,force:true,noCopEvidence:true,skipRepoSync:true,skipConsolidation:true,
    derivedReviewRunner:async()=>{calls++;return {status:'completed',candidate_count:0}},
    candidateLearningHook:()=>{assert.equal(calls,1);return {}}};
  const r=await runCorpusSleepCycle(opts);
  assert.ok(r.phases.find(p=>p.name==='derived_product_review'));
  assert.ok(r.phases.findIndex(p=>p.name==='derived_product_review')<r.phases.findIndex(p=>p.name==='candidate_learning'));
  const d=await runCorpusSleepCycle({...opts,derivedReviewRunner:async()=>({status:'deferred',code:'foreground_or_system_demand'}),candidateLearningHook:()=>assert.fail('preempted')});assert.equal(d.status,'preempted');
  process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY='1';
  const e=await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async()=>({status:'completed'})});
  assert.equal(e.mode,'embedding_backfill_only');assert.equal(calls,1);
 const immediate=await runCorpusSleepCycle({...opts,derivedReviewOnly:true,expectedUbikiaRevision:'a'.repeat(40),
  derivedReviewRunner:async(o)=>{assert.equal(o.reportOnly,true);assert.equal(o.includeCandidate,true);assert.equal(o.expectedSourceRevision,'a'.repeat(40));return {status:'completed',candidate_id:'same'}},
  candidateLearningHook:()=>assert.fail('unrelated mission'),embeddingRunner:()=>assert.fail('embedding')});
 assert.equal(immediate.mode,'derived_review_only');assert.equal(immediate.phases.length,2);
 assert.ok(immediate.resource_usage.node_cpu_ms>=0);assert.ok(immediate.phases.every(p=>p.resource_interval.wall_ms>=0));
 assert.equal(immediate.phases[1].evidence.candidate_id,'same');
 const admitted=await runCorpusSleepCycle({...opts,derivedReviewOnly:true,admitDerivedReview:true,expectedUbikiaRevision:'a'.repeat(40),
  derivedReviewRunner:async(o)=>{assert.equal(o.reportOnly,false);assert.equal(o.requireConcurrent,true);assert.equal(o.includeCandidate,true);assert.equal(o.expectedSourceRevision,'a'.repeat(40));return {status:'completed',admission:'admitted',candidate_id:'same'}},
  candidateLearningHook:()=>assert.fail('unrelated mission'),embeddingRunner:()=>assert.fail('embedding')});
 assert.equal(admitted.phases[1].evidence.admission,'admitted');
 assert.equal((await runCorpusSleepCycle({...opts,derivedReviewOnly:true,admitDerivedReview:true,derivedReviewRunner:()=>assert.fail('no pin')})).reason,'published_admission_requires_revision');

 }finally{for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k]}}
});
