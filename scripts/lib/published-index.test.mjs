import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';

test('enrolled public index derives only from admitted published Git objects, even with dirty or ahead worktrees',()=>{
 const root=mkdtempSync(join(tmpdir(),'published-index-'));
 try {
  const cli=resolve('scripts/cogentia.js');
  const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const repo=join(root,'corpus');mkdirSync(repo);mkdirSync(join(repo,'research'));mkdirSync(join(repo,'packages','magistral'),{recursive:true});
  git(repo,'init','-b','main');git(repo,'config','user.name','Fixture');git(repo,'config','user.email','fixture@example.invalid');git(repo,'remote','add','origin','https://github.com/fixture/corpus.git');
  const registryRepo=join(root,'cogentia');mkdirSync(registryRepo);git(registryRepo,'init','-b','main');git(registryRepo,'config','user.name','Fixture');git(registryRepo,'config','user.email','fixture@example.invalid');git(registryRepo,'remote','add','origin','https://github.com/fixture/cogentia.git');git(registryRepo,'commit','--allow-empty','-m','published');git(registryRepo,'update-ref','refs/remotes/origin/main','HEAD');
  const config={public_corpus_portal:'https://corpus.example.invalid',index_exploration:'public-local',repos:[{name:'cogentia',path:registryRepo,branch:'main',visibility:'public'},{name:'inseme',path:'.',branch:'main',visibility:'public'}]};
  const registry=join(repo,'.cogentia.json');writeFileSync(registry,JSON.stringify(config));
  const doc=(text,visibility='public')=>`---\ntitle: Fixture\nvisibility: ${visibility}\ndocument_role: source\n---\n# Fixture\n${text}\n`;
  writeFileSync(join(repo,'research/a.md'),doc('PublishedAlphaUnique'));writeFileSync(join(repo,'research/private.md'),doc('PrivateUnique','private'));
  writeFileSync(join(repo,'packages/magistral/README.md'),doc('MagistralArchitectureUnique'));
  writeFileSync(join(repo,'packages/magistral/STATUS.md'),doc('IgnoredArchiveUnique'));
  writeFileSync(join(repo,'packages/magistral/private.md'),doc('PrivatePackageUnique','private'));
  writeFileSync(join(repo,'.cogentiaignore'),'packages/magistral/STATUS.md\n');
  git(repo,'add','.');git(repo,'commit','-m','published');git(repo,'update-ref','refs/remotes/origin/main','HEAD');
  const attestation=join(root,'origins.json');writeFileSync(attestation,JSON.stringify({schema:'cogentia.public-origins/v1',verified_at:new Date().toISOString(),origins:{cogentia:'fixture/cogentia',inseme:'fixture/corpus'}}));
  const env={...process.env,COGENTIA_REGISTRY:registry,COGENTIA_DATA_DIR:join(root,'data'),COGENTIA_CONTINUATIONS_DB:join(root,'continuations.sqlite'),CORPUS_PUBLIC_ORIGINS_FILE:attestation};
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,'--json'],{encoding:'utf8',env,timeout:30000}));
  writeFileSync(join(repo,'research/a.md'),doc('AheadUnique'));git(repo,'add','research/a.md');git(repo,'commit','-m','not yet published');
  writeFileSync(join(repo,'research/a.md'),doc('DirtyUnique'));writeFileSync(join(repo,'research/new.md'),doc('UntrackedUnique'));
  const before=git(repo,'status','--porcelain');
  const first=run('index','update','--reconcile');assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.source_scope,'published_git');assert.equal(first.source_repo_count,2);
  const inspect=(file)=>{const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare('SELECT path,text FROM chunks').all()}finally{db.close()}};
  let rows=inspect(first.path);assert.ok(rows.some(x=>x.text.includes('PublishedAlphaUnique')));assert.ok(rows.some(x=>x.path==='packages/magistral/README.md'&&x.text.includes('MagistralArchitectureUnique')));assert.doesNotMatch(JSON.stringify(rows),/IgnoredArchiveUnique|PrivatePackageUnique/);assert.doesNotMatch(JSON.stringify(rows),/AheadUnique|DirtyUnique|UntrackedUnique|PrivateUnique/);assert.equal(git(repo,'status','--porcelain'),before);
  git(repo,'update-ref','refs/remotes/origin/main','HEAD');
  const next=run('index','update');assert.equal(next.ok,true,JSON.stringify(next));assert.notEqual(first.source_observation_hash,next.source_observation_hash);
  rows=inspect(next.path);assert.ok(rows.some(x=>x.text.includes('AheadUnique')));assert.doesNotMatch(JSON.stringify(rows),/PublishedAlphaUnique|DirtyUnique|UntrackedUnique|PrivateUnique/);
  assert.equal(git(repo,'status','--porcelain'),before);assert.match(readFileSync(join(repo,'research/a.md'),'utf8'),/DirtyUnique/);
  writeFileSync(attestation,JSON.stringify({schema:'cogentia.public-origins/v1',verified_at:'2000-01-01T00:00:00Z',origins:{cogentia:'fixture/cogentia',inseme:'fixture/corpus'}}));
  const blocked=run('index','update');assert.equal(blocked.ok,false);assert.equal(blocked.code,'published_index_source_unavailable');assert.deepEqual(inspect(next.path),rows);
 } finally {rmSync(root,{recursive:true,force:true})}
});
