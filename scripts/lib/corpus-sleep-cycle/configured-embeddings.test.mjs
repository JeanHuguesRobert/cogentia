import test from 'node:test';
import assert from 'node:assert/strict';
import {runConfiguredEmbeddings} from './configured-embeddings.mjs';

const enabled={COGENTIA_SLEEP_EMBEDDINGS_ENABLED:'1'};
const options={maxWallTimeMs:60000,isIdle:()=>true,hasDisk:()=>true,
 openRuntime:async()=>assert.fail('no admission runtime should open'),
 createRouter:async()=>assert.fail('no router should open')};

test('scheduled embedding is disabled by default, bounded and identity gated',async()=>{
 assert.equal((await runConfiguredEmbeddings({...options,env:{}})).status,'skipped');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled})).code,'sleep_embedding_service_identity_unconfigured');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,isIdle:()=>false})).code,'foreground_or_system_demand');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,hasDisk:()=>false})).code,'disk_headroom');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,maxWallTimeMs:1000})).code,'wall_time_budget_exhausted');
 assert.equal((await runConfiguredEmbeddings({...options,env:{...enabled,COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES:'999'}})).code,'invalid_embedding_configuration');
});

test('the existing Sleep Cycle reports a real configured phase failure, not a successful audit',async()=>{
 const {runCorpusSleepCycle}=await import('../../run-corpus-sleep-cycle.js');
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_JHN_MUTATE','COGENTIA_MCP_JHN_TOKEN','COGENTIA_INTERACTION_CONFIG'];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.COGENTIA_SLEEP_EMBEDDINGS_ENABLED='1';
  for(const key of keys.slice(1))delete process.env[key];
  const hook=async()=>({fixture:true});
  const result=await runCorpusSleepCycle({json:true,force:true,skipRepoSync:true,skipConsolidation:true,noCopEvidence:true,
   maxWallTimeMs:60000,thresholds:{max_load_15min:10000,min_free_mem_mb:0},
   candidateLearningHook:hook,regressionHook:hook,handlerSubstitutionHook:hook,assimilationHook:hook});
  const p=result.phases.find(x=>x.name==='public_embedding_fill');
  assert.equal(p.status,'failed');
  assert.equal(p.evidence.code,'sleep_embedding_service_identity_unconfigured');
  assert.equal(result.attention_required,true);
  assert.equal(result.status,'completed_partial');
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

test('backfill uses remote qualification without running other phases on an accelerated timer',async()=>{
 const {runCorpusSleepCycle}=await import('../../run-corpus-sleep-cycle.js');
 const key='COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY';
 const prior=process.env[key];process.env[key]='1';
 try{
  let calls=0;
  const opts={json:true,thresholds:{max_load_15min:-1},maxWallTimeMs:180000,
   remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async({maxWallTimeMs,isIdle})=>{
    calls++;assert.equal(maxWallTimeMs,110000);assert.equal(isIdle(),true);
    return {status:'completed',stored:128,complete_eligible:false};
   },candidateLearningHook:()=>assert.fail('local audit must not run')};
  const r=await runCorpusSleepCycle(opts);
  assert.equal(calls,1);assert.equal(r.availability.is_idle,false);assert.equal(r.mode,'embedding_backfill_only');
  assert.equal(r.phases.at(-1).evidence.stored,128);
  const blocked=await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:false})});
  assert.equal(blocked.status,'deferred');assert.equal(calls,1);
 }finally{if(prior===undefined)delete process.env[key];else process.env[key]=prior;}
});

test('remote qualification uses current pressure, unknown and foreground gates',async()=>{
 const {qualifyRemoteEmbeddingAvailability}=await import('../idle-qualification.js');
 const base={observe:()=>({state:'normal',available_bytes:2*1024**3,observed_at:'fixture'}),read:()=>'some avg10=15.00 avg60=20.00 avg300=10.00 total=1'};
 assert.equal(qualifyRemoteEmbeddingAvailability(base).is_idle,true);
 assert.equal(qualifyRemoteEmbeddingAvailability({...base,activeRequests:1}).is_idle,false);
 assert.equal(qualifyRemoteEmbeddingAvailability({...base,read:()=>''}).is_idle,false);
 assert.equal(qualifyRemoteEmbeddingAvailability({...base,read:()=>'some avg10=90 avg60=80 avg300=10 total=1'}).is_idle,false);
 assert.equal(qualifyRemoteEmbeddingAvailability({...base,observe:()=>({state:'urgent',available_bytes:2*1024**3})}).is_idle,false);
});

test('empty backfill returns completion without opening the standing runtime',async()=>{
 const env={...enabled,COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY:'1'};
 const r=await runConfiguredEmbeddings({...options,env,hasPending:async()=>false});
 assert.equal(r.complete_eligible,true);
 assert.equal(r.stored,0);
 assert.equal(r.code,'eligible_corpus_complete');
 const failed=await runConfiguredEmbeddings({...options,env,hasPending:async()=>{throw Error('fixture')}});
 assert.equal(failed.code,'embedding_backlog_unavailable');
});

test('exhausted standing budget defers without claiming completion; other denials fail',async()=>{
 const env={...enabled,COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'};
 const run=async error_class=>runConfiguredEmbeddings({...options,env,
  openRuntime:async()=>({enabled:true,extras:{missionAuthorityResolver:()=>{},resolveAdmittedRecipe:()=>{}},close(){}}),
  createRouter:async()=>({invoke:async()=>{throw Object.assign(Error(error_class),{error_class,trace:{authorization_id:null,provider_receipt:null,trace_id:'fixture'}})},stop(){}})});
 const r=await run('budget_exhausted');
 assert.equal(r.status,'deferred');assert.equal(r.code,'standing_budget_exhausted');assert.equal(r.complete_eligible,false);
 assert.equal((await run('authorization_missing')).status,'failed');
});

test('owner-enrolled event wake consumes only the existing bounded embedding phase',async()=>{
 const {runCorpusSleepCycle}=await import('../../run-corpus-sleep-cycle.js');
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_SLEEP_EMBEDDINGS_EVENT_WAKE_ENABLED'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const k of keys)process.env[k]='1';
  const r=await runCorpusSleepCycle({json:true,embeddingWake:true,maxWallTimeMs:180000,
   remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async({env,maxWallTimeMs})=>{
    assert.equal(env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY,'1');
    assert.equal(env.COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES,'8');
    assert.equal(env.COGENTIA_SLEEP_EMBEDDINGS_BATCH_SIZE,'128');
    assert.equal(maxWallTimeMs,110000);
    return {status:'completed',stored:128,complete_eligible:false};
   },candidateLearningHook:()=>assert.fail('unrelated audit')});
  assert.equal(r.mode,'embedding_event_wake');assert.equal(r.phases.at(-1).evidence.stored,128);
 }finally{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}}
});

test('typed early failures retain actual code and uncertainty, invalid receipts remain failures',async()=>{
 const env={...enabled,COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'};
 const run=(progress,overrides={})=>runConfiguredEmbeddings({...options,env,
  openRuntime:async()=>({enabled:true,extras:{missionAuthorityResolver:()=>{},resolveAdmittedRecipe:()=>{}},close(){}}),
  createRouter:async()=>({invoke:async()=>({ok:false,upstream_tool:'cloudflare.public-embedding',
   stdout:JSON.stringify(progress),trace:{trace_id:'fixture',verification:{accounting_complete:true}},...overrides}),stop(){}})});
 const historical={ok:false,outcome:'uncertain',code:'public_embedding_runtime_error'};
 const r=await run(historical);assert.equal(r.status,'failed');assert.equal(r.code,historical.code);
 assert.equal(r.effect_outcome,'uncertain');assert.equal(r.stored,undefined);
 const refused=await run({ok:false,outcome:'refused',code:'public_embedding_not_admitted'});
 assert.equal(refused.code,'public_embedding_not_admitted');assert.equal(refused.status,'failed');
 const partial=await run({...historical,stored:8,batches:[{ok:true,stored:8}],
  diagnostic:{phase:'persistence',exception_kind:'Error',error_code:'ERR_SQLITE_ERROR',sqlite_errcode:5,message:'secret fixture'},paused:'deadline'});
 assert.equal(partial.status,'failed');assert.equal(partial.code,historical.code);assert.equal(partial.stored,8);
 assert.deepEqual(partial.diagnostic,{phase:'persistence',exception_kind:'Error',error_code:'ERR_SQLITE_ERROR',sqlite_errcode:5});
 for(const value of [null,[],{}, {ok:false,stored:0,batches:[null]}])
  assert.equal((await run(value)).code,'embedding_receipt_invalid');
 assert.equal((await run(historical,{output_truncated:true})).code,'embedding_receipt_invalid');
 assert.equal((await run(historical,{upstream_tool:'ordinary'})).code,'embedding_receipt_invalid');
 assert.equal((await run(historical,{trace:{verification:{accounting_complete:false}}})).code,'embedding_cop_accounting_unconfirmed');
});
