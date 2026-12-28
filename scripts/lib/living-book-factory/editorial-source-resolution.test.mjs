import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolveEditorialSource} from './editorial-source-resolution.mjs';
import {renderResourceProjections} from './resource-projections.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
test('resolve a real Git source, transform only the fixture, render, then re-anchor or conflict',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'edit-resolution-'));
 try{
  const root=path.join(temp,'repo'),book=path.join(root,'projects','fixture');
  fs.mkdirSync(book,{recursive:true});
  const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:['ignore','pipe','pipe']}).toString().trim();
  const write=(name,body)=>fs.writeFileSync(path.join(book,name),body);
  const commit=()=>{git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture');return git('rev-parse','HEAD');};
  git('init','-q');git('remote','add','origin','https://github.com/fixture/corpus.git');
  write('living-book.yml',JSON.stringify({book:{id:'fixture',title:'Fixture'},projection:{selection:'projections/resources-working.yml'}}));
  fs.mkdirSync(path.join(book,'projections'));
  const name='projects/fixture/sample.md',route='/ressources/sample.html';
  write('projections/resources-working.yml',JSON.stringify({status:'working',resources:[{id:'sample',route,source:name,editorial_edit:true}]}));
  const original='---\ntitle: Fixture\nvisibility: public\n---\n\nUne phrase témoin.\n\nUne autre phrase.\n';
  write('sample.md',original);const revision=commit();
  const profile={book_id:'fixture',readers:['https://fixture.example'+route]};
  const state={id:'fixture',intention:'Remplacer le mot témoin par le mot vérifiée.',target:{
    book:'fixture',url:profile.readers[0]+'#resource-sample',anchor:'resource-sample',
    source:{repository:'fixture/corpus',revision,path:name,sha256:sha(original)},
    selector:{exact:'Une phrase témoin.',prefix:'',suffix:''}}};
  const resolve=s=>resolveEditorialSource(s,{root,repository:'fixture/corpus',profile});
  const initial=resolve(state);
  assert.equal(initial.status,'source_verified',JSON.stringify(initial));
  assert.equal(initial.route.direct_edit,true);
  // Older Capable notes had only a source SHA, not a Git commit.
  const legacy={...state,target:{...state.target,source:{path:name,sha256:sha(original)}}};
  assert.equal(resolve(legacy).original_ref.revision,revision);

  renderResourceProjections(book,{out:path.join(temp,'before')});
  const page=out=>fs.readFileSync(path.join(temp,out,'site',route),'utf8');
  assert.match(page('before'),/Une phrase témoin\./);
  // Only test-local changes, never an automatic interpreter of user intent.
  const range=initial.literal_range;
  assert.equal(original.slice(range.start,range.end),state.target.selector.exact);
  const moved=original.replace('Une phrase témoin.','Introduction.\n\nUne phrase témoin.');
  write('sample.md',moved);commit();
  const reanchored=resolve(state);
  assert.equal(reanchored.status,'reanchored_candidate');
  assert.equal(moved.slice(reanchored.literal_range.start,reanchored.literal_range.end),state.target.selector.exact);
  const changed=moved.slice(0,reanchored.literal_range.start)+'Une phrase vérifiée.'+moved.slice(reanchored.literal_range.end);
  write('sample.md',changed);
  assert.equal(resolve(state).reason,'working_source_has_uncommitted_changes');
  commit();
  renderResourceProjections(book,{out:path.join(temp,'after')});
  assert.match(page('after'),/Une phrase vérifiée\./);
  assert.doesNotMatch(page('after'),/Une phrase témoin\./);
  assert.equal(resolve(state).status,'needs_judgment');
  write('sample.md',moved+'\nUne phrase témoin.\n');commit();
  const ambiguous=resolve(state);
  assert.equal(ambiguous.status,'needs_judgment');
  assert.equal(ambiguous.literal_range,undefined);

  assert.equal(resolve({...state,target:{...state.target,source:{...state.target.source,sha256:'0'.repeat(64)}}}).reason,'original_source_hash_mismatch');
  assert.equal(resolve({...state,target:{...state.target,source:{...state.target.source,path:'projects/fixture/private.md'}}}).reason,'source_not_selected');
  assert.equal(resolve({...state,target:{...state.target,url:'https://other.example'+route}}).reason,'reader_scope_mismatch');
  // The actual browser may select the same header before or after
  // DataTables removes inter-cell whitespace.
  const tableBody=original+'\n| Patronyme | Prénoms (fiche) | Naissance | Décès |\n| --- | --- | --- | --- |\n| X | Y | 1704 | — |\n';
  write('sample.md',tableBody);const tableRev=commit();
  const tableState={...state,target:{...state.target,source:{repository:'fixture/corpus',revision:tableRev,path:name,sha256:sha(tableBody)},object:{type:'table',id:'table-1'}}};
  for(const exact of ['\nPatronyme\nPrénoms (fiche)\nNaissance\nDécès\n','\nPatronymePrénoms (fiche)NaissanceDécès\n']){
    const t={...tableState,target:{...tableState.target,selector:{exact,prefix:'',suffix:''}}};
    assert.equal(resolve(t).status,'source_verified',JSON.stringify(resolve(t)));
  }
  write('sample.md',tableBody+'\n'+tableBody.slice(tableBody.indexOf('| Patronyme')));commit();
  const duplicate={...tableState,target:{...tableState.target,selector:{exact:'PatronymePrénoms (fiche)NaissanceDécès'}}};
  assert.equal(resolve(duplicate).status,'needs_judgment');
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
