import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadWorkingSelection} from './projection-selection.js';
import {renderLivingBookPdf} from './pdf-book-renderer.js';
import {renderLivingBookEpub} from './epub-renderer.js';

test('ordered public selection and registered edition identity', () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-selection-'));
  try {
    const project=path.join(root,'projects','fixture');
    const write=(rel,text)=>{
      const p=path.join(root,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,text);
    };
    for(const rel of ['projects/fixture/chapter.md','projects/fixture/case.md','projects/fixture/note.md','research/source.md','projects/other/source.md'])
      write(rel,'---\ntitle: Source\nvisibility: public\n---\n# Source\n');
    write('research/private.md','---\nvisibility: private\n---\nSecret');
    const identity={schema:'living-book.edition-identity/v1',book_id:'fixture',edition:'n1',
      edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ',state:'preparing',
      registry_revision:1,canonical_url:'https://fixture.example'};
    const selection={source_scope:'corpus-public',status:'working',frozen:false,
      chapters:['projects/fixture/chapter.md'],cases:['projects/fixture/case.md'],
      annexes:['research/source.md'],editorial_notes:['projects/fixture/note.md'],
      edition_identity:'projections/edition-identity.json'};
    const manifest={book:{id:'fixture',canonical_host:'fixture.example'},projection:{selection:'projections/working.yml'}};
    write('projects/fixture/projections/edition-identity.json',JSON.stringify(identity));
    const load=data=>{write('projects/fixture/projections/working.yml',JSON.stringify(data));return loadWorkingSelection(project,manifest)};
    const result=load(selection);
    assert.deepEqual(result.sources.map(x=>x.part),['Livre','Cas du Réel','Annexes','Notes éditoriales']);
    assert.deepEqual(result.editionIdentity,identity);
    for(const invalid of ['research/private.md','projects/other/source.md','research/../research/source.md','projects/fixture/chapter.md'])
      assert.throws(()=>load({...selection,annexes:[invalid]}));
    assert.throws(()=>load({...selection,frozen:true}));
    write('projects/fixture/projections/edition-identity.json',JSON.stringify({...identity,book_id:'other'}));
    assert.throws(()=>load(selection),/Invalid preparing edition identity/);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test('long PDF sommaire is paginated, with stable identity in both formats',()=>{
  const meta={id:'fixture',title:'Fixture',date:'2026-11-27',editionIdentity:{edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ'}};
  const chapters=Array.from({length:46},(_,i)=>({title:'Document '+(i+1),subtitle:'Subtitle',rawBody:'Text',htmlBody:'<p>Text</p>'}));
  const pdf=renderLivingBookPdf(meta,chapters).pdfBuffer.toString('latin1');
  const pages=Array.from(pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g),m=>m[1]);
  const toc=pages.filter(p=>p.includes('SOMMAIRE DU MANUSCRIT'));
  assert(toc.length>1);
  assert(toc.join('\n').includes('Chapitre 46 : Document 46'));
  for(const page of toc) for(const pos of page.matchAll(/ ([\d.-]+) ([\d.-]+) Td /g)) assert(Number(pos[2])>=50);
  assert(pdf.includes('3D9-8AJ-AYZ'));
  assert.deepEqual(renderLivingBookEpub(meta,chapters).epubBuffer,renderLivingBookEpub(meta,chapters).epubBuffer);
});
