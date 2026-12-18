import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {retrievalChunkAdmissible} from '../retrieval-admissibility.js';
import {resourceDiscoveryEvidence} from './exploratory-resource-index.mjs';

test('local discovery, authority separation, revocation and no ordinary chunks or judgment for pilot',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-local-discovery-'));
 try{
  const repo=path.join(root,'repo'),dir=path.join(repo,'projects/demo'),data=path.join(root,'data');
  fs.mkdirSync(path.join(dir,'projections'),{recursive:true});
  const manifest={schema:'living-book/v1',book:{id:'demo',title:'Demo',canonical_host:'demo.example.org',language:'en'},institution:{publisher:'Fixture'},editorial:{book:true,magazine:false,site:true}};
  fs.writeFileSync(path.join(dir,'manifest.yml'),JSON.stringify(manifest));
  const rel='projects/demo/resource.md',full=path.join(repo,rel),selection=path.join(dir,'projections/resources-working.yml');
  const raw='---\ntitle: Zephyrlocal\nvisibility: public\n---\n# Zephyrlocal\n\nA unique local discovery fixture.\n';
  fs.writeFileSync(full,raw);
  fs.writeFileSync(path.join(dir,'unselected.md'),'---\ntitle: Unselectedneedle\nvisibility: public\n---\n# Unselectedneedle\n');
  fs.writeFileSync(path.join(dir,'private.md'),'---\ntitle: Privateneedle\nvisibility: private\n---\n# Privateneedle\n');
  const select=source=>fs.writeFileSync(selection,JSON.stringify({schema:'living-book.selection/v0',status:'working',resources:source?[{id:'resource',route:'/ressources/resource.html',source}]:[]}));
  select(rel);
  assert.equal(resourceDiscoveryEvidence(repo).size,1);
  const cfg=path.join(root,'.cogentia.json'),dbPath=path.join(root,'continuations.sqlite');
  fs.writeFileSync(cfg,JSON.stringify({repos:[{name:'fixture',path:repo,branch:'main',kind:'public'}]}));
  const env={...process.env,COGENTIA_REGISTRY:cfg,COGENTIA_CONTINUATIONS_DB:dbPath,COGENTIA_DATA_DIR:data};
  const run=(...args)=>{const r=spawnSync(process.execPath,['scripts/cogentia.js',...args,'--json'],{encoding:'utf8',env,timeout:30000});assert.equal(r.status,0,r.stderr+' '+r.stdout);return JSON.parse(r.stdout);};
  const indexed=run('index','rebuild');
  assert.equal(indexed.local_exploration.documents,1);assert.equal(indexed.boundary_count,1);
  assert.equal(indexed.continuations.some(x=>x.subject?.path===rel),false);
  assert.equal(run('index','search','Zephyrlocal').count,0);
  const found=run('index','explore','Zephyrlocal');assert.equal(found.count,1);assert.equal(found.results[0].role,'unknown');assert.equal(found.results[0].authority,'unqualified');assert.equal(found.results[0].admissible,false);assert.equal(retrievalChunkAdmissible(found.results[0]),false);
  assert.equal(run('index','explore','Unselectedneedle').count,0);assert.equal(run('index','explore','Privateneedle').count,0);
  const db=new DatabaseSync(path.join(data,'.cogentia/index/corpus.sqlite'),{readOnly:true});
  try{
   assert.equal(db.prepare('select searchable_public from documents where path=?').get(rel).searchable_public,0);
   assert.equal(db.prepare('select count(*) n from chunks where path=?').get(rel).n,0);
   assert.equal(db.prepare('select count(*) n from exploratory_fts where path=?').get(rel).n,1);
  }finally{db.close();}
  // No stale local results after source or selection changes, even before index update.
  fs.writeFileSync(full,raw+'\nChanged.\n');assert.equal(run('index','explore','Zephyrlocal').count,0);fs.writeFileSync(full,raw);
  select(null);assert.equal(run('index','explore','Zephyrlocal').count,0);
  const removed=run('index','update');assert.equal(removed.boundary_count,2);assert.equal(removed.local_exploration.documents,0);
  select(rel);const restored=run('index','update');assert.equal(restored.boundary_count,1);assert.equal(restored.local_exploration.documents,1);assert.equal(run('index','explore','Zephyrlocal').count,1);
  assert.equal(fs.readFileSync(full,'utf8'),raw);
  select('projects/demo/private.md');assert.equal(resourceDiscoveryEvidence(repo).size,0);
  assert.equal(run('index','explore','Zephyrlocal').count,0);
  assert.equal(run('index','update').local_exploration.documents,0);
  assert.equal(run('index','explore','Privateneedle').count,0);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
