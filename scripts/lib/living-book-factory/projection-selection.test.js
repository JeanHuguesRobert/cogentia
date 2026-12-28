import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadWorkingSelection} from './projection-selection.js';
import {renderLivingBookPdf,wrapText,textWidth} from './pdf-book-renderer.js';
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
    assert.deepEqual(result.sources.map(x=>x.part),['Livre','Cas du Réel','Annexes']);
    assert.equal(result.editorialNotes.length,1);
    assert.equal(result.editorialNotes[0].declaredPath,'projects/fixture/note.md');
    assert.match(result.editorialNotes[0].sha256,/^[a-f0-9]{64}$/);
    assert.throws(()=>load({...selection,annexes:['projects/fixture/note.md']}),/Duplicate selected source/);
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

test('interactive tables are opt-in, preserve links and sort uncertain years', async()=>{
  const {renderResourceProjections}=await import('./resource-projections.js');
  const {runInNewContext}=await import('node:vm');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-table-'));
  try{
    const project=path.join(root,'projects','fixture');
    fs.mkdirSync(project,{recursive:true});
    const write=(name,body)=>fs.writeFileSync(path.join(project,name),body);
    write('living-book.yml',JSON.stringify({book:{id:'fixture',title:'Fixture'},projection:{selection:'resources.yml'}}));
    const resources=['interactive','static'].map(id=>({id,route:'/ressources/'+id+'.html',source:'projects/fixture/'+id+'.md'}));
    write('resources.yml',JSON.stringify({resources}));
    for(const id of ['interactive','static'])write(id+'.md','---\ntitle: Fixture\nvisibility: public\n'+(id==='interactive'?'interactive_table: true\n':'')+'---\n\n| Year | Person |\n| --- | --- |\n| 1704 / 1710 (?) | [Read](static.md) |\n| — | Other |\n\n<script>alert(1)</script>');
    renderResourceProjections(project,{out:path.join(root,'out')});
    const read=id=>fs.readFileSync(path.join(root,'out','site','ressources',id+'.html'),'utf8');
    const interactive=read('interactive'),plain=read('static');
    assert.match(interactive,/<table>/);
    assert.match(interactive,/href="\/ressources\/static\.html"/);
    assert.match(interactive,/integrity="sha384-/);
    assert.doesNotMatch(plain,/cdn\.datatables\.net/);
    assert.doesNotMatch(interactive,/<script>alert\(1\)/);
    const script=interactive.match(/<script>([\s\S]+?)<\/script>/)[1];
    let order,options;
    const handlers={},emitted=[];
    let matched=2;
    function DataTable(_,opts){options=opts;return {
      rows:filter=>({count:()=>filter?matched:2}),order:()=>[[0,"asc"]],
      on:(event,fn)=>{handlers[event]=fn;}
    };}
    DataTable.type=(_,def)=>{order=def.order;};
    const cells=values=>values.map(textContent=>({textContent}));
    const table={tHead:{rows:[{cells:cells(['Year','Person'])}]},tBodies:[{rows:[{cells:cells(['1704 / 1710 (?)','Read'])},{cells:cells(['—','Other'])}]}]};
    const window={dispatchEvent:e=>emitted.push(e)};
    const document={body:{dataset:{wikiResource:"interactive",wikiSourceSha256:"source",wikiImplementationSha256:"impl"}},addEventListener:(_,fn)=>fn(),querySelectorAll:()=>[table]};
    runInNewContext(script,{DataTable,window,document,CustomEvent:class {constructor(type,opts){this.type=type;this.detail=opts.detail;}}});
    const observer=window.__cogentiaWiki;
    assert.equal(observer.snapshot().tables[0].matched,2);
    assert.equal(observer.snapshot().identity.resource,"interactive");
    matched=1;handlers.search();handlers.draw();
    assert.equal(observer.snapshot().tables[0].matched,1);
    assert.equal(observer.events(1).events.map(e=>e.event).join(","),"table.search,table.draw");
    assert.equal(emitted.length,3);
    for(let i=0;i<70;i++)handlers.draw();
    assert.equal(observer.events().events.length,64);
    assert.equal(observer.events().truncated,true);
    const last=observer.events().last;
    const copy=observer.events(last-1);copy.events[0].state.matched=99;
    assert.equal(observer.events(last-1).events[0].state.matched,1);
    assert.equal(options.columnDefs[0].targets.join(','),'0');
    assert(order.asc('1704 / 1710 (?)','1782 (env.)')<0);
    assert(order.desc('1704 / 1710 (?)','1782 (env.)')>0);
    assert(order.asc('—','1704')>0);
    assert(order.desc('—','1704')>0);
    assert.equal(order.asc('—','—'),0);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('contextual help is explicit, bounded and rendered as inert authored text', async()=>{
  const {renderResourceProjections}=await import('./resource-projections.js');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-help-'));
  try{
    const project=path.join(root,'projects','fixture');fs.mkdirSync(project,{recursive:true});
    const write=(name,body)=>fs.writeFileSync(path.join(project,name),body);
    write('living-book.yml',JSON.stringify({book:{id:'fixture',title:'Fixture'},projection:{selection:'resources.yml'}}));
    write('resources.yml',JSON.stringify({resources:[{id:'one',route:'/ressources/one.html',source:'projects/fixture/one.md'}]}));
    const topic={id:'dates',label:'Dates ?',description:'<img src=x onerror=alert(1)> Explication.'};
    const source=topics=>'---\ntitle: Fixture\nvisibility: public\ncontextual_help: '+JSON.stringify(topics)+'\n---\n\n| Year |\n| --- |\n| 1704 |\n';
    for(const bad of [[topic,topic],[{...topic,id:123}],[{...topic,description:''}],[{...topic,script:'x'}],{},Array(9).fill(topic)]){
      write('one.md',source(bad));
      assert.throws(()=>renderResourceProjections(project,{out:path.join(root,'bad')}),/Invalid contextual_help/);
    }
    write('one.md',source([topic]));
    renderResourceProjections(project,{out:path.join(root,'out')});
    const html=fs.readFileSync(path.join(root,'out','site','ressources','one.html'),'utf8');
    assert.match(html,/<details id="help-dates" data-wiki-help="dates">/);
    assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html,/<img src=x/);
    assert(html.indexOf('data-wiki-help="dates"')<html.indexOf('<table>'));
    assert.match(html,/class="help-handoff" hidden/);
    assert.doesNotMatch(html,/cdn\.datatables\.net/);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});


test('final candidate is explicit, isolated, dated and does not freeze the registry', async()=>{
  const {renderLivingBookProjections}=await import('./render-projections.js');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-final-'));
  try {
    const project=path.join(root,'book');fs.mkdirSync(path.join(project,'projections'),{recursive:true});
    const write=(name,body)=>fs.writeFileSync(path.join(project,name),typeof body==='string'?body:JSON.stringify(body));
    write('living-book.yml',{book:{id:'fixture',title:'Fixture',canonical_host:'fixture.example'},projection:{selection:'projections/working.yml'}});
    write('chapter.md','---\ntitle: Fixture\nvisibility: public\n---\n\nText.');
    const selection={status:'working',frozen:false,chapters:['chapter.md']};
    write('projections/working.yml',selection);
    const out=path.join(root,'final'),opts={out,date:'2026-12-21','final-candidate':true};
    assert.throws(()=>renderLivingBookProjections(project,{'final-candidate':true}),/isolated/);
    assert.throws(()=>renderLivingBookProjections(project,opts),/registered edition identity/);
    const identity={schema:'living-book.edition-identity/v1',book_id:'fixture',edition:'n1',edition_id:'92561acb-114c-4afa-9b43-f62247d58e01',code:'3D9-8AJ-AYZ',state:'preparing',registry_revision:1,canonical_url:'https://fixture.example'};
    write('projections/identity.json',identity);write('projections/working.yml',{...selection,edition_identity:'projections/identity.json'});
    renderLivingBookProjections(project,opts);
    const receipt=JSON.parse(fs.readFileSync(path.join(out,'receipt.json')));
    assert.equal(receipt.status,'final-candidate-non-frozen');assert.equal(receipt.frozen,false);assert.deepEqual(receipt.edition_identity,identity);
    const html=fs.readFileSync(path.join(out,'site/book.html'),'utf8');assert.match(html,/Édition n°1 · 2026-12-21/);assert.doesNotMatch(html,/Projection de travail · En préparation/);
    const pdf=fs.readFileSync(path.join(out,'site/book.pdf'),'latin1');assert.match(pdf,/EDITION N1/);assert.doesNotMatch(pdf,/EN PREPARATION/);
    const work=path.join(root,'working');renderLivingBookProjections(project,{out:work,date:'2026-12-21'});assert.match(fs.readFileSync(path.join(work,'site/book.html'),'utf8'),/Projection de travail · En préparation/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(project,'projections/identity.json'))),identity);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});


test('PDF long titles, chapter headings and unbroken URLs stay within measured line width',()=>{
  const title='PrivAI — L’illusion de l’électeur synthétique et la souveraineté humaine';
  const heading='Observation complémentaire du 22 décembre 2026 — quand un agent ne peut pas lire sa propre plateforme';
  const url='https://example.org/'+ 'W'.repeat(150);
  for(const [text,size,font] of [[title,22,'F2'],[heading,14,'F2'],[heading,12,'F2'],[url,10,'F1']]){
    const lines=wrapText(text,495.28,size,font);
    assert(lines.length>1);
    assert(lines.every(line=>textWidth(line,size,font)<=495.28));
    assert.equal(lines.join('').replace(/\s/g,''),text.replace(/\s/g,''));
  }
  const pdf=renderLivingBookPdf({title,date:'2026-12-22'},[{title:heading,subtitle:heading,rawBody:'# '+heading+'\n\n'+url}]).pdfBuffer.toString('latin1');
  assert.match(pdf,/LIVRE VIVANT/);
  const lines=wrapText(title,495.28,22,'F2');
  assert.equal(lines.length,2);
  assert(!pdf.includes('22.00 Tf 0.00 g 50.00 691.89 Td ('+title));
});

test('printed comparison keeps aligned cells, hides Markdown and repeats the header across pages', () => {
  const table=['| Trip | Distance |','|---|---:|',...Array(60).fill('| **Village** | 500 km |')].join('\n');
  const rawBody = '# Trip\n\n'+table;
  const pdf=renderLivingBookPdf({title:'Trips',date:'2026-12-23'},[{title:'Trip',rawBody,readerBody:table}]).pdfBuffer.toString('latin1');
  assert.equal((pdf.match(/\(500 km\) Tj/g)||[]).length,60);
  assert.ok((pdf.match(/\(Distance\) Tj/g)||[]).length>1);
  assert.doesNotMatch(pdf,/\|---|\*\*Village|# Trip/);
});


test('inspection detects reader articles missing from resource-based public indexes', async()=>{
 const {checkResourceIndexCoverage}=await import('./inspector.js');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-index-coverage-'));
 try {
  const project=path.join(root,'projects','fixture');
  const write=(rel,text)=>{const p=path.join(project,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,typeof text==='string'?text:JSON.stringify(text));};
  for(const name of ['chapter.md','magazine/one.md','magazine/two.md','annex.md'])write(name,'---\ntitle: Fixture\nvisibility: public\n---\nText');
  const manifest={book:{id:'fixture'},projection:{selection:'projections/reader-working.yml'}};
  write('projections/reader-working.yml',{status:'working',chapters:['chapter.md'],magazine:['magazine/one.md','magazine/two.md'],annexes:['annex.md']});
  const cfg={source_selection:'resources',indexes:[{target:'resource',section:'magazine'}]};
  write('site/editorial-indexes.json',cfg);
  const one={id:'one',route:'/ressources/one.html',source:'projects/fixture/magazine/one.md'};
  const two={id:'two',route:'/ressources/two.html',source:'projects/fixture/magazine/two.md'};
  write('projections/resources-working.yml',{resources:[one]});
  assert.deepEqual(checkResourceIndexCoverage(project,manifest),['magazine: projects/fixture/magazine/two.md']);
  const alias=path.join(root,'alias');fs.symlinkSync(root,alias,'dir');
  assert.deepEqual(checkResourceIndexCoverage(path.join(alias,'projects','fixture'),manifest),['magazine: projects/fixture/magazine/two.md']);
  write('site/editorial-indexes.json',{...cfg,indexes:[{...cfg.indexes[0],exclude_prefixes:['projects/fixture/magazine/']}]});
  assert.deepEqual(checkResourceIndexCoverage(project,manifest),[]);
  write('site/editorial-indexes.json',cfg);write('projections/resources-working.yml',{resources:[one,two]});
  assert.deepEqual(checkResourceIndexCoverage(project,manifest),[]);
  write('site/editorial-indexes.json',{indexes:[{target:'reader',section:'magazine'}]});
  assert.equal(checkResourceIndexCoverage(project,manifest),null);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
