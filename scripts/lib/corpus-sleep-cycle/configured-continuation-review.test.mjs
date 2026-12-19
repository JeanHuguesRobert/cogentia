import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {RATE_LIMIT_REVIEW,FRACTA2_NODE_REVIEW} from '../continuation-condition-review.js';
import {runConfiguredContinuationReview,observeFracta2Advertisement} from './configured-continuation-review.mjs';
import {runCorpusSleepCycle} from '../../run-corpus-sleep-cycle.js';
test('bounded local review projects fresh conditions without writes or leaking candidates to shared receipts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sleep-ctn-review-')),dbPath=join(dir,'state.sqlite'),statePath=join(dir,'rate.json');
 const repo=createContinuationSqliteRepository({registryRoot:dir,dbPath});
 try{
  const created_at=new Date(Date.now()-10000).toISOString();
  repo.save({id:'ctn_candidate',kind:'human_attention_request',status:'active',created_at,review_condition:RATE_LIMIT_REVIEW});
  repo.save({id:'ctn_dormant',kind:'task',status:'dormant',created_at,review_condition:{source_ref:'archive',field:'available',equals:true}});
  repo.save({id:'ctn_closed',kind:'human_attention_request',status:'cancelled',created_at,review_condition:RATE_LIMIT_REVIEW});
  repo.save({id:'ctn_none',kind:'task',status:'active',created_at});
  writeFileSync(statePath,JSON.stringify({tripped:false}));
  const opts={root:dir,dbPath,statePath,isIdle:()=>true};
  const report=runConfiguredContinuationReview(opts);
  assert.equal(report.status,'completed');assert.equal(report.checked,3);assert.equal(report.candidate_count,1);
  assert.deepEqual(report.counts,{review_candidate:1,unknown_or_stale:1,no_condition:1});
  assert.ok(!JSON.stringify(report).includes('ctn_candidate'));
  const detail=runConfiguredContinuationReview({...opts,includeCandidates:true});
  assert.equal(detail.candidates[0].id,'ctn_candidate');assert.equal(detail.candidates[0].may_execute,false);
  assert.equal(repo.inspect('ctn_candidate').revision,0);assert.equal(repo.load('ctn_candidate').status,'active');
  writeFileSync(statePath,JSON.stringify({tripped:true}));assert.equal(runConfiguredContinuationReview(opts).candidate_count,0);
  rmSync(statePath);assert.equal(runConfiguredContinuationReview(opts).counts.unknown_or_stale,2);
  assert.equal(runConfiguredContinuationReview({...opts,limit:1}).status,'PARTIAL');
  assert.equal(runConfiguredContinuationReview({...opts,isIdle:()=>false}).status,'deferred');
  assert.equal(runConfiguredContinuationReview({...opts,maxWallTimeMs:0}).status,'deferred');
  const missing=join(dir,'missing.sqlite');assert.equal(runConfiguredContinuationReview({...opts,dbPath:missing}).status,'failed');assert.equal(existsSync(missing),false);
 }finally{repo.close();rmSync(dir,{recursive:true,force:true});}
});
test('normal cycle includes review; targeted run does not run other missions; backfill does not include review',async()=>{
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY','COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_STANDING_MISSION_ENABLED','COGENTIA_INTERACTION_CONFIG'];const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const key of keys)delete process.env[key];let calls=0;
  const opts={json:true,force:true,noCopEvidence:true,skipRepoSync:true,skipConsolidation:true,continuationReviewRunner:async({includeCandidates})=>{calls++;return {status:'completed',candidate_count:0,detail_requested:!!includeCandidates}},candidateLearningHook:()=>({})};
  const normal=await runCorpusSleepCycle(opts);assert.equal(normal.phases.find(p=>p.name==='continuation_condition_review').evidence.detail_requested,false);
  const only=await runCorpusSleepCycle({...opts,continuationReviewOnly:true,candidateLearningHook:()=>assert.fail('unrelated mission')});assert.equal(only.mode,'continuation_review_only');assert.equal(only.phases.length,2);assert.equal(only.phases[1].evidence.detail_requested,true);
  process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY='1';
  const backfill=await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async()=>({status:'completed'})});assert.equal(backfill.mode,'embedding_backfill_only');assert.equal(calls,2);
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

test('configured registry routing review uses a fresh node advertisement, not a grant',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sleep-routing-review-')),localPath=join(dir,'local.sqlite'),registryDb=join(dir,'registry.sqlite'),blackboardPath=join(dir,'blackboard.json'),registryPath=join(dir,'.cogentia.json');
 const previous=process.env.COGENTIA_CONTINUATIONS_DB;
 const local=createContinuationSqliteRepository({registryRoot:dir,dbPath:localPath});
 const registry=createContinuationSqliteRepository({registryRoot:dir,dbPath:registryDb});
 try{
  process.env.COGENTIA_CONTINUATIONS_DB=registryDb;
  writeFileSync(registryPath,'{}');
  const created_at=new Date(Date.now()-600000).toISOString();
  local.save({id:'ctn_local',kind:'task',status:'active',created_at});
  registry.save({id:'ctn_routing',kind:'routing',status:'active',created_at,review_condition:FRACTA2_NODE_REVIEW});
  const base={artifactType:'cop/packet-attractor',id:'attractor:fracta2:operium-node',node:{resource_id:'resource://fracta2',trust_perimeter:'owner-operated'},matches:{capabilities:['operium.node.v1'],verbs:['node.status@v1']},availability:{status:'online',last_seen:new Date().toISOString(),ttl_seconds:300},transport:{endpoint_ref:'fixture'}};
  const write=a=>writeFileSync(blackboardPath,JSON.stringify({version:1,updated_at:new Date().toISOString(),attractors:{[a.id]:a},events:[]}));
  write(base);
  const opts={root:dir,dbPath:localPath,registryPath,blackboardPath,isIdle:()=>true,includeCandidates:true};
  const report=runConfiguredContinuationReview(opts);
  assert.equal(report.status,'completed');assert.equal(report.stores_checked,2);assert.equal(report.checked,2);assert.equal(report.candidate_count,1);
  assert.equal(report.candidates[0].id,'ctn_routing');assert.equal(report.candidates[0].may_execute,false);
  assert.equal(report.candidates[0].observed_at,base.availability.last_seen);
  assert.equal(registry.inspect('ctn_routing').revision,0);assert.equal(registry.load('ctn_routing').status,'active');
  assert.equal(runConfiguredContinuationReview({...opts,limit:1}).status,'PARTIAL');
  assert.equal(runConfiguredContinuationReview({...opts,includeCandidates:false}).candidates,undefined);
  write({...base,availability:{...base.availability,last_seen:new Date(Date.now()-120000).toISOString()}});
  assert.equal(runConfiguredContinuationReview(opts).candidate_count,0); // TTL may allow it, review freshness does not.
  write({...base,availability:{...base.availability,status:'offline'}});assert.equal(observeFracta2Advertisement({blackboardPath}),null);
  write({...base,node:{...base.node,resource_id:'resource://other'}});assert.equal(observeFracta2Advertisement({blackboardPath}),null);
  rmSync(blackboardPath);assert.equal(runConfiguredContinuationReview(opts).candidate_count,0);
 }finally{if(previous===undefined)delete process.env.COGENTIA_CONTINUATIONS_DB;else process.env.COGENTIA_CONTINUATIONS_DB=previous;local.close();registry.close();rmSync(dir,{recursive:true,force:true});}
});
