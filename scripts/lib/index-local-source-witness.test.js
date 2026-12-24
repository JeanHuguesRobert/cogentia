import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {observeLocalIndexSources as observe} from './index-local-source-witness.js';
test('observes clean documentary sources, rejects missing/dirty/wrong branch, tolerates unrelated code WIP',()=>{
 const dir=mkdtempSync(join(tmpdir(),'index-source-'));
 try{
  const repo=join(dir,'repo');mkdirSync(repo);
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{stdio:['ignore','pipe','pipe']}).toString().trim();
  git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  writeFileSync(join(repo,'a.md'),'a');git('add','a.md');git('commit','-m','a');
  const config={repos:[{name:'a',path:repo,branch:'main'}]},configPath=join(dir,'registry.json');
  writeFileSync(configPath,JSON.stringify(config));const ctx={config,configPath,repos:config.repos};
  const first=observe(ctx);assert.equal(first.ok,true);assert.equal(first.cached_unknown,1);
  git('update-ref','refs/remotes/origin/main','HEAD');assert.equal(observe(ctx).cached_unknown,0);
  assert.equal(observe(ctx).source_observation_hash,first.source_observation_hash);
  writeFileSync(join(repo,'code.js'),'unrelated');assert.equal(observe(ctx).ok,true);
  writeFileSync(join(repo,'a.md'),'b');assert.equal(observe(ctx).reason,'documentary_checkout_dirty');
  git('add','a.md');git('commit','-m','b');
  const next=observe(ctx);assert.equal(next.ok,true);assert.equal(next.cached_drift,1);assert.notEqual(next.source_observation_hash,first.source_observation_hash);
  git('checkout','-b','wip');assert.equal(observe(ctx).reason,'checkout_branch_mismatch');git('checkout','main');
  assert.equal(observe({...ctx,repos:[{...ctx.repos[0],path:join(repo,'missing')}]}).reason,'checkout_unavailable');
  writeFileSync(configPath,JSON.stringify({...config,extra:true}));assert.equal(observe(ctx).reason,'registry_changed');
 }finally{rmSync(dir,{recursive:true,force:true})}
});
