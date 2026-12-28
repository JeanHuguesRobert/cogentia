import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {editorialSource,editorialSurface} from './editorial-surface.mjs';
import {readerProfiles,matchReader} from './editorial-profiles.mjs';
import {renderResourceProjections} from './resource-projections.js';
test('explicit public resource renders pinned EDIT identity; dirty source rejected',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'edit-surface-'));
 try{
  const repo=path.join(root,'repo'),book=path.join(repo,'projects','fixture');fs.mkdirSync(book,{recursive:true});
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{stdio:['ignore','pipe','pipe']}).toString().trim();
  const write=(name,body)=>fs.writeFileSync(path.join(book,name),body);
  git('init','-q');git('remote','add','origin','https://github.com/fixture/corpus.git');
  write('living-book.yml',JSON.stringify({book:{id:'fixture',title:'Fixture'},projection:{selection:'resources.yml'}}));
  write('resources.yml',JSON.stringify({resources:[{id:'sample',route:'/ressources/sample.html',source:'projects/fixture/sample.md',editorial_edit:true}]}));
  const body='---\ntitle: Fixture\nvisibility: public\n---\n\n| Key | Value |\n| --- | --- |\n| A | B |\n';
  write('sample.md',body);git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture');
  const source=editorialSource(path.join(book,'sample.md'),createHash('sha256').update(body).digest('hex'));
  assert.equal(source.repository,'fixture/corpus');assert.equal(source.revision,git('rev-parse','HEAD'));
  renderResourceProjections(book,{out:path.join(root,'out')});
  const html=fs.readFileSync(path.join(root,'out/site/ressources/sample.html'),'utf8');
  assert.match(html,/<article id="resource-sample">/);
  const config=JSON.parse(html.match(/window\.__lbfEditorialEdit\.install\((\{[^\n]*\})\);/)[1]);
  assert.deepEqual(config.sources['resource-sample'],source);
  assert.match(config.revision,/^[a-f0-9]{64}$/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'out/site/ressources/index.html'),'utf8'),/BEGIN LBF WEB EDIT/);
  write('sample.md',body+'changed');
  assert.throws(()=>renderResourceProjections(book,{out:path.join(root,'dirty')}),/not verified/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('local profile scopes exact public reader URLs, excludes frozen editions',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'edit-profile-'));
 try{
  const registry=path.join(root,'.cogentia.json'),p=path.join(root,'corpus/scripts/ops');
  fs.mkdirSync(p,{recursive:true});fs.writeFileSync(registry,JSON.stringify({repos:[{name:'barons-Mariani',path:'corpus'}]}));
  const file=path.join(p,'living-book-publication-profiles.json'),data={schema:'living-book.publication-profiles/v1',books:{fixture:{canonical_host:'fixture.example',editorial_readers:['/book.html']}}};
  fs.writeFileSync(file,JSON.stringify(data));
  const profiles=readerProfiles(registry,['fixture']);
  assert.equal(matchReader('https://fixture.example/book.html?edit=1',profiles).book_id,'fixture');
  for(const url of ['https://fixture.example/book.html','https://other.example/book.html?edit=1','https://fixture.example/editions/n1.html?edit=1'])assert.equal(matchReader(url,profiles),null);
  data.books.fixture.editorial_readers=['/editions/n1.html'];fs.writeFileSync(file,JSON.stringify(data));
  assert.throws(()=>readerProfiles(registry,['fixture']),/invalid_editorial_reader_profile/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
