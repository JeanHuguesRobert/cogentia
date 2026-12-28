import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {renderLivingBookPdf} from './pdf-book-renderer.js';
import {renderLivingBookProjections} from './render-projections.js';
import {makeLivingTract,detachedTract} from './living-tract.js';

const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const manifest={schema:'living-book/v1',book:{id:'fixture',title:'Un Livre Vivant',canonical_host:'fixture.example',language:'fr',description:'Un projet de recherche.'},projection:{selection:'projections/working.yml'}};
const identity={schema:'living-book.edition-identity/v1',book_id:'fixture',edition:'n1',edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ',state:'preparing',registry_revision:1,canonical_url:'https://fixture.example'};
const chapter={title:'Chapitre de test',rawBody:'Texte de travail.'};
const book={title:'Fixture',date:'2026-12-28',editionIdentity:identity,tract:makeLivingTract(manifest,{editionIdentity:identity})};
const makeCover=()=>sharp({create:{width:1700,height:2406,channels:3,background:'#e9e3d6'}}).jpeg().toBuffer();
const geometry=(pdf,w,h)=>{
 const pages=[...pdf.toString('latin1').matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
 assert(pages.length>=4);assert(pages.every(m=>m[1]===w&&m[2]===h));
};
test('A5 illustrated proof reflows pages, includes searchable credits and keeps the separate A4 tract',async()=>{
 const jpeg=await makeCover();
 const a=renderLivingBookPdf(book,[chapter]);
 assert.deepEqual(a.pdfBuffer,renderLivingBookPdf(book,[chapter],{format:'A4'}).pdfBuffer);
 geometry(a.pdfBuffer,'595.28','841.89');
 const proof=renderLivingBookPdf(book,[chapter],{format:'A5',coverJpeg:jpeg,coverCredits:['Author — CC BY 4.0'],coverPixels:[1700,2406]});
 geometry(proof.pdfBuffer,'419.53','595.28');
 const s=proof.pdfBuffer.toString('latin1');
 assert.match(s,/\/Subtype \/Image \/Width 1700 \/Height 2406/);
 assert(s.includes('Author')&&s.includes('3D9-8AJ-AYZ'));
 assert(s.includes('MISSION INITIALE')&&s.includes('___-___-___'));
 assert(s.includes('283.46 127.56 re')); // 100 x 45 mm physical cartouche
 assert.throws(()=>renderLivingBookPdf(book,[chapter],{format:'A5',coverJpeg:jpeg,coverPixels:[1701,2406]}),/frame/);
 assert.throws(()=>renderLivingBookPdf(book,[chapter],{format:'A4',coverJpeg:jpeg}),/requires A5/);
 const tract=detachedTract(book.tract).files['tract.pdf'].toString('latin1');
 assert.match(tract,/MediaBox \[0 0 595.28 841.89\]/);
});
test('isolated proof binds cover bytes to reference manifest and recipe; no freeze path',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-print-proof-'));
 try {
  const project=path.join(root,'projects','fixture');
  const write=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,Buffer.isBuffer(v)||typeof v==='string'?v:JSON.stringify(v));};
  const source=(n,v)=>write(path.join(project,n),v);
  source('living-book.yml',manifest);
  source('chapter.md','---\ntitle: Chapitre\nvisibility: public\n---\nTexte.');
  source('projections/working.yml',{status:'working',chapters:['chapter.md'],edition_identity:'projections/identity.json'});
  source('projections/identity.json',identity);
  const c='press/cover/';
  const asset={id:'a',commercial_reuse:'permitted',credit:'Author',rights:'CC BY 4.0',source_page:'https://example.org/a',license_url:'https://creativecommons.org/licenses/by/4.0/',sha256:'a'.repeat(64)};
  source(c+'iconography.json',{schema:'living-book.iconography/v1',book_id:'fixture',assets:[asset]});
  source(c+'cover.html','<h1>Cover</h1>');source(c+'materialize.py','# recipe');
  const jpeg=await makeCover(),receiptPath=path.join(root,'materialized','cover-render.json');
  write(path.join(path.dirname(receiptPath),'cover-print.jpg'),jpeg);
  const receipt={schema:'living-book.cover-materialization/v1',book_id:'fixture',format:'A5',state:'working-proof',
    inputs:Object.fromEntries(['iconography.json','cover.html','materialize.py'].map(n=>[n,sha(fs.readFileSync(path.join(project,c,n)))])),
    assets:{a:asset.sha256},output:{file:'cover-print.jpg',sha256:sha(jpeg),bytes:jpeg.length,pixels:[1700,2406]}};
  write(receiptPath,receipt);
  const flags={out:path.join(root,'render'),date:'2026-12-28','pdf-format':'A5','cover-materialization':receiptPath};
  assert.throws(()=>renderLivingBookProjections(project,{'pdf-format':'A5'}),/isolated/);
  assert.throws(()=>renderLivingBookProjections(project,{...flags,'final-candidate':true}),/non-final/);
  renderLivingBookProjections(project,flags);
  const r=JSON.parse(fs.readFileSync(path.join(flags.out,'receipt.json')));
  assert.equal(r.print_proof.format,'A5');
  assert.equal(r.print_proof.cover.output.sha256,sha(jpeg));
  assert.equal(r.status,'working-non-frozen');
  assert.equal(r.inputs['press/cover/iconography.json'],receipt.inputs['iconography.json']);
  write(receiptPath,{...receipt,output:{...receipt.output,sha256:'b'.repeat(64)}});
  assert.throws(()=>renderLivingBookProjections(project,{...flags,out:path.join(root,'bad')}),/content identity/);
  write(receiptPath,receipt);source(c+'cover.html','changed recipe');
  assert.throws(()=>renderLivingBookProjections(project,{...flags,out:path.join(root,'stale')}),/changed since/);
  assert(!fs.existsSync(path.join(root,'bad'))&&!fs.existsSync(path.join(root,'stale')));
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
