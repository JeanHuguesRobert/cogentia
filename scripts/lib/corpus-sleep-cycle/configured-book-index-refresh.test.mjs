import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {runConfiguredBookIndexRefresh} from './configured-book-index-refresh.mjs';
import {runCorpusSleepCycle} from '../../run-corpus-sleep-cycle.js';

test('published refresh ignores dirty checkout, checks without writing, preserves previous generation on failure',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'book-index-sleep-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const repo=path.join(root,'cogentia'),cache=path.join(root,'cache'),registryPath=path.join(root,'.cogentia.json');
 fs.mkdirSync(repo);
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(rel,body)=>{const file=path.join(repo,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,body);};
 const publish=()=>{git('add','.');git('commit','-m','published fixture');git('update-ref','refs/remotes/origin/main',git('rev-parse','HEAD'));};
 const json=x=>JSON.stringify(x);
 const chapter='projects/sample/manuscript/01.md',publicText='---\nvisibility: public\ntitle: Chapter\n---\n';
 git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
 fs.writeFileSync(registryPath,json({repos:[{name:'cogentia',path:'cogentia',branch:'main',visibility:'public'}]}));
 put('research/indexing-scope.yml',json({schema:'living-book.index-refresh-scope/v0',visibility:'public',registries:['cogentia/research/concepts.md'],global_policy:'cogentia/research/indexing-keys.yml',books:['cogentia/projects/sample']}));
 put('research/concepts.md',publicText+'\n## Alpha Concept\n**Type:** concept\n**Names:**\n- AC\n');
 put('research/indexing-keys.yml',json({schema:'living-book.global-index-key-policy/v0',visibility:'public',add:[]}));
 put('projects/sample/living-book.yml',json({schema:'living-book/v1',book:{id:'sample',title:'Sample',canonical_host:'sample.example.com',language:'en'},institution:{publisher:'Fixture'},editorial:{book:true,magazine:false,site:true},projection:{selection:'selection.yml'}}));
 put('projects/sample/selection.yml',json({source_scope:'corpus-public',chapters:['manuscript/01.md']}));
 put(chapter,publicText+'Alpha Concept.\n');publish();
 const opts={root:repo,registryPath,indexCache:cache,isIdle:()=>true};
 const checked=runConfiguredBookIndexRefresh({...opts,reportOnly:true});
 assert.equal(checked.code,'index_cache_not_initialized');assert.equal(fs.existsSync(cache),false);
 const first=runConfiguredBookIndexRefresh(opts);assert.equal(first.code,'refreshed');
 assert.equal(runConfiguredBookIndexRefresh(opts).code,'unchanged');
 const pointer=()=>fs.readFileSync(path.join(cache,'current.json'),'utf8');
 const firstPointer=pointer();
 put(chapter,publicText+'AC. Beta Concept.\n');publish();
 put(chapter,publicText+'UNPUBLISHED DIRTY CONTENT\n');
 assert.equal(runConfiguredBookIndexRefresh({...opts,reportOnly:true}).code,'stale');assert.equal(pointer(),firstPointer);
 const second=runConfiguredBookIndexRefresh(opts);assert.equal(second.code,'refreshed');assert.notEqual(first.generation,second.generation);
 assert.match(fs.readFileSync(path.join(repo,chapter),'utf8'),/UNPUBLISHED DIRTY CONTENT/);
 const index=JSON.parse(fs.readFileSync(path.join(cache,second.generation,'sample/analytical-index.json'),'utf8'));
 assert.ok(index.entries.find(e=>e.label==='Alpha Concept').hits.some(h=>h.forms.includes('AC')));
 assert.ok(!JSON.stringify(index).includes('UNPUBLISHED DIRTY CONTENT'));
 const last=pointer();
 assert.equal(runConfiguredBookIndexRefresh({...opts,isIdle:()=>false}).status,'deferred');
 assert.equal(runConfiguredBookIndexRefresh({...opts,maxWallTimeMs:0}).status,'deferred');
 assert.equal(runConfiguredBookIndexRefresh({...opts,refreshEvidence:{failed:true,health:{blocked:[{repo:'cogentia'}]}}}).code,'published_refresh_failed');
 assert.equal(pointer(),last);
 // New published private text fails closed, without changing the last good pointer.
 put(chapter,'---\nvisibility: private\n---\nPrivate fixture.');publish();
 assert.equal(runConfiguredBookIndexRefresh(opts).status,'PARTIAL');assert.equal(pointer(),last);
});

test('ordinary cycle invokes index phase after synchronization boundary; targeted and embedding-only modes stay isolated',async()=>{
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY','COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_STANDING_MISSION_ENABLED','COGENTIA_INTERACTION_CONFIG','COGENTIA_REGISTRY'];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const k of keys)delete process.env[k];
  let calls=0;
  const opts={json:true,force:true,noCopEvidence:true,skipRepoSync:true,skipConsolidation:true,
    bookIndexRefreshRunner:async()=>{calls++;return {status:'completed',code:'unchanged'}},
    candidateLearningHook:()=>{assert.equal(calls,1);return {}}};
  const r=await runCorpusSleepCycle(opts);
  assert.ok(r.phases.findIndex(p=>p.name==='repo_sync')<r.phases.findIndex(p=>p.name==='book_index_refresh'));
  assert.ok(r.phases.findIndex(p=>p.name==='book_index_refresh')<r.phases.findIndex(p=>p.name==='candidate_learning'));
  const d=await runCorpusSleepCycle({...opts,bookIndexRefreshRunner:async()=>({status:'deferred',code:'foreground_or_system_demand'}),candidateLearningHook:()=>assert.fail('preempted')});
  assert.equal(d.status,'preempted');
  const f=await runCorpusSleepCycle({...opts,bookIndexRefreshRunner:async()=>({status:'PARTIAL',code:'published_refresh_failed'}),candidateLearningHook:()=>({})});
  assert.equal(f.attention_required,true);
  process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY='1';
  const e=await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async()=>({status:'completed'})});
  assert.equal(e.mode,'embedding_backfill_only');assert.equal(calls,1);
  const target=await runCorpusSleepCycle({...opts,bookIndexRefreshOnly:true,bookIndexCheck:true,
    bookIndexRefreshRunner:async o=>{assert.equal(o.reportOnly,true);return {status:'completed',code:'current'}},
    candidateLearningHook:()=>assert.fail('unrelated')});
  assert.equal(target.mode,'book_index_refresh_only');assert.equal(target.phases.length,2);
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});
