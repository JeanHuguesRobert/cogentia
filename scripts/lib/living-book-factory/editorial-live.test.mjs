import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {listTabs,evaluateInTab} from '../../ops/navigation-assistant.js';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {receiveEditorialBatch,readEditorialPayload} from './editorial-intake.mjs';
import {collectEditorialOutbox} from './editorial-navigation.mjs';
import {prepareEditorialWork} from './editorial-source-resolution.mjs';
import {editorialContext} from './editorial-profiles.mjs';
const cases=[
 {book_id:'privai',url:'https://privai.acorsica.org/book.html',table:false},
 {book_id:'rise-and-fall',url:'https://riseandfall.baronsmariani.org/ressources/gaffory-annuaire.html',table:true}
];
for(const fixture of cases)test('live EDIT: '+fixture.book_id,{skip:process.env.LBF_EDIT_LIVE!=='1',timeout:45000},async()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-live-'));
 const url=fixture.url+'?edit=1';
 const browser=spawn(process.env.CHROMIUM||'chromium',['--headless','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+root,url],{stdio:'ignore'});
 let repo;
 try{
  let tab;
  const deadline=Date.now()+22000;
  while(Date.now()<deadline){
   try{
    const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];
    tab=(await listTabs('http://127.0.0.1:'+port)).find(t=>t.url===url);
    if(tab&&await evaluateInTab(tab,"Boolean(document.querySelector('#lbf-edit'))"))break;
   }catch{}
   tab=null;await delay(200);
  }
  assert.ok(tab,'published EDIT control ready');
  const batch=await evaluateInTab(tab,`(()=>{
   const q=k=>document.querySelector('#lbf-edit [data-'+k+']');
   if(${fixture.table}){
     const button=document.querySelector('[data-wiki-edit-table="table-1"]');
     if(!button)throw Error('table control absent');button.click();
   }else{
     const p=document.querySelector('article.chapter[id] .chapter-content p');
     if(!p)throw Error('chapter paragraph absent');
     const range=document.createRange();range.selectNodeContents(p);
     getSelection().removeAllRanges();getSelection().addRange(range);q('edit').click();
   }
   if(q('panel').hidden)throw Error('capture failed');
   q('panel').querySelector('textarea').value='REALITY TEST SYNTHETIC — do not modify any source';
   q('add').click();
   if(window.__lbfEditorialOutbox.pendingBatch().notes.length)throw Error('unrequested transmission');
   q('send').click();
   return window.__lbfEditorialOutbox.pendingBatch();
  })()`);
  assert.equal(batch.notes.length,1);const target=batch.notes[0].target;
  assert.equal(target.book,fixture.book_id);
  assert.equal(target.source.repository,'JeanHuguesRobert/barons-Mariani');
  assert.match(target.source.revision,/^[a-f0-9]{40}$/);
  if(fixture.table)assert.deepEqual(target.object,{type:'table',id:'table-1'});
  else assert.equal(target.object,undefined);
  repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'isolated.sqlite')});
  const profile={book_id:fixture.book_id,readers:[fixture.url]};
  const context=process.env.LBF_EDIT_REGISTRY?editorialContext(profile):{book_id:fixture.book_id,reader_urls:profile.readers,origin_ref:'isolated-test',owner_ref:'isolated-owner',work_ref:'isolated-work'};
  // Real browser and real CPS store. The lease adapter is deliberately local;
  // the existing separate gateway integration tests cover the network transport.
  const session={async withTabLease(browserId,tabId,fn){return fn({async call(method,p){
    assert.equal(method,'page.evaluate');assert.equal(p.expectedUrl,url);
    return {tab:{id:tabId,url},value:await evaluateInTab(tab,p.code)};
  }});}};
  const result=await collectEditorialOutbox({session,browserId:'isolated-fixture',tabId:1,expectedUrl:url,profiles:[profile],
    receive:(b,p)=>{assert.equal(p,profile);return receiveEditorialBatch(b,{repository:repo,context});}});
  assert.deepEqual(result,{ok:true,status:'received_and_returned',received:1,returned:1});
  assert.equal(repo.list().length,1);
  assert.deepEqual(readEditorialPayload(repo,repo.list()[0].id).target.object,target.object);
  assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingBatch().notes.length'),0);
  assert.equal(await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-list]').textContent.includes('Reçue par Cogentia')"),true);
  if(process.env.LBF_EDIT_REGISTRY){
    const work=prepareEditorialWork({registry:process.env.LBF_EDIT_REGISTRY,repository:repo,id:repo.list()[0].id,book:fixture.book_id});
    assert.equal(work.ok,true,JSON.stringify(work.qualification));
    assert.equal(work.qualification.status,'source_verified',JSON.stringify(work.qualification));
    if(fixture.table){
      assert.equal(work.qualification.route.direct_edit,false);
      assert.equal(work.qualification.route.inputs.length,2);
      assert.ok(work.qualification.route.generator);
    }else assert.equal(work.qualification.route.direct_edit,true);
    console.log('LIVE_EDIT_SOURCE_VERIFIED',fixture.book_id,work.qualification.route.kind);
  }
  console.log('LIVE_EDIT_RECEIPT_VERIFIED',fixture.book_id,target.source.path,fixture.table?'table-1':'text');
 }finally{
  repo?.close();browser.kill();await new Promise(r=>{if(browser.exitCode!==null||browser.signalCode!==null)r();else browser.once('exit',r)});
  rmSync(root,{recursive:true,force:true});
 }
});
