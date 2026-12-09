import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {makeLivingTract,detachedTract,tractHtml,qrSvg,BASE_MISSION} from './living-tract.js';
import {renderLivingBookPdf} from './pdf-book-renderer.js';
import {renderLivingBookEpub} from './epub-renderer.js';

const manifest={schema:'living-book/v1',book:{id:'fixture',title:'Un Livre Vivant',canonical_host:'fixture.example',description:'Un projet de recherche.'}};
const identity={edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ'};
function streams(bytes){
  return Array.from(bytes.toString('latin1').matchAll(/stream\n([\s\S]*?)\nendstream/g),m=>m[1]);
}
test('generic contribution model, no copy identity or allocation',()=>{
  const tract=makeLivingTract(manifest,{editionIdentity:identity});
  const m=tract.model;
  assert.equal(m.mission.text,BASE_MISSION);
  assert.equal(m.mission.kind,'contribute-to-living-book');
  assert.equal(m.mission.book_id,m.book_id);
  assert.equal(m.state,'model-not-singularized');
  assert.equal(m.cartouche.original_code,null);
  assert.equal(m.cartouche.handwritten_code,null);
  assert.equal(m.contribution_url,'https://fixture.example/contribuer.html');
  assert.deepEqual(m.edition_identity,identity);
  assert(!('copy_id' in m));
  const qr=QRCode.create(m.contribution_url,{errorCorrectionLevel:'M'}).modules;
  assert.equal(tract.matrix.length,qr.size);
  assert(tract.matrix.every((row,y)=>row.every((value,x)=>value===Boolean(qr.get(y,x)))));
  assert(qrSvg(tract).includes('viewBox="0 0 '+(qr.size+8)+' '+(qr.size+8)+'"'));
  const html=tractHtml(tract);
  assert(html.includes(m.contribution_url)&&html.includes(BASE_MISSION));
  assert.equal((html.match(/___-___-___/g)||[]).length,2);
  assert.equal((html.match(/3D9-8AJ-AYZ/g)||[]).length,1);
  assert.throws(()=>makeLivingTract(manifest,{profile:{schema:'living-book.back-cover/v1',book_id:'fixture',contribution_url:'https://other.example/contribuer.html'}}));
  assert.throws(()=>makeLivingTract(manifest,{profile:{schema:'living-book.back-cover/v1',book_id:'other'}}));
});
test('detached A4 model and integrated book use the exact same final PDF page',()=>{
  const tract=makeLivingTract(manifest,{editionIdentity:identity});
  const a=detachedTract(tract),b=detachedTract(tract);
  assert.deepEqual(a.files,b.files);
  const portal=a.files['index.html'].toString();
  for(const marker of ['Faire vivre ce Livre','https://fixture.example/contribuer.html','href="tract.pdf"','href="tract.html"','href="tract.json"','en préparation'])
    assert(portal.includes(marker), marker);
  assert(!/<form|<script|mailto:/.test(portal));
  assert.equal(a.manifest.files['index.html'].size,a.files['index.html'].length);

  assert.equal(streams(a.files['tract.pdf']).length,1);
  const meta={id:'fixture',title:'Fixture',date:'2026-12-09',tract,editionIdentity:identity};
  const chapter={title:'Document',rawBody:'Texte',htmlBody:'<p>Texte</p>'};
  const full=renderLivingBookPdf(meta,[chapter]).pdfBuffer;
  assert.equal(streams(full).at(-1),streams(a.files['tract.pdf'])[0]);
  assert(full.includes(Buffer.from('MISSION INITIALE')));
  const epub=renderLivingBookEpub(meta,[chapter]).epubBuffer;
  assert(epub.includes(Buffer.from('OEBPS/tract.xhtml')));
  assert(epub.includes(Buffer.from('OEBPS/tract-qr.svg')));
  assert.equal(makeLivingTract(manifest).model.edition_identity,null);
});
