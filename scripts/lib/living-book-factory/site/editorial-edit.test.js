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
 select(p);q('[data-edit]').click();
 const expected=p.textContent;
 q('[data-panel] textarea').value='Test synthétique 1';q('[data-add]').click();
 select(p2);q('[data-edit]').click();q('[data-panel] textarea').value='Test synthétique 2';q('[data-add]').click();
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
