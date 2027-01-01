import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as yaml from 'js-yaml';
import {syncEditionIdentity,IDENTITY_PATH} from './edition-identity-sync.js';
import {loadWorkingSelection} from './projection-selection.js';
import {loadManifest} from './manifest.js';

const row={book_id:'fixture',edition:'n1',edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ',
  state:'preparing',registry_revision:1,canonical_url:'https://fixture.example'};
const manifest={schema:'living-book/v1',book:{id:'fixture',title:'Fixture',canonical_host:'fixture.example',language:'fr'},
  institution:{publisher:'Fixture'},editorial:{book:true,magazine:true,site:true},projection:{selection:'projections/working.yml'}};
const selection={status:'working',chapters:['chapter.md']};
function fixture(fn){const p=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-sync-'));try{
  const write=(f,v)=>{const a=path.join(p,f);fs.mkdirSync(path.dirname(a),{recursive:true});fs.writeFileSync(a,v);};
  const read=f=>fs.readFileSync(path.join(p,f),'utf8');
  write('living-book.yml',yaml.dump(manifest));write('projections/working.yml',yaml.dump(selection));write('chapter.md','# Chapter');
  fn(p,write,read);
}finally{fs.rmSync(p,{recursive:true,force:true});}}

test('current registry row generates identity and reference, with no change on check or repeat',()=>fixture((p,write,read)=>{
  const raw=read('projections/working.yml');
  const dry=syncEditionIdentity(p,[row],{check:true});assert.equal(dry.ok,false);assert.equal(dry.changes.length,2);
  assert.equal(read('projections/working.yml'),raw);assert.equal(fs.existsSync(path.join(p,IDENTITY_PATH)),false);
  assert.equal(syncEditionIdentity(p,[row]).ok,true);
  assert.deepEqual(yaml.load(read('projections/working.yml')),{...selection,edition_identity:IDENTITY_PATH});
  const {manifest:m}=loadManifest(path.join(p,'living-book.yml'));
  assert.equal(loadWorkingSelection(p,m).editionIdentity.code,row.code);
  const bytes=read(IDENTITY_PATH);assert.deepEqual(syncEditionIdentity(p,[row]).changes,[]);
  assert.equal(read(IDENTITY_PATH),bytes);assert.equal(syncEditionIdentity(p,[row],{check:true}).ok,true);
}));

test('validly formatted wrong identity is detected and regenerated; misplaced field normalized',()=>fixture((p,write,read)=>{
  write('living-book.yml',yaml.dump({...manifest,projection:{...manifest.projection,edition_identity:IDENTITY_PATH}}));
  write(IDENTITY_PATH,JSON.stringify({schema:'living-book.edition-identity/v1',...row,code:'3ZZ-ZZZ-ZZZ'}));
  write('projections/n0-identity.json','historical');
  const dry=syncEditionIdentity(p,[row],{check:true});assert.equal(dry.identity_matches,false);assert.equal(dry.misplaced_manifest_reference,true);
  assert.equal(dry.changes.length,3);assert.equal(syncEditionIdentity(p,[row]).ok,true);
  assert.deepEqual(yaml.load(read('living-book.yml')),manifest);
  assert.equal(JSON.parse(read(IDENTITY_PATH)).code,row.code);assert.equal(read('projections/n0-identity.json'),'historical');
  assert.equal(syncEditionIdentity(p,[row],{check:true}).ok,true);
}));

test('JSON selection supported; missing, ambiguous, stale and frozen observations do not write',()=>fixture((p,write,read)=>{
  write('projections/working.yml',JSON.stringify(selection,null,2)+'\n');
  for(const rows of [[],[row,row],[{...row,state:'frozen'}],[{...row,canonical_url:'https://other.example'}]])
    assert.throws(()=>syncEditionIdentity(p,rows));
  assert.equal(fs.existsSync(path.join(p,IDENTITY_PATH)),false);
  syncEditionIdentity(p,[{...row,registry_revision:2}]);const before=read(IDENTITY_PATH);
  assert.deepEqual(JSON.parse(read('projections/working.yml')),{...selection,edition_identity:IDENTITY_PATH});
  assert.throws(()=>syncEditionIdentity(p,[row]),/older/);
  assert.throws(()=>syncEditionIdentity(p,[{...row,edition:'n2'}]),/rollover/);
  assert.equal(read(IDENTITY_PATH),before);
}));
