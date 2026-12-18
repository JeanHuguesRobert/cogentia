import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {livingBookArchitectureEvidence as evidence} from './document-role-evidence.mjs';
test('producer architecture evidence is exact, revocable and distinct from selection membership',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-role-evidence-'));
 try{
  const dir=path.join(root,'projects/demo');fs.mkdirSync(path.join(dir,'deploy'),{recursive:true});fs.mkdirSync(path.join(dir,'editions'));fs.mkdirSync(path.join(dir,'manuscript'));
  for(const f of ['README.md','architecture.md','deploy/README.md','editions/index.md','manuscript/chapter.md'])fs.writeFileSync(path.join(dir,f),'# fixture\n');
  const manifest=path.join(dir,'corpus.yml');const initial=`schema: demo.corpus.v0\nslug: demo\nstatus: working\nvisibility: public\narchitecture:\n  project_index: projects/demo/README.md\n  implementation: projects/demo/architecture.md\n  editions: projects/demo/editions/index.md\n  deploy: projects/demo/deploy/README.md\nsources:\n  - path: projects/demo/manuscript/chapter.md\n    role: book-chapter\n`;
  fs.writeFileSync(manifest,initial);
  const get=(file,fm={})=>evidence({root,rel:'projects/demo/'+file,frontmatter:fm});
  const p=get('README.md',{document_role:'project'});assert.equal(p.role,'index');assert.equal(p.slot,'architecture.project_index');assert.match(p.manifest_sha256,/^[a-f0-9]{64}$/);
  assert.equal(get('architecture.md',{document_role:'project-architecture'}).role,'operational');
  assert.equal(get('deploy/README.md').role,'operational');assert.equal(get('editions/index.md').role,'index');
  assert.equal(get('manuscript/chapter.md'),null,'selection or source listing does not decide sovereignty');
  for(const fm of [{document_role:'source'},{document_role:'adapted'},{corpus_role:'private'},{document_role:'unknown'},{document_role:'project',corpus_role:'source'},{sovereign_status:'latent'},{source_document:'x.md'},{derived_from:['x.md']},{redirect_to:'x.md'}])assert.equal(get('README.md',fm),null);
  fs.writeFileSync(manifest,initial.replace('project_index: projects/demo/README.md','project_index: projects/demo/other.md'));assert.equal(get('README.md'),null);
  fs.writeFileSync(manifest,initial.replace('visibility: public','visibility: private'));assert.equal(get('README.md'),null);
  fs.writeFileSync(manifest,initial);fs.unlinkSync(path.join(dir,'README.md'));fs.symlinkSync(path.join(dir,'architecture.md'),path.join(dir,'README.md'));assert.equal(get('README.md'),null);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
test('index re-evaluates an unchanged document when its producer declaration changes',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-role-index-'));
 try{
  const repo=path.join(root,'repo'),dir=path.join(repo,'projects/demo');fs.mkdirSync(dir,{recursive:true});
  const doc=path.join(dir,'README.md'),manifest=path.join(dir,'corpus.yml');
  const raw='# Fixture\nA reader navigation page.\n';fs.writeFileSync(doc,raw);
  const initial='schema: demo.corpus.v0\nslug: demo\nstatus: working\nvisibility: public\narchitecture:\n  project_index: projects/demo/README.md\n';
  fs.writeFileSync(manifest,initial);
  const cfg=path.join(root,'.cogentia.json'),dbPath=path.join(root,'continuations.sqlite');
  fs.writeFileSync(cfg,JSON.stringify({repos:[{name:'fixture',path:repo,branch:'main',kind:'public'}]}));
  const env={...process.env,COGENTIA_REGISTRY:cfg,COGENTIA_CONTINUATIONS_DB:dbPath,COGENTIA_DATA_DIR:path.join(root,'data')};
  const run=(...args)=>{const r=spawnSync(process.execPath,['scripts/cogentia.js',...args,'--json'],{encoding:'utf8',env,timeout:30000});assert.equal(r.status,0,r.stderr+' '+r.stdout);return JSON.parse(r.stdout);};
  const indexed=run('index','rebuild');assert.equal(indexed.boundary_count,0);
  fs.writeFileSync(manifest,initial.replace('projects/demo/README.md','projects/demo/other.md'));
  const removed=run('index','update');assert.equal(removed.boundary_count,1);const id=removed.continuations[0].id;
  fs.writeFileSync(manifest,initial);
  const restored=run('index','update');assert.equal(restored.boundary_count,0);
  // Simulate the already-tested governed cancellation, not a fictional judgment.
  run('continuation','cancel',id,'--reason','Fixture: producer declaration restored');
  fs.writeFileSync(manifest,initial.replace('projects/demo/README.md','projects/demo/other.md'));
  const again=run('index','update');assert.equal(again.boundary_count,1);assert.notEqual(again.continuations[0].id,id);
  assert.equal(fs.readFileSync(doc,'utf8'),raw);
  const db=new DatabaseSync(dbPath,{readOnly:true});try{assert.equal(db.prepare('select status from primitive_continuations where id=?').get(id).status,'cancelled');assert.equal(db.prepare('select status from primitive_continuations where id=?').get(again.continuations[0].id).status,'active');}finally{db.close();}
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
