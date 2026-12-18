import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {createNavigationGateway} from '../../ops/navigation-assistant-gateway.js';
import {createGatewaySession} from '../navigation-assistant/gateway-session.js';
import {listTabs,evaluateInTab} from '../../ops/navigation-assistant.js';
import {collectEditorialOutbox,CAPABLE_READER} from './editorial-navigation.mjs';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {receiveEditorialBatch} from './editorial-intake.mjs';
const url=CAPABLE_READER+'?edit=1';
test('collector refuses non-pilot target before accessing the browser',async()=>{
 await assert.rejects(collectEditorialOutbox({expectedUrl:'https://example.test/?edit=1'}),/explicit_editorial_edit_target_required/);
});
test('real Chromium, actual gateway RPC and SQLite: queue, lost return, retry, durable receipt',{skip:!process.env.LBF_EDIT_TEST_URL,timeout:60000},async()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-navigation-'));
 const browser=spawn(process.env.CHROMIUM||'chromium',['--headless','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+root,url],{stdio:'ignore'});
 const gate=createNavigationGateway({instance:'editorial-fixture'});
 let extension,session,repo,tab;
 try{
  const until=Date.now()+25000;
  while(Date.now()<until){
   try{
    const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];
    tab=(await listTabs('http://127.0.0.1:'+port)).find(t=>t.url===url);
    if(tab&&await evaluateInTab(tab,"Boolean(document.querySelector('#lbf-edit'))"))break;
   }catch{}
   tab=null;await delay(200);
  }
  assert.ok(tab,'public reader ready');
  // Exercise the new source in a disposable browser; production remains untouched.
  const source=await readFile(new URL('./site/editorial-edit.js',import.meta.url),'utf8');
  await evaluateInTab(tab,`(()=>{document.querySelector('#lbf-edit').remove();${source}
   const sec=document.querySelector('section.chapter[id]'),p=[...sec.querySelectorAll('p')].find(x=>x.textContent.trim().startsWith('En 1789'));
   if(!p)throw Error('missing fixture paragraph');
   window.__lbfEditorialEdit.install({book:'capable',edition:'fixture',revision:'a'.repeat(64),sources:{[sec.id]:{url:sec.querySelector('.source-link a').href,path:'projects/capable/manuscript/00-ouverture.md',sha256:'b'.repeat(64)}}});
   const r=document.createRange();r.selectNodeContents(p);getSelection().removeAllRanges();getSelection().addRange(r);
   const q=k=>document.querySelector('#lbf-edit [data-'+k+']');
   q('edit').click();q('panel').querySelector('textarea').value='SYNTHETIC TEST ONLY';q('add').click();
   return true;})()`);
  assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingBatch().notes.length'),0);
  await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-send]').click()");
  await gate.listen(0,['127.0.0.1']);
  const base='ws://127.0.0.1:'+gate._bound[0].address().port;
  extension=new WebSocket(base+'/extension');
  await new Promise((resolve,reject)=>{extension.once('open',resolve);extension.once('error',reject)});
  extension.send(JSON.stringify({jsonrpc:'2.0',method:'browser.register',params:{browser_instance_id:'editorial-fixture'}}));
  let dropReturn=true;
  extension.on('message',async raw=>{
    const req=JSON.parse(String(raw));
    if(req.method!=='page.evaluate')return;
    try{
      assert.equal(req.params.tabId,17);assert.equal(req.params.expectedUrl,url);
      if(dropReturn&&req.params.code.includes('applyReceipts')){dropReturn=false;throw Error('synthetic return failure');}
      const value=await evaluateInTab(tab,req.params.code);
      extension.send(JSON.stringify({jsonrpc:'2.0',id:req.id,result:{tab:{id:17,url},value}}));
    }catch{extension.send(JSON.stringify({jsonrpc:'2.0',id:req.id,error:{code:-32002,message:'fixture evaluation failed'}}));}
  });
  session=await createGatewaySession(base+'/assistant');
  repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'isolated.sqlite')});
  const context={origin_ref:'fixture-authenticated-ingress',work_ref:'fixture-work',owner_ref:'fixture-owner',book_id:'capable'};
  const input={session,browserId:'editorial-fixture',tabId:17,expectedUrl:url,receive:batch=>receiveEditorialBatch(batch,{repository:repo,context})};
  const first=await collectEditorialOutbox(input);
  assert.equal(first.status,'receipt_return_pending');assert.equal(repo.list().length,1);
  assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingBatch().notes.length'),1);
  const retry=await collectEditorialOutbox(input);
  assert.deepEqual(retry,{ok:true,status:'received_and_returned',received:1,returned:1});
  assert.equal(repo.list().length,1);
  assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingBatch().notes.length'),0);
  assert.equal(await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-list]').textContent.includes('Reçue par Cogentia')"),true);
  assert.equal((await collectEditorialOutbox(input)).status,'empty');
 }finally{
  repo?.close();session?.close();extension?.terminate();await gate.close().catch(()=>{});
  browser.kill();await new Promise(r=>{if(browser.exitCode!==null||browser.signalCode!==null)r();else browser.once('exit',r)});
  rmSync(root,{recursive:true,force:true});
 }
});
