import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink,readFile} from 'node:fs/promises';
import {cleanSyncHealth,declaredSyncHealth,assessSleepCycleCompletion,sleepCycleCliExitCode} from './lib/repo-sync-health.js';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {syncExistingRoot} from './ops/git-sync-clean-repos.js';
const run=(cwd,...args)=>{
 const p=spawnSync('git',args,{cwd,encoding:'utf8'});
 if(p.status!==0)throw Error(p.stderr);
 return p.stdout.trim();
};
test('sync advances only a clean, non-diverged canonical checkout; never overwrites WIP',async()=>{
 const base=await mkdtemp(path.join(tmpdir(),'cogentia-sync-'));
 try {
  const origin=path.join(base,'remote.git'),source=path.join(base,'source'),root=path.join(base,'repos'),clean=path.join(root,'clean'),dirty=path.join(root,'dirty'),ahead=path.join(root,'ahead');
  await mkdir(root);
  run(base,'init','--bare',origin);
  run(base,'clone',origin,source);
  run(source,'config','user.name','Fixture');
  run(source,'config','user.email','fixture@example.invalid');
  run(source,'checkout','-b','main');
  await writeFile(path.join(source,'file.md'),'one\n');
  run(source,'add','file.md');run(source,'commit','-m','first');run(source,'push','-u','origin','main');
  for(const d of [clean,dirty,ahead]) {
    run(root,'clone','--branch','main',origin,d);
    run(d,'config','user.name','Fixture');run(d,'config','user.email','fixture@example.invalid');
  }
  await writeFile(path.join(dirty,'file.md'),'uncommitted WIP\n');
  await writeFile(path.join(ahead,'own.md'),'new local commit\n');
  run(ahead,'add','own.md');run(ahead,'commit','-m','wip: not published');
  await writeFile(path.join(source,'file.md'),'two\n');
  run(source,'add','file.md');run(source,'commit','-m','second');run(source,'push');
  // A symlinked checkout must not be silently skipped from a root-wide
  // freshness scan. This is the actual Fracta2 layout for two repos.
  await symlink(clean,path.join(root,'clean-alias'),'dir');
  const initial=run(clean,'rev-parse','HEAD');
  const dry=await syncExistingRoot(root);
  assert.equal(dry.results.find(x=>x.repo==='clean').status,'DRY_RUN');
  assert.equal(dry.results.find(x=>x.repo==='clean-alias').status,'DRY_RUN');
  assert.equal(run(clean,'rev-parse','HEAD'),initial);
  const applied=await syncExistingRoot(root,{apply:true});
  assert.equal(applied.results.find(x=>x.repo==='clean').status,'FAST_FORWARDED');
  assert.ok(['FAST_FORWARDED','CURRENT'].includes(
    applied.results.find(x=>x.repo==='clean-alias').status));
  assert.equal(applied.results.find(x=>x.repo==='dirty').status,'SKIP_DIRTY');
  assert.equal(applied.results.find(x=>x.repo==='dirty').fetch_status,'FETCHED');
  assert.equal(run(dirty,'rev-parse','refs/remotes/origin/main'),run(source,'rev-parse','HEAD'));
  assert.equal(applied.results.find(x=>x.repo==='ahead').status,'SKIP_DIVERGED');
  assert.equal(applied.health.status,'attention_required');
  assert.ok(applied.health.blocked.some(x=>x.repo==='dirty'&&x.status==='SKIP_DIRTY'));
  assert.ok(applied.health.blocked.some(x=>x.repo==='ahead'&&x.status==='SKIP_DIVERGED'));
  assert.ok(applied.health.blocked.every(x=>Object.keys(x).sort().join(',')==='ahead,behind,repo,status'));
  const receiptFile=path.join(base,'git-clean-sync-latest.json');
  const issued=spawnSync(process.execPath,['ops/git-sync-clean-repos.js',
    '--root',root,'--apply','--receipt',receiptFile,'--json'],{
    cwd:path.dirname(new URL(import.meta.url).pathname),encoding:'utf8'});
  assert.equal(issued.status,0,issued.stderr);
  const receipt=JSON.parse(await readFile(receiptFile,'utf8'));
  assert.equal(receipt.schema,'cogentia.repo_sync_receipt.v1');
  assert.equal(receipt.wip.schema,'wip.signals/v1');
  assert.equal(receipt.wip.repositories,3);
  assert.equal(receipt.wip.dirty_checkouts,1);
  assert.equal(receipt.wip.status,'review_needed');
  assert.equal(receipt.health.status,'attention_required');
  assert.ok(receipt.health.blocked.some(x=>x.repo==='dirty'));
  assert.match(receipt.checked_at,/^\d{4}-\d{2}-\d{2}T/);
  assert.doesNotMatch(JSON.stringify(receipt),/uncommitted WIP|fixture@example.invalid/);
  assert.equal(run(clean,'rev-parse','HEAD'),run(source,'rev-parse','HEAD'));
  assert.match(run(dirty,'status','--porcelain'), /file.md/);
  assert.equal(run(ahead,'log','-1','--format=%s'),'wip: not published');
  assert.equal((await syncExistingRoot(root,{apply:true})).results.find(x=>x.repo==='clean').status,'CURRENT');
 }finally {await rm(base,{recursive:true,force:true})}
});


test('health receipts distinguish blocked clean-sync states and redact raw Git errors',()=>{
  const summary=cleanSyncHealth([
    {repo:'clean',status:'CURRENT'},
    {repo:'work',status:'SKIP_DIRTY',error:'secret://never-store'},
    {repo:'broken',status:'ERROR',error:'private remote URL and token'},
    {repo:'fork',status:'SKIP_DIVERGED',ahead:3,behind:4},
  ]);
  assert.equal(summary.status,'attention_required');
  assert.equal(summary.blocked_count,3);
  assert.deepEqual(summary.blocked.map(x=>x.status),['SKIP_DIRTY','ERROR','SKIP_DIVERGED']);
  assert.doesNotMatch(JSON.stringify(summary),/secret|token|remote URL/);
  const sleep=declaredSyncHealth([
    {repo:'alpha',action:'synced',ok:true},
    {repo:'beta',action:'fetched_dirty_skip_pull',ok:true},
    {repo:'gamma',action:'pull_ff_only_failed',ok:false},
    {repo:'private',action:'skip_private',ok:true},
  ]);
  assert.equal(sleep.blocked_count,2);
  assert.deepEqual(sleep.blocked.map(x=>x.repo),['beta','gamma']);
});


test('Sleep Cycle completion and COP health expose real sync blocks without mistaking planned work for failure',()=>{
  const success=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'completed'}],
    repoSync:{status:'completed',evidence:{health:{status:'ok',blocked_count:0}}}
  });
  assert.equal(success.status,'completed');
  assert.equal(success.repo_sync_attention_required,false);
  const blocked=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'completed_with_blocks'},{name:'later_phase',status:'completed'}],
    repoSync:{status:'completed_with_blocks',evidence:{health:{status:'attention_required',blocked_count:10}}}
  });
  assert.equal(blocked.status,'completed_partial');
  assert.equal(blocked.repo_sync_attention_required,true);
  assert.equal(blocked.repo_sync_blocked_count,10);
  assert.equal(blocked.attention_required,true);
  const otherFailure=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'completed'},{name:'other',status:'failed'}],
    repoSync:{status:'completed',evidence:{health:{blocked_count:0}}}
  });
  assert.equal(otherFailure.repo_sync_attention_required,false);
  assert.equal(otherFailure.attention_required,true);
  const failure=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'failed'}],repoSync:{status:'failed',evidence:null}
  });
  assert.equal(failure.status,'completed_partial');
  assert.equal(failure.repo_sync_attention_required,true);
  const planned=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'completed'},{name:'future',status:'planned'}],
    repoSync:{status:'completed',evidence:{health:{blocked_count:0}}}
  });
  assert.equal(planned.status,'completed_partial');
  assert.equal(planned.repo_sync_attention_required,false);
  assert.equal(planned.attention_required,false);
  assert.equal(planned.planned_count,1);
  const carried=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'deferred_by_cadence'}],
    repoSync:{status:'deferred_by_cadence',evidence:{cached:true,checked_at:'2026-11-22T00:00:00Z',health:{
      status:'attention_required',blocked_count:10
    }}}
  });
  assert.equal(carried.status,'completed_partial');
  assert.equal(carried.repo_sync_attention_required,true);
  assert.equal(carried.repo_sync_blocked_count,10);
  const staleFailure=assessSleepCycleCompletion({
    phases:[{name:'repo_sync',status:'deferred_by_cadence'}],
    repoSync:{status:'deferred_by_cadence',evidence:{cached:true,last_status:'failed',health:{blocked_count:0}}}
  });
  assert.equal(staleFailure.repo_sync_attention_required,true);
  assert.equal(staleFailure.status,'completed_partial');
});


test('Only a fresh blocked sweep marks the oneshot service failed, cached attention remains visible',()=>{
 const attention={attention_required:true,repoSync:{status:'completed_with_blocks'},phases:[{name:'repo_sync',status:'completed_with_blocks'}]};
 assert.equal(sleepCycleCliExitCode(attention),1);
 const cached={...attention,repoSync:{status:'deferred_by_cadence'},phases:[{name:'repo_sync',status:'deferred_by_cadence'}]};
 assert.equal(sleepCycleCliExitCode(cached),0);
 assert.equal(sleepCycleCliExitCode({...cached,phases:[...cached.phases,{name:'other',status:'failed'}]}),1);
 assert.equal(sleepCycleCliExitCode({attention_required:false,repoSync:{status:'completed'},phases:[]}),0);
});

test('checkout sync can preserve the endpoint across published fast-forward',async()=>{
 const {syncExistingRepo}=await import('./ops/git-sync-clean-repos.js');
 const {preservesEndpoint}=await import('./ops/reconcile-navigation-checkout.mjs');
 const base=await mkdtemp(path.join(tmpdir(),'extension-checkout-'));
 try{
  const origin=path.join(base,'origin.git'),source=path.join(base,'source'),local=path.join(base,'local');
  run(base,'init','--bare',origin);run(base,'clone',origin,source);
  run(source,'config','user.name','Fixture');run(source,'config','user.email','fixture@example.invalid');run(source,'checkout','-b','main');
  await mkdir(path.join(source,'browser-extension'));
  const endpoint=path.join(source,'browser-extension','endpoint.json');
  await writeFile(endpoint,'owner configuration');
  await writeFile(path.join(source,'manifest'),'1');
  run(source,'add','.');run(source,'commit','-m','baseline');run(source,'push','-u','origin','main');
  run(base,'clone','-b','main',origin,local);
  await writeFile(path.join(source,'manifest'),'2');run(source,'add','.');run(source,'commit','-m','new runtime');run(source,'push');
  const sync=()=>syncExistingRepo(local,{apply:true,beforeMerge:preservesEndpoint});
  assert.equal(sync().status,'FAST_FORWARDED');
  assert.equal(await readFile(path.join(local,'manifest'),'utf8'),'2');
  await writeFile(endpoint,'changed config');run(source,'add','.');run(source,'commit','-m','endpoint change');run(source,'push');
  assert.equal(sync().status,'SKIP_PROTECTED_PATH_CHANGED');
  assert.equal(await readFile(path.join(local,'browser-extension','endpoint.json'),'utf8'),'owner configuration');
 }finally{await rm(base,{recursive:true,force:true});}
});


test('fetch-only preserves WIP and deleted remote refs; includes .github, other branches and tags',async()=>{
 const base=await mkdtemp(path.join(tmpdir(),'cogentia-fetch-'));
 try {
  const origin=path.join(base,'origin.git'),source=path.join(base,'source'),root=path.join(base,'repos'),local=path.join(root,'.github');
  await mkdir(root);
  run(base,'init','--bare',origin);run(base,'clone',origin,source);
  run(source,'config','user.name','Fixture');run(source,'config','user.email','fixture@example.invalid');
  run(source,'checkout','-b','main');await writeFile(path.join(source,'file.md'),'initial');
  run(source,'add','file.md');run(source,'commit','-m','initial');run(source,'push','-u','origin','main');
  run(root,'clone','-b','main',origin,local);run(local,'checkout','-b','local-work');
  await writeFile(path.join(local,'file.md'),'WIP');
  const head=run(local,'rev-parse','HEAD'),status=run(local,'status','--porcelain');
  await writeFile(path.join(source,'file.md'),'next');run(source,'add','file.md');run(source,'commit','-m','next');
  run(source,'branch','other');run(source,'tag','v1');run(source,'push','origin','main','other','v1');
  const expected=run(source,'rev-parse','HEAD');
  assert.equal((await syncExistingRoot(root,{fetchOnly:true})).summary.DRY_RUN,1);
  assert.notEqual(run(local,'rev-parse','refs/remotes/origin/main'),expected);
  const r=await syncExistingRoot(root,{apply:true,fetchOnly:true});
  assert.equal(r.summary.FETCHED,1);assert.equal(r.replication.fetched,1);assert.equal(r.health.status,'ok');
  assert.equal(run(local,'rev-parse','refs/remotes/origin/main'),expected);
  assert.equal(run(local,'rev-parse','refs/remotes/origin/other'),expected);assert.equal(run(local,'rev-parse','refs/tags/v1'),expected);
  // Upstream rewrite: retain the old object before accepting the new tracking tip.
  run(source,'branch','-f','other',head);run(source,'push','--force','origin','other');
  const rewrite=await syncExistingRoot(root,{apply:true,fetchOnly:true});
  assert.equal(rewrite.summary.FETCHED,1);
  assert.ok(rewrite.replication.repos[0].retained_tips>=1);
  assert.equal(run(local,'rev-parse','refs/remotes/origin/other'),head);
  assert.equal(run(local,'rev-parse','refs/cognitive-backup/retained/'+expected),expected);
  run(local,'config','fetch.prune','true');run(local,'config','fetch.pruneTags','true');
  run(source,'push','origin','--delete','other','v1');
  assert.equal((await syncExistingRoot(root,{apply:true,fetchOnly:true})).summary.FETCHED,1);
  assert.equal(run(local,'rev-parse','refs/remotes/origin/other'),head);assert.equal(run(local,'rev-parse','refs/tags/v1'),expected);
  assert.equal(run(local,'rev-parse','HEAD'),head);assert.equal(run(local,'status','--porcelain'),status);
  assert.equal(await readFile(path.join(local,'file.md'),'utf8'),'WIP');
 }finally{await rm(base,{recursive:true,force:true})}
});


test('Navigator convergence retains the Git failure stage and safe cause, not raw credentials',async()=>{
 const {syncExistingRepo,gitFailure}=await import('./ops/git-sync-clean-repos.js');
 const {reconcileCheckout,runScheduledHeartbeat}=await import('./ops/reconcile-navigation-checkout.mjs');
 const base=await mkdtemp(path.join(tmpdir(),'navigator-sync-diag-'));
 try{
  const local=path.join(base,'local'),receipt=path.join(base,'latest.json');
  await mkdir(local);run(local,'init','-b','main');run(local,'config','user.name','Fixture');run(local,'config','user.email','fixture@example.invalid');
  await writeFile(path.join(local,'file'),'initial');run(local,'add','.');run(local,'commit','-m','initial');
  run(local,'remote','add','origin',path.join(base,'absent.git'));
  const actual=syncExistingRepo(local,{apply:true});
  assert.equal(actual.status,'ERROR');assert.equal(actual.phase,'fetch');assert.equal(actual.fetch_status,'FAILED');
  assert.equal(actual.git_failure.operation,'fetch');assert.equal(actual.git_failure.kind,'remote_unavailable');
  assert.equal(actual.git_failure.exit_code,128);
  run(local,'remote','set-url','origin','https://github.com/JeanHuguesRobert/cogentia.git');
  const observed=await reconcileCheckout({repo:local,sync:()=>actual,observe:()=>assert.fail('browser reload after Git failure')});
  assert.equal(observed.reason,'remote_unavailable');assert.equal(observed.sync_phase,'fetch');assert.equal(observed.converged,false);
  assert(!JSON.stringify(observed).includes('absent.git'));
  const timeout=gitFailure(['fetch'],{status:null,error:{code:'ETIMEDOUT',message:'private command'},signal:'SIGTERM'});
  assert.deepEqual(timeout,{operation:'fetch',kind:'timeout',exit_code:null,system_code:'ETIMEDOUT',signal:'SIGTERM'});
  const auth=gitFailure(['fetch'],{status:128,stderr:"fatal: Authentication failed for 'https://secret-token@example.invalid/'"});
  assert.equal(auth.kind,'authentication_or_access');assert(!JSON.stringify(auth).includes('secret-token'));
  assert.equal(gitFailure(['merge'],{status:128,stderr:'fatal: Unable to create private/index.lock: File exists'}).kind,'git_lock');
  assert.equal(gitFailure(['fetch'],{status:128,stderr:'fatal: Could not resolve host: example.invalid'}).kind,'dns_failure');
  assert.equal(gitFailure(['fetch'],{status:128,stderr:'The requested URL returned error: 503'}).http_status,503);
  const res=await runScheduledHeartbeat({args:[local,receipt],reconcile:async()=>observed});
  assert.equal(res.exitCode,1);assert.equal(res.ok,false);assert.deepEqual(JSON.parse(await readFile(receipt,'utf8')),res);
  const deferred=await runScheduledHeartbeat({args:[local,receipt],reconcile:async()=>({state:'deferred_busy',sync_state:'CURRENT',converged:false})});
  assert.equal(deferred.exitCode,0);assert.equal(deferred.detail.converged,false);
  const blocked=await reconcileCheckout({repo:local,sync:()=>({status:'SKIP_DIRTY',before:actual.before,phase:'preflight'}),observe:()=>assert.fail('dirty reload')});
  assert.equal(blocked.reason,'SKIP_DIRTY');assert.equal(blocked.fetch_status,'NOT_ATTEMPTED');
 }finally{await rm(base,{recursive:true,force:true});}
});
