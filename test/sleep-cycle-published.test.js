import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {refreshPublishedCorpus,pinPublishedCorpus,snapshotIdentity,readAuditDocument} from '../scripts/lib/corpus-sleep-cycle/published-corpus.js';
import {discoverCorpusDocuments} from '../scripts/lib/corpus-sleep-cycle/pair-sampler.js';
import {runMonteCarloAudit} from '../scripts/lib/corpus-sleep-cycle/sleep-cycle-engine.js';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
test('published audit sees remote commits, not WIP, and resumes immutable snapshot',async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'sleep-published-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const origin=path.join(base,'origin.git'),source=path.join(base,'source'),local=path.join(base,'local');
  git(base,'init','--bare',origin);git(base,'clone',origin,source);
  git(source,'config','user.name','Fixture');git(source,'config','user.email','fixture@example.invalid');
  git(source,'checkout','-b','main');
  fs.writeFileSync(path.join(source,'a.md'),'---\ntitle: first\n---\nOriginal published.\n');
  fs.writeFileSync(path.join(source,'b.md'),'---\ntitle: second\n---\nSecond document.\n');
  fs.writeFileSync(path.join(source,'private.md'),'---\nvisibility: private\n---\nExcluded.\n');
  git(source,'add','.');git(source,'commit','-m','initial');git(source,'push','-u','origin','main');
  git(base,'clone','-b','main',origin,local);
  const registryPath=path.join(base,'.cogentia.json');
  fs.writeFileSync(registryPath,JSON.stringify({repos:[{name:'cogentia',path:local,branch:'main'},{name:'registre-mariani',path:'missing',branch:'main',visibility:'private'}]}));
  const options={root:local,registryPath,view:'public'};
  fs.writeFileSync(path.join(local,'a.md'),'WIP not published');
  fs.writeFileSync(path.join(local,'untracked.md'),'WIP untracked');
  const before=git(local,'status','--porcelain'),head=git(local,'rev-parse','HEAD');
  fs.writeFileSync(path.join(source,'a.md'),'---\ntitle: second version\n---\nRemote publication.\n');
  git(source,'commit','-am','remote edit');git(source,'push');
  const refreshed=refreshPublishedCorpus(options);
  assert.equal(refreshed.status,'completed');
  assert.equal(refreshed.evidence.summary.repos,1);
  const entries=pinPublishedCorpus(options),snapshot=snapshotIdentity(entries);
  assert.throws(()=>pinPublishedCorpus({...options,snapshot:[null]}),/published_snapshot_invalid/);
  assert.throws(()=>pinPublishedCorpus({...options,snapshot:[...snapshot,...snapshot]}),/published_snapshot_invalid/);
  assert.throws(()=>pinPublishedCorpus({...options,snapshot:[...snapshot,{repo:'registre-mariani',branch:'main',revision:snapshot[0].revision}]}),/published_snapshot_not_admissible/);
  const docs=discoverCorpusDocuments({...options,publishedEntries:entries});
  assert.deepEqual(docs.map(d=>d.id),['cogentia/a.md','cogentia/b.md']);
  assert.match(readAuditDocument(docs[0]).toString(),/Remote publication/);
  assert.throws(()=>readAuditDocument(docs[0],Date.now()-1),e=>e.code==='AUDIT_DEADLINE');
  assert.equal(git(local,'rev-parse','HEAD'),head);
  assert.equal(git(local,'status','--porcelain'),before);
  fs.writeFileSync(path.join(source,'a.md'),'newer published content');
  git(source,'commit','-am','later remote edit');git(source,'push');
  assert.equal(refreshPublishedCorpus(options).status,'completed');
  const resumed=discoverCorpusDocuments({...options,publishedEntries:pinPublishedCorpus({...options,snapshot})});
  assert.equal(resumed[0].blob,docs[0].blob);
  assert.match(readAuditDocument(resumed[0]).toString(),/Remote publication/);
  const queueRoot=path.join(base,'audit-state');fs.mkdirSync(queueRoot);
  const result=await runMonteCarloAudit({...options,published:true,force:true,queueRoot,seed:42,maxPairs:1,maxWallTimeMs:10000,checkpoint:{published_snapshot:snapshot}});
  assert.equal(result.status,'completed');
  assert.deepEqual(result.checkpoint.published_snapshot,snapshot);
  assert.equal(git(local,'status','--porcelain'),before);
  git(local,'remote','set-url','origin',path.join(base,'missing.git'));
  const failed=refreshPublishedCorpus(options);
  assert.equal(failed.status,'completed_with_errors');
  const diagnostic=failed.evidence.health.blocked[0].diagnostic;
  assert.equal(diagnostic.operation,'fetch');
  assert.equal(diagnostic.cause,'repository_missing_or_invalid');
  assert.notEqual(diagnostic.exit_status,0);
  assert.ok(diagnostic.stderr_bytes>0);
  assert.match(diagnostic.stderr_sha256,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(failed).includes(base));
  const {cadencedRepoSync}=await import('../scripts/lib/repo-sync-cadence.js');
  const stateFile=path.join(base,'cadence.json');
  const first=await cadencedRepoSync({run:()=>failed,stateFile,now:0});
  assert.equal(first.cadence.next_due_at,'1970-01-01T02:00:00.000Z');
  const cached=await cadencedRepoSync({run:()=>{throw Error('must defer')},stateFile,now:1});
  assert.deepEqual(cached.evidence.health.blocked[0].diagnostic,diagnostic);
});

test('published Git subprocess uses operator environment without modifying parent proxy', t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'sleep-git-env-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const bin=path.join(base,'bin');fs.mkdirSync(bin);
  const repo=path.join(base,'repo');fs.mkdirSync(repo);
  const registryPath=path.join(base,'.cogentia.json');
  fs.writeFileSync(registryPath,JSON.stringify({repos:[{name:'cogentia',path:repo,branch:'main'}]}));
  // Controlled child observes its inherited environment; no network or credentials.
  fs.writeFileSync(path.join(bin,'git'),`#!/bin/sh
if [ -n "$HTTPS_PROXY$HTTP_PROXY$ALL_PROXY$https_proxy$http_proxy$all_proxy" ]; then exit 91; fi
exit 0
`,{mode:0o700});
  const keys=['PATH','HTTPS_PROXY','http_proxy'];
  const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  try{
    process.env.PATH=bin+path.delimiter+old.PATH;
    process.env.HTTPS_PROXY='http://localhost:8889';process.env.http_proxy='http://localhost:8889';
    const result=refreshPublishedCorpus({root:repo,registryPath,view:'public'});
    assert.equal(result.status,'completed');
    assert.equal(process.env.HTTPS_PROXY,'http://localhost:8889');
    assert.equal(process.env.http_proxy,'http://localhost:8889');
  }finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
});

test('partial clone enumerates without fetching binary; batched text prefetch and warm read', async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'sleep-partial-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const origin=path.join(base,'origin.git'),source=path.join(base,'source'),local=path.join(base,'partial');
  git(base,'init','--bare',origin);
  git(origin,'config','uploadpack.allowFilter','true');
  git(origin,'config','uploadpack.allowAnySHA1InWant','true');
  git(base,'clone',origin,source);
  git(source,'config','user.name','Fixture');git(source,'config','user.email','fixture@example.invalid');
  git(source,'checkout','-b','main');
  fs.writeFileSync(path.join(source,'a.md'),'alpha document');
  fs.writeFileSync(path.join(source,'b.md'),'beta document');
  fs.writeFileSync(path.join(source,'large.bin'),Buffer.alloc(1024*1024,65));
  git(source,'add','.');git(source,'commit','-m','initial');git(source,'push','-u','origin','main');
  git(base,'clone','--depth=1','--single-branch','--branch','main','--filter=blob:none','--no-checkout','--no-tags','file://'+origin,local);
  const {publishedTree,prefetchPublishedBlobs,readPublishedBlobs}=await import('../scripts/lib/corpus-sleep-cycle/published-corpus.js');
  const entry={repo:'fixture',path:local,revision:git(local,'rev-parse','HEAD')};
  const missing=()=>git(local,'rev-list','--objects','--no-object-names','--missing=print',entry.revision).split('\n').filter(x=>x.startsWith('?')).sort();
  const before=missing();
  assert.equal(before.length,3);
  const tree=publishedTree(entry);
  assert.deepEqual(missing(),before);
  const texts=tree.filter(x=>x.file.endsWith('.md')), binary=tree.find(x=>x.file==='large.bin');
  assert.deepEqual(prefetchPublishedBlobs(entry,[...texts,texts[0]]),{requested:2,fetched:2});
  assert.deepEqual(missing(),['?'+binary.blob]);
  assert.deepEqual(readPublishedBlobs(entry,texts).map(b=>b.toString()),['alpha document','beta document']);
  assert.deepEqual(prefetchPublishedBlobs(entry,texts),{requested:2,fetched:0});
  assert.deepEqual(missing(),['?'+binary.blob]);
  assert.equal(readPublishedBlobs(entry,[binary])[0].length,1024*1024);
  assert.deepEqual(missing(),[]);
});

test('Side-style sampler replay preserves time, history and actual pair sequence', async () => {
  const {AdaptivePairSampler}=await import('../scripts/lib/corpus-sleep-cycle/pair-sampler.js');
  const docs=Array.from({length:20},(_,i)=>({id:`d${i}`,repo:`r${i%3}`,title:`Document ${i}`,mtimeMs:1700000000000+i*86400000,tags:['shared','theme']}));
  const options={seed:42,logicalTimeMs:1702000000000,historicalPairs:['d0::d1'],focusedFraction:0.4};
  const continuous=new AdaptivePairSampler(docs,options);
  const expected=Array.from({length:12},()=>continuous.sampleNextPair().pairKey);
  const first=new AdaptivePairSampler(docs,options);
  const prefix=Array.from({length:5},()=>first.sampleNextPair().pairKey);
  const checkpoint=JSON.parse(JSON.stringify(first.exportCheckpoint()));
  const resumed=new AdaptivePairSampler(docs,{seed:999,logicalTimeMs:1900000000000,historicalPairs:['d2::d3'],focusedFraction:0.4,checkpoint});
  const actual=[...prefix,...Array.from({length:7},()=>resumed.sampleNextPair().pairKey)];
  assert.deepEqual(actual,expected);
  assert.equal(resumed.logicalTimeMs,options.logicalTimeMs);
  assert.deepEqual([...resumed.historicalPairs],options.historicalPairs);
});

test('portable replay fetches exact historical commit into independent shallow clone', async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'sleep-portable-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const origin=path.join(base,'origin.git'),source=path.join(base,'source'),first=path.join(base,'first'),second=path.join(base,'second');
  git(base,'init','--bare',origin);git(origin,'config','uploadpack.allowFilter','true');git(origin,'config','uploadpack.allowAnySHA1InWant','true');
  git(base,'clone',origin,source);git(source,'config','user.name','Fixture');git(source,'config','user.email','fixture@example.invalid');git(source,'checkout','-b','main');
  for(let i=0;i<12;i++)fs.writeFileSync(path.join(source,`d${i}.md`),`---\ntitle: Doc ${i}\ntags: [shared, theme]\n---\nOriginal ${i}\n`);
  git(source,'add','.');git(source,'commit','-m','initial');git(source,'push','-u','origin','main');
  const clone=dest=>git(base,'clone','--depth=1','--single-branch','--branch','main','--filter=blob:none','--no-checkout','file://'+origin,dest);
  clone(first);
  const config=local=>{const registryPath=path.join(local,'fixture-registry.json');fs.writeFileSync(registryPath,JSON.stringify({repos:[{name:'cogentia',path:local,branch:'main'}]}));return {root:local,registryPath,view:'public',published:true,force:true,queueRoot:path.join(local,'audit'),seed:42,logicalTimeMs:1700000000000,maxWallTimeMs:20000};};
  const a=config(first), continuous=await runMonteCarloAudit({...a,maxPairs:12}), prefix=await runMonteCarloAudit({...a,maxPairs:5});
  assert.equal(continuous.status,'completed');assert.equal(prefix.checkpoint.visitedPairs.length,5);
  const revision=prefix.checkpoint.published_snapshot[0].revision;
  fs.writeFileSync(path.join(source,'d0.md'),'changed');git(source,'commit','-am','later');git(source,'push');clone(second);
  assert.ok(!git(second,'cat-file','--batch-all-objects','--batch-check=%(objectname)').split('\n').includes(revision), 'historical commit must actually be absent before replay');
  const b=config(second),resumed=await runMonteCarloAudit({...b,checkpoint:JSON.parse(JSON.stringify(prefix.checkpoint)),maxPairs:7,logicalTimeMs:1900000000000});
  assert.equal(resumed.status,'completed');assert.deepEqual(resumed.checkpoint.published_snapshot,prefix.checkpoint.published_snapshot);
  assert.equal(resumed.checkpoint.visitedPairs.length,12);assert.deepEqual(resumed.checkpoint.visitedPairs,continuous.checkpoint.visitedPairs);
  assert.notEqual(git(second,'rev-parse','refs/remotes/origin/main'),revision);
  const {prefetchPublishedBlobs}=await import('../scripts/lib/corpus-sleep-cycle/published-corpus.js');
  const [entry]=pinPublishedCorpus({...b,snapshot:prefix.checkpoint.published_snapshot});
  const foreign=git(source,'rev-parse','HEAD:d0.md');
  assert.throws(()=>prefetchPublishedBlobs(entry,[{blob:foreign}]),/published_blob_not_in_snapshot/);
});


test('preemption during evaluation rolls back the selected pair and replays exactly', async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'sleep-midpair-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(let i=0;i<12;i++)fs.writeFileSync(path.join(root,`d${i}.md`),`# Document ${i}\n`);
  const {evaluateDocumentPair}=await import('../scripts/lib/corpus-sleep-cycle/audit-evaluator.js');
  const opts={root,queueRoot:path.join(root,'state'),force:true,seed:42,logicalTimeMs:1700000000000,maxWallTimeMs:30000,maxPairs:12};
  const full=await runMonteCarloAudit(opts);
  assert.equal(full.status,'completed');
  assert.equal(full.checkpoint.visitedPairs.length,12);
  let calls=0;
  const interrupted=await runMonteCarloAudit({...opts,evaluatePair(a,b,o){if(++calls===6)throw Object.assign(Error('test deadline'),{code:'AUDIT_DEADLINE'});return evaluateDocumentPair(a,b,o);}});
  assert.equal(interrupted.status,'preempted');
  assert.equal(interrupted.evaluated_pairs_this_run,5);
  assert.equal(interrupted.checkpoint.visitedPairs.length,5);
  const resumed=await runMonteCarloAudit({...opts,maxPairs:7,checkpoint:interrupted.checkpoint});
  assert.equal(resumed.status,'completed');
  assert.deepEqual(resumed.checkpoint,full.checkpoint);
});
