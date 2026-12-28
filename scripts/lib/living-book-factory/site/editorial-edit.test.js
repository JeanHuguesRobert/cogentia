import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const fixture=process.env.LBF_EDIT_TEST_PAGE;
test('real Chromium: capture two editorial intentions from a reader projection',{skip:!fixture,timeout:45000},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'lbf-edit-test-'));
 try{
 const source=await fs.readFile(fixture,'utf8');
 const lib=await fs.readFile(new URL('./editorial-edit.js',import.meta.url),'utf8');
 const probe=`<script>
 try {
 const sections=[...document.querySelectorAll('section.chapter[id]')].slice(0,2);
 if(sections.length!==2)throw Error('fixture chapters');
 const sources=Object.fromEntries(sections.map(s=>[s.id,{url:s.querySelector('.source-link a').href}]));
 const edit=window.__lbfEditorialEdit.install({book:'capable',edition:'fixture',revision:'fixture-revision',sources});
 const q=s=>document.querySelector('#lbf-edit '+s);
 function select(p){const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);}
 const p=sections[0].querySelectorAll('p')[2];
 const p2=sections[1].querySelectorAll('p')[2];
 q('[data-edit]').click();
 if(!q('[data-panel]').hidden)throw Error('empty selection');
 select(p);
 const palette=document.querySelector('#lbf-edit'),before=palette.getBoundingClientRect();
 q('[data-move]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
 if(palette.getBoundingClientRect().top>=before.top||getSelection().toString()!==p.textContent)throw Error('move or selection lost');
 for(let i=0;i<60;i++)q('[data-move]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
 if(palette.getBoundingClientRect().top!==0)throw Error('viewport clamp');
 q('[data-edit]').click();
 const expected=p.textContent;
 q('[data-panel] textarea').value='Test synthétique 1';
 const openWidth=palette.getBoundingClientRect().width;
 q('[data-fold]').click();
 if(!document.getElementById('lbf-edit-content').hidden||palette.getBoundingClientRect().width>=openWidth||q('[data-fold]').getAttribute('aria-expanded')!=='false')throw Error('fold');
 q('[data-fold]').click();
 if(document.getElementById('lbf-edit-content').hidden||q('[data-panel] textarea').value!=='Test synthétique 1'||q('[data-panel]').hidden)throw Error('unfold draft');
 q('[data-add]').click();
 select(p2);q('[data-edit]').click();q('[data-panel] textarea').value='Test synthétique 2';q('[data-add]').click();
 if(document.querySelectorAll('[data-editorial-anchor]').length!==2||CSS.highlights.get('lbf-editorial-requests').size!==2)throw Error('dynamic anchors');
 q('[data-fold]').click();if(document.querySelectorAll('[data-editorial-anchor]').length||CSS.highlights.has('lbf-editorial-requests'))throw Error('fold hides anchors');
 q('[data-fold]').click();if(document.querySelectorAll('[data-editorial-anchor]').length!==2)throw Error('unfold restores anchors');
 const batch=edit.handoff();
 if(batch.notes.length!==2||batch.notes[0].target.selector.exact!==expected||batch.notes[0].target.anchor===batch.notes[1].target.anchor||batch.notes[0].target.source.url!==sources[sections[0].id].url||batch.notes[0].target.revision!=='fixture-revision'||batch.notes[0].id===batch.notes[1].id)throw Error('packet');
 const rr=document.createRange();rr.setStart(p.firstChild,0);rr.setEnd(p2,p2.childNodes.length);getSelection().removeAllRanges();getSelection().addRange(rr);if(edit.capture()!==null)throw Error('cross-section accepted');
 document.body.dataset.editTest='PASS';document.body.dataset.editCount=batch.notes.length;
 }catch(e){document.body.dataset.editTest='FAIL';document.body.dataset.editError=e.message;}
 </script>`;
 const page=path.join(root,'fixture.html');
 await fs.writeFile(page,source.replace('</body>','<script>'+lib+'</script>'+probe+'</body>'));
 const {stdout}=await exec(process.env.CHROMIUM||'chromium',['--headless','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+path.join(root,'profile'),'--window-size=390,844','--dump-dom',page],{timeout:35000,maxBuffer:12*1024*1024});
 assert.match(stdout,/data-edit-test="PASS"/,stdout.match(/<body[^>]*>/)?.[0]);
 assert.match(stdout,/data-edit-count="2"/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('real Chromium: reopen, preserve provenance, idempotent import and conflict rejection',{skip:!fixture,timeout:60000},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'lbf-edit-persistence-'));
 try{
 const source=await fs.readFile(fixture,'utf8');
 const lib=await fs.readFile(new URL('./editorial-edit.js',import.meta.url),'utf8');
 const page=path.join(root,'fixture.html');
 const setup=`
 const sections=[...document.querySelectorAll('section.chapter[id]')].slice(0,2);
 const sources=Object.fromEntries(sections.map(s=>[s.id,{url:s.querySelector('.source-link a').href}]));
 const edit=window.__lbfEditorialEdit.install({book:'capable',edition:'fixture',revision:REV,sources});
 const q=s=>document.querySelector('#lbf-edit '+s);
 function select(p){const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);}
 function check(condition,message){if(!condition)throw Error(message);}
 `;
 async function phase(rev,body){
   await fs.writeFile(page,source.replace('</body>','<script>'+lib+'</script><script>try{'+setup.replace('REV',JSON.stringify(rev))+body+';document.body.dataset.persistTest="PASS"}catch(e){document.body.dataset.persistTest="FAIL";document.body.dataset.persistError=e.message}</script></body>'));
   const {stdout}=await exec(process.env.CHROMIUM||'chromium',['--headless','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+path.join(root,'profile'),'--window-size=390,844','--dump-dom',page],{timeout:25000,maxBuffer:12*1024*1024});
   assert.match(stdout,/data-persist-test="PASS"/,stdout.match(/<body[^>]*>/)?.[0]);
 }
 await phase('old-revision',`
 select(sections[0].querySelectorAll('p')[2]);q('[data-edit]').click();
 q('[data-panel] textarea').value='Intention durable';q('[data-add]').click();
 const saved=edit.handoff();check(saved.notes.length===1,'first note');
 localStorage.setItem('test-export',JSON.stringify(saved));
 select(sections[1].querySelectorAll('p')[2]);q('[data-edit]').click();
 const draft=q('[data-panel] textarea');draft.value='Brouillon interrompu';draft.dispatchEvent(new Event('input'));q('[data-fold]').click();
 `);
 await phase('new-revision',`
 const saved=JSON.parse(localStorage.getItem('test-export')),batch=edit.handoff();
 check(batch.notes.length===1&&batch.notes[0].id===saved.notes[0].id,'note restored');
 check(batch.notes[0].target.revision==='old-revision','original revision');
 check(document.getElementById('lbf-edit-content').hidden,'fold restored');q('[data-fold]').click();
 check(q('[data-panel] textarea').value==='Brouillon interrompu'&&!q('[data-panel]').hidden,'draft restored');
 check(q('[data-target]').textContent.includes('version antérieure'),'stale draft shown');
 check(edit.importBatch(saved)===0,'idempotent import');
 const conflict=structuredClone(saved);conflict.notes[0].intention='different';
 let rejected=false;try{edit.importBatch(conflict)}catch{rejected=true}check(rejected,'conflict rejected');
 const other=structuredClone(saved);other.notes[0].id=crypto.randomUUID();
 check(edit.importBatch(other)===1,'new import');
 check(edit.handoff().notes.length===2,'two notes');
 q('[data-add]').click();check(edit.handoff().notes.length===3,'draft converted');
 `);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
