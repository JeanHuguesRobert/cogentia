#!/usr/bin/env node
/** Opt-in isolated Chromium fixture. No user browser, provider pages or live bridge. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createNavigationGateway} from './ops/navigation-assistant-gateway.js';
import {createGatewaySession} from './lib/navigation-assistant/gateway-session.js';
import {createNavigator,observeBrowserInventory,observeNavigatorConversationTurn} from './lib/navigation-assistant/cognitive-navigator.js';
import {prepareConversationExit,executeConversationExit} from './lib/navigation-assistant/conversation-exit.js';
import {createNavigatorServer} from './ops/cognitive-navigator.mjs';
import {createTabMemoryStore,tabMemoryRef} from './lib/navigation-assistant/tab-memory.js';
import {createNavigatorConcurrencyObserver} from './lib/navigation-assistant/conversation-concurrency.js';
const stage=await fs.mkdtemp(path.join(os.tmpdir(),'cognitive-switch-fixture-'));
const root=fileURLToPath(new URL('../browser-extension/',import.meta.url));
const extension=path.join(stage,'extension'),profile=path.join(stage,'profile');
let child,ws,server,gateway,observer,session,coreServer;
async function until(fn,label){for(let i=0;i<80;i++){const value=await fn();if(value)return value;await delay(100);}throw Error('fixture_timeout:'+label);}
try{
 await fs.cp(root,extension,{recursive:true});
 // Exercise the new dynamic library with the actual previously published
 // extension, not a manifest-version spoof. Only the isolated copy changes.
 const legacy=process.argv.includes('--extension-1.0.38');
 if(legacy){
  const revision='5b6f1a05^';
  for(const name of ['background.js','manifest.json','title-projection.js']){
   await fs.writeFile(path.join(extension,name),execFileSync('git',['show',revision+':browser-extension/'+name],{cwd:path.dirname(root)}));
  }
 }
 gateway=createNavigationGateway({instance:'concurrency-fixture'});
 await gateway.listen(0,['127.0.0.1']);
 const address='ws://127.0.0.1:'+gateway._bound[0].address().port;
 const manifestPath=path.join(extension,'manifest.json'),manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
 manifest.host_permissions.push(address+'/*');
 manifest.content_security_policy.extension_pages+=' '+address;
 await fs.writeFile(manifestPath,JSON.stringify(manifest));
 await fs.writeFile(path.join(extension,'endpoint.json'),JSON.stringify({endpoint:address+'/extension',browser_instance_id:'concurrency-fixture'}));
 server=http.createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(req.url==='/work/4'?'<html><head><meta charset="utf-8"><title>Fixture InoxProlog</title></head><body><main><div><h4 data-conversation-role="user">Vous avez dit :</h4><div data-user-message-bubble>Question avec accent é</div></div><div><h4 data-conversation-role="assistant">ChatGPT a dit :</h4><div data-response-body>Réponse locale</div></div><div><h4 data-conversation-role="assistant">ChatGPT a dit :</h4><div data-response-body><div data-dil-render-failed>Impossible de charger cette réponse</div></div></div></main></body></html>':'<!doctype html><title>Fixture '+req.url+'</title><h1>Local synthetic work</h1>');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=n=>`http://127.0.0.1:${server.address().port}/work/${n}`;
 child=spawn(process.env.CHROMIUM||'chromium',['--headless=new','--user-data-dir='+profile,'--disable-extensions-except='+extension,'--load-extension='+extension,'--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--no-proxy-server','about:blank'],{stdio:'ignore'});
 const port=await until(async()=>{if(child.exitCode!==null)throw Error('chromium_exited');try{return (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null;}},'chromium');
 const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();ws=new WebSocket(v.webSocketDebuggerUrl);
 await new Promise((ok,err)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',err,{once:true});});
 let seq=0;const waiting=new Map();ws.addEventListener('message',e=>{const x=JSON.parse(e.data);if(x.id&&waiting.has(x.id)){const f=waiting.get(x.id);waiting.delete(x.id);clearTimeout(f.timer);x.error?f.reject(Error(x.error.message)):f.resolve(x.result);}});
 function send(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{waiting.delete(id);reject(Error('CDP timeout: '+method));},4000);waiting.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
 const targets=async()=>(await send('Target.getTargets')).targetInfos;
 async function attach(t){const {sessionId}=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true});await send('Runtime.enable',{},sessionId);return sessionId;}
 async function ev(sid,expression,userGesture=false){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture},sid);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 const worker=await until(async()=>(await targets()).find(t=>t.type==='service_worker'&&t.url.endsWith('/background.js')),'extension worker');
 const sid=await attach(worker);const sw=expr=>ev(sid,expr);
 await until(async()=>await sw('typeof chrome!=="undefined" && !!chrome.runtime'),'worker startup');
 const action=await sw('chrome.runtime.getManifest().action');assert.equal(action.default_popup,'cognitive-switch.html');
 const extUrl=new URL('cognitive-switch.html',worker.url).href;
 async function active(){return await sw('chrome.tabs.query({active:true,lastFocusedWindow:true}).then(t=>t[0])');}
 async function makeTab(n){const t=await sw(`chrome.tabs.create({url:${JSON.stringify(url(n))},active:true})`);await until(async()=>await sw(`chrome.tabs.get(${t.id}).then(t=>t.status==="complete")`),'tab load');return t;}
 async function popup(){await sw('chrome.action.openPopup()');const target=await until(async()=>(await targets()).find(t=>t.url===extUrl),'popup');const id=await attach(target);const evalPopup=(e,gesture=false)=>ev(id,e,gesture);await until(async()=>await evalPopup('document.getElementById("count")?.textContent!=="" && !!document.getElementById("current")?.textContent'),'popup ready');return {target,evalPopup};}
 async function closePopup(p){await send('Target.closeTarget',{targetId:p.target.targetId});await until(async()=>!(await targets()).some(t=>t.targetId===p.target.targetId),'popup close');}
 async function bind(p,n,state){await p.evalPopup(`document.getElementById('ref').value='https://github.com/fixture/project/issues/${n}';document.getElementById('label').value='Work ${n}';document.getElementById('state').value=${JSON.stringify(state)};document.getElementById('bind').requestSubmit()`);await until(async()=>await p.evalPopup("document.getElementById('status').textContent.includes('enregistrée')"),'association');}
 const first=await makeTab(1);let p=await popup();assert.match(await p.evalPopup("document.getElementById('current').textContent"),/Fixture/);await bind(p,1,'waiting');await closePopup(p);
 const second=await makeTab(2);p=await popup();await bind(p,2,'ready');assert.equal(await p.evalPopup("document.getElementById('next').disabled"),true);await closePopup(p);
 const third=await makeTab(3);p=await popup();assert.equal(await p.evalPopup("document.getElementById('count').textContent"),'2');assert.equal(await p.evalPopup("document.getElementById('next').disabled"),false);
 await p.evalPopup("document.getElementById('next').click();true");await until(async()=>(await active())?.id===second.id,'next-ready activation');
 // Actual browser popup closes on tab change. Explicitly close only if still open.
 if((await targets()).some(t=>t.targetId===p.target.targetId))await closePopup(p);
 p=await popup();await p.evalPopup("const s=document.querySelector('[aria-label=\"État : Work 1\"]');s.value='ready';s.dispatchEvent(new Event('change'));true");await until(async()=>await p.evalPopup("!document.getElementById('next').disabled"),'manual ready');await p.evalPopup("document.getElementById('next').click();true");await until(async()=>(await active())?.id===first.id,'rotation activation');
 if((await targets()).some(t=>t.targetId===p.target.targetId))await closePopup(p);
 // Reopening retains both user-authored states, with no change to unrelated third tab.
 p=await popup();assert.equal(await p.evalPopup("document.querySelector('[aria-label=\"État : Work 1\"]').value"),'ready');assert.equal(await p.evalPopup("document.querySelector('[aria-label=\"État : Work 2\"]').value"),'ready');assert.equal(await sw(`chrome.tabs.get(${third.id}).then(t=>t.url)`),url(3));
 // Cognitive Resume: explicitly import a synthetic brief for Work 1.
 const sample={schema:'cogentia.resume-brief/v1',work_ref:'https://github.com/fixture/project/issues/1',as_of:'2026-12-23T12:00:00Z',source_ref:'https://github.com/fixture/project/issues/1#issuecomment-1',summary:'Fixture checkpoint',next:'Verify the next step',blocker:'Waiting for fixture review'};
 await p.evalPopup("[...document.querySelectorAll('.entry')].find(x=>x.querySelector('strong').textContent==='Work 1').querySelectorAll('button')[1].click();true");
 await p.evalPopup(`document.getElementById('resume-input').value=${JSON.stringify(JSON.stringify(sample))};document.getElementById('resume-import').requestSubmit();true`);
 await until(async()=>await p.evalPopup("document.getElementById('status').textContent.includes('importé')"),'brief import');
 assert.match(await p.evalPopup("document.getElementById('resume-content').textContent"),/Fixture checkpoint/);
 assert.match(await p.evalPopup("document.getElementById('resume-preview').textContent"),/Verify the next step/);
 assert.equal(await p.evalPopup("document.getElementById('resume-source').href"),sample.source_ref);
 await p.evalPopup(`document.getElementById('resume-input').value=${JSON.stringify(JSON.stringify({...sample,work_ref:'https://github.com/fixture/project/issues/2'}))};document.getElementById('resume-import').requestSubmit();true`);
 await until(async()=>await p.evalPopup("document.getElementById('status').textContent.includes('resume_work_mismatch')"),'brief mismatch refused');
 await closePopup(p);p=await popup();assert.match(await p.evalPopup("document.getElementById('resume-preview').textContent"),/Verify the next step/);
 await p.evalPopup("[...document.querySelectorAll('.entry')].find(x=>x.querySelector('strong').textContent==='Work 1').querySelectorAll('button')[1].click();true");
 assert.match(await p.evalPopup("document.getElementById('resume-content').textContent"),/Waiting for fixture review/);
 await p.evalPopup("document.getElementById('resume-delete').click();true");await until(async()=>await p.evalPopup("document.getElementById('resume-content').textContent.includes('Aucun bref')"),'brief removal');
 assert.equal((await active()).id,first.id);assert.equal(await sw(`chrome.tabs.get(${third.id}).then(t=>t.url)`),url(3));
 console.log('PASS: isolated Chromium popup, persisted associations, waiting skipped, explicit ready, real tab activation, rotation, unrelated tab unchanged, resume import/mismatch/persistence/removal');
 // Native side panel: open from the existing popup using an explicit fixture gesture.
 const panelUrl=new URL('cognitive-panel.html',extUrl).href;
 await p.evalPopup("document.getElementById('open-panel').click();true",true);
 const panelTarget=await until(async()=>(await targets()).find(t=>t.url===panelUrl),'native side panel target');
 const panelSid=await attach(panelTarget);const panel=e=>ev(panelSid,e,true);
 await until(async()=>await panel("document.querySelectorAll('.tab-item').length>=4"),'panel inventory');
 assert.equal(await panel("document.getElementById('native-tabs').hidden"),false);
 assert.equal(await panel(`!!document.querySelector('[data-tab-id="${third.id}"]')`),true);
 await panel("const s=document.getElementById('tab-order');s.value='cognitive';s.dispatchEvent(new Event('change'));true");
 assert.equal(await panel("document.querySelector('.tab-title').textContent"),'Work 1');
 await panel("{const s=document.getElementById('tab-order');s.value='alphabetical';s.dispatchEvent(new Event('change'));}true");
 assert.deepEqual(await panel("[...document.querySelectorAll('.tab-title')].map(x=>x.textContent).filter(x=>/^Work [12]$/.test(x))"),['Work 1','Work 2']);
 assert.deepEqual(await panel("[...document.querySelectorAll('.tab-group')].map(x=>x.textContent)"),['Tous les onglets']);

 await panel("{const s=document.getElementById('tab-search');s.value='Work 2';s.dispatchEvent(new Event('input'));}true");
 assert.equal(await panel("document.querySelectorAll('.tab-item').length"),1);
 await panel("document.querySelector('.tab-title').click();true");await until(async()=>(await active())?.id===second.id,'panel activation');
 await panel("{const s=document.getElementById('tab-search');s.value='';s.dispatchEvent(new Event('input'));}true");
 await sw(`chrome.tabs.update(${third.id},{active:true})`);await until(async()=>await panel(`document.querySelector('[data-tab-id="${third.id}"]').classList.contains('selected')`),'external tab selection reflected');
 await panel(`document.querySelector('[data-tab-id="${third.id}"] [aria-label^="Épingler"]').click();true`);await until(async()=>await sw(`chrome.tabs.get(${third.id}).then(t=>t.pinned)`),'pin');
 await until(async()=>await panel("!document.getElementById('new-tab').disabled"),'pin settled');
 const previousIds=await sw('chrome.tabs.query({}).then(ts=>ts.map(t=>t.id))');
 await panel("document.getElementById('new-tab').click();true");
 const newId=await until(async()=>{const t=await active();return t&&!previousIds.includes(t.id)&&t.status==='complete'&&!t.pendingUrl?t.id:null;},'new tab ready');
 await until(async()=>await panel(`document.querySelector('[data-tab-id="${newId}"] [aria-label^="Fermer"]')?.disabled===false`),'new tab actionable');
 // A user-confirmed close (synthetic confirmation response) exercises the real tabs API.
 await panel(`{const original=window.confirm;window.confirm=()=>true;document.querySelector('[data-tab-id="${newId}"] [aria-label^="Fermer"]').click();window.confirm=original;}true`);
 await until(async()=>await sw(`chrome.tabs.get(${newId}).then(()=>false,()=>true)`),'close confirmed');
 await until(async()=>await panel(`document.querySelector('[data-tab-id="${first.id}"] [aria-label^="Descendre"]')?.disabled===false`),'close settled');
 const beforeMove=await sw(`chrome.tabs.get(${first.id}).then(t=>t.index)`);
 await panel(`document.querySelector('[data-tab-id="${first.id}"] [aria-label^="Descendre"]').click();true`);
 await until(async()=>await sw(`chrome.tabs.get(${first.id}).then(t=>t.index===${beforeMove+1})`),'physical move');
 await panel("document.getElementById('close-panel').click();true");await until(async()=>!(await targets()).some(t=>t.targetId===panelTarget.targetId),'panel close');
 p=await popup();await p.evalPopup("document.getElementById('open-panel').click();true",true);const reopened=await until(async()=>(await targets()).find(t=>t.url===panelUrl),'panel reopen');const reopenedSid=await attach(reopened);await until(async()=>await ev(reopenedSid,"document.querySelectorAll('.tab-item').length>=4"),'reopened inventory');assert.equal(await ev(reopenedSid,"document.getElementById('tab-order').value"),'alphabetical');
 console.log('PASS: native side panel, full inventory, cognitive order/search, activation, event sync, pin, create, close, move, hide/reopen with persisted order');
 // Legacy closure uses actual sidePanel.setOptions with no close method.
 await ev(reopenedSid,`import(chrome.runtime.getURL('side-panel-controls.js')).then(m=>m.hidePanel({setOptions:x=>chrome.sidePanel.setOptions(x)},0));true`);
 await until(async()=>!(await targets()).some(t=>t.targetId===reopened.targetId),'legacy panel close');
 p=await popup();await until(async()=>await p.evalPopup("!document.getElementById('open-panel').disabled"),'legacy panel re-enabled');
 await p.evalPopup("document.getElementById('open-panel').click();true",true);
 const exportPanel=await until(async()=>(await targets()).find(t=>t.url===panelUrl),'legacy panel reopen');
 const exportSid=await attach(exportPanel);
 const fixtureTab=await sw(`chrome.tabs.create({url:${JSON.stringify(url(4))},active:false})`);
 await until(async()=>await sw(`chrome.tabs.get(${fixtureTab.id}).then(t=>t.status==='complete')`),'conversation fixture loaded');
 const activeBeforeExport=(await active()).id;
 const downloads=path.join(stage,'downloads');await fs.mkdir(downloads);
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,eventsEnabled:true});
 // Exercise the identical bundled extractor and download helper via the actual
 // Chromium scripting API, using a local fixture instead of a provider URL.
 const exportResult=await ev(exportSid,`(async()=>{
   const m=await import(chrome.runtime.getURL('conversation-markdown.js'));
   const r=await chrome.scripting.executeScript({target:{tabId:${fixtureTab.id},frameIds:[0]},func:m.readRenderedConversation,args:[${JSON.stringify(url(4))}]});
   const result=m.conversationMarkdown(r[0].result);
   m.requestMarkdownDownload(result);
   return {count:result.count,failed:result.failed,filename:result.filename};
 })()`,true);
 assert.deepEqual(exportResult,{count:3,failed:1,filename:'Fixture InoxProlog.md'});
 const markdown=await until(async()=>{try{return await fs.readFile(path.join(downloads,exportResult.filename),'utf8')}catch{return null;}},'local Markdown download');
 assert.match(markdown,/Question avec accent é[\s\S]*Réponse locale[\s\S]*Rendu de la réponse en échec/);
 assert.equal((await active()).id,activeBeforeExport);
 console.log('PASS: real legacy hide/reopen; fixed extractor in inactive synthetic tab; normal UTF-8 Markdown download on disk; failed render preserved; active tab unchanged');


 // Local synthetic provider navigation: intercept every request in the two
 // fixture targets. No real ChatGPT account, network or user conversation.
 const fixtures=new Map();
 ws.addEventListener('message',e=>{
   const x=JSON.parse(e.data);if(x.method!=='Fetch.requestPaused'||!fixtures.has(x.sessionId))return;
   const f=fixtures.get(x.sessionId),p=x.params;
   const response=p.request.url===f.url
     ?send('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'}],body:Buffer.from(f.html).toString('base64')},x.sessionId)
     :send('Fetch.failRequest',{requestId:p.requestId,errorReason:'BlockedByClient'},x.sessionId);
   response.catch(()=>{});
 });
 async function conversationFixture(branch){
   const initial='data:text/html,concurrency-'+branch;
   const tab=await sw(`chrome.tabs.create({url:${JSON.stringify(initial)},active:true})`);
   const target=await until(async()=>(await targets()).find(t=>t.url===initial),'fixture target '+branch);
   const id=await attach(target);
   const url=branch==='EXIT'?'https://chatgpt.com/c/12345678-1234-1234-1234-123456789def':
    'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc?'+(branch==='A'?'src=history_search':'utm_source=chatgpt.com');
   const html='<html><head><title>Dynamic fixture '+branch+'</title></head><body><main><div><h4 data-conversation-role="user" data-message-id="u1">Question</h4><div data-user-message-bubble>Question avec accent é</div></div><div data-chatgpt-search-message-ids="r-'+branch+'"><h4 data-conversation-role="assistant">Response</h4><div data-response-body>Réponse dynamique</div></div><textarea id="prompt-textarea"></textarea></main></body></html>';
   fixtures.set(id,{url,html});
   await send('Fetch.enable',{patterns:[{urlPattern:'*'}]},id);
   await send('Page.navigate',{url},id);
   await until(async()=>await ev(id,'location.href==='+JSON.stringify(url)+'&&!!document.querySelector("#prompt-textarea")'),'fixture loaded '+branch);
   return {id,tab};
 }
 const a=await conversationFixture('A');
 const b=await conversationFixture('B');
 async function banner(id){
   return ev(id,"(()=>{const h=document.querySelector('[data-cogentia-conversation-concurrency]'),b=h?.querySelector('button');if(!h||!b)return null;const r=b.getBoundingClientRect();return {text:h.innerText,x:r.x+r.width/2,y:r.y+r.height/2};})()");
 }
 session=await createGatewaySession(address+'/assistant',{timeoutMs:4000});
 await until(async()=>(await session.call('browser.instances')).browsers.some(p=>p.browser_instance_id==='concurrency-fixture'&&p.extension_version===manifest.version),'real gateway registration');
 // The exact same loaded extension, with a new Core-side recipe.
 const extensionOrigin=worker.url.split('/').slice(0,3).join('/');
 const memoryDir=path.join(stage,'memory');await fs.mkdir(memoryDir,{mode:0o700});
 const memory=createTabMemoryStore(memoryDir);
 const core=createNavigatorServer({navigator:createNavigator({memory,connect:()=>createGatewaySession(address+'/assistant',{timeoutMs:4000})}),panelOrigins:[extensionOrigin]});
 coreServer=core.server;await new Promise(resolve=>coreServer.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+coreServer.address().port,auth={authorization:'Bearer '+core.token,'x-navigator-generation':core.generation};
 const view=await fetch(base+'/api/tabs?mode=browsers',{headers:auth}).then(r=>r.json());
 const target=view.groups.flatMap(g=>g.tabs).find(t=>t.id===a.tab.id);
 assert.equal(target.conversation_export,true);
 const request={revision:view.revision,tabId:target.id,browser_id:target.browser_id};
 const post=(origin,headers=auth)=>fetch(base+'/api/conversation-download',{method:'POST',headers:{...headers,origin,'content-type':'application/json'},body:JSON.stringify(request)});
 assert.equal((await post('https://elsewhere.test')).status,403);
 assert.equal((await post(base,{})).status,401);
 const currentBefore=(await active()).id;
 const response=await post(base);assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{requested:true,browser_id:'concurrency-fixture',count:2,failed:0});
 const dynamicMarkdown=await until(async()=>{try{return await fs.readFile(path.join(downloads,'Dynamic fixture A.md'),'utf8')}catch{return null;}},'dynamic Markdown file on disk');
 assert.match(dynamicMarkdown,/Question avec accent é[\s\S]*Réponse dynamique/);
 assert.equal((await active()).id,currentBefore);
 assert.equal((await post(base)).status,409);
 assert.equal((await session.call('browser.instances')).browsers[0].extension_version,manifest.version);
 console.log('PASS: Core dynamic Markdown export through actual authenticated HTTP/Gateway, source-browser download on disk, no tab activation or extension reload');
 observer=createNavigatorConcurrencyObserver({connect:()=>createGatewaySession(address+'/assistant',{timeoutMs:4000}),memory,pollMs:1000,ttlMs:10000});
 observer.start();
 const warning=await until(async()=>{const v=await banner(b.id);return v?.text.includes('Risque de fork')?v:null;},'different rendered boundaries warning');
 assert.equal(await ev(b.id,"document.querySelector('[data-cogentia-conversation-concurrency]').getAttribute('data-cogentia-conversation-concurrency')"),'core');
 const nativeTitles=()=>session.call('tabs.list',{browser_instance_id:'concurrency-fixture'}).then(r=>r.tabs.filter(t=>[a.tab.id,b.tab.id].includes(t.id)));
 await until(async()=>{const t=await nativeTitles();return t.length===2&&t.every(t=>t.title.startsWith('! '));},'both native title markers');
 assert.equal((await active()).id,b.tab.id);
 await ev(a.id,"document.title='Provider rewrite';true");
 await until(async()=>(await nativeTitles()).find(t=>t.id===a.tab.id)?.title==='! Provider rewrite','inactive title rewritten');
 await ev(a.id,"const n=document.createElement('title');n.textContent='Replacement title';document.querySelector('title').replaceWith(n);true");
 await until(async()=>(await nativeTitles()).find(t=>t.id===a.tab.id)?.title==='! Replacement title','title element replaced');
 const titleTab=(await nativeTitles()).find(t=>t.id===a.tab.id);
 const ref=tabMemoryRef('concurrency-fixture',titleTab);
 memory.patch(ref,{revision:0,patch:{work_ref:'https://github.com/fixture/project/issues/341',related_work_refs:['https://github.com/fixture/other/issues/285','https://github.com/fixture/project/issues/402'],summary:'Qualified',next:'Resume'},declared_author:'Fixture'});
 await until(async()=>{const t=await nativeTitles();return t.length===2&&t.every(t=>!t.title.startsWith('! '));},'shared binding removes both markers');
 await ev(a.id,"document.title='After binding';true");
 await until(async()=>(await nativeTitles()).find(t=>t.id===a.tab.id)?.title==='After binding','bound title stays normal');
 assert.equal((await active()).id,b.tab.id);
 console.log('PASS: native active/inactive titles, provider rewrite and title replacement, shared binding removes prefix without changing the active tab');

 // The local observer must detect a real DOM transition in an inactive
 // fixture without a resident poll of the response, and clear on viewing.
 await until(async()=>await ev(a.id,"!!window.__cogentiaConversationAttention"),'inactive attention sensor');
 await ev(a.id,"document.querySelector('main').insertAdjacentHTML('beforeend','<div><h4 data-conversation-role=\"user\" data-message-id=\"u2\">Question suivante</h4></div><div data-transcript-key=\"assistant-u2\"><div id=\"attention-answer\"><h4 data-conversation-role=\"assistant\">Réponse</h4></div></div><button data-testid=\"stop-button\">Stop</button>');true");
 await until(async()=>await ev(a.id,"window.__cogentiaConversationAttention.status().generating"),'local generation observed');
 await ev(a.id,"document.querySelector('[data-testid=stop-button]').remove();const answer=document.getElementById('attention-answer');answer.setAttribute('data-final-response','');answer.setAttribute('data-chatgpt-search-message-ids','r-new');answer.parentElement.setAttribute('data-local-conversation-final-assistant','');true");
 await until(async()=>(await nativeTitles()).find(t=>t.id===a.tab.id)?.title==='! After binding','new completed response in inactive tab');
 assert.equal((await active()).id,b.tab.id);
 await sw(`chrome.tabs.update(${a.tab.id},{active:true})`);
 await until(async()=>(await nativeTitles()).find(t=>t.id===a.tab.id)?.title==='After binding','consulted response clears marker');
 await ev(a.id,"document.querySelector('main').querySelector('[data-transcript-key=assistant-u2]').previousElementSibling.remove();document.querySelector('[data-transcript-key=assistant-u2]').remove();true");
 // A trusted click on the native stop control must prevent a completion
 // notification even when the provider subsequently renders final markers.
 await ev(a.id,"document.querySelector('main').insertAdjacentHTML('beforeend','<div><h4 data-conversation-role=\"user\" data-message-id=\"u3\">Question interrompue</h4></div><div data-transcript-key=\"assistant-u3\"><div id=\"stopped-answer\"><h4 data-conversation-role=\"assistant\">Réponse partielle</h4></div></div><button data-testid=\"stop-button\">Stop</button>');true");
 await until(async()=>await ev(a.id,"window.__cogentiaConversationAttention.status().generating"),'stop generation observed');
 const stopPoint=await ev(a.id,"(()=>{const b=document.querySelector('[data-testid=stop-button]');b.scrollIntoView();const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
 await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...stopPoint},a.id);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...stopPoint},a.id);
 await until(async()=>await ev(a.id,"window.__cogentiaConversationAttention.status().stopped"),'trusted stop observed');
 await sw(`chrome.tabs.update(${b.tab.id},{active:true})`);
 await ev(a.id,"(()=>{document.querySelector('[data-testid=stop-button]').remove();const answer=document.getElementById('stopped-answer');answer.setAttribute('data-final-response','');answer.setAttribute('data-chatgpt-search-message-ids','r-stopped');answer.parentElement.setAttribute('data-local-conversation-final-assistant','');return true;})()");
 await until(async()=>!await ev(a.id,"window.__cogentiaConversationAttention.status().generating"),'stopped response rendered');
 assert.equal(await ev(a.id,"window.__cogentiaConversationAttention.status().pending"),false);
 assert.equal((await nativeTitles()).find(t=>t.id===a.tab.id)?.title,'After binding');
 await ev(a.id,"document.querySelector('main').querySelector('[data-transcript-key=assistant-u3]').previousElementSibling.remove();document.querySelector('[data-transcript-key=assistant-u3]').remove();true");
 console.log('PASS: local response completion marks inactive native tab; viewing clears attention; trusted stop does not notify even with final markers');

 // The projected warning must evolve without a browser-extension release.
 await ev(b.id,"document.querySelector('[data-chatgpt-search-message-ids]').setAttribute('data-chatgpt-search-message-ids','r-A');true");
 await until(async()=>{const v=await banner(b.id);return v?.text.includes('plusieurs instances');},'same-boundary projection');
 await ev(b.id,"document.querySelector('[data-chatgpt-search-message-ids]').setAttribute('data-chatgpt-search-message-ids','r-B');true");
 await until(async()=>{const v=await banner(b.id);return v?.text.includes('Risque de fork');},'changed dynamic projection');
 assert.equal((await session.call('browser.instances')).browsers[0].extension_version,manifest.version);
 // Reinject the generic observer twice into the already open page. The
 // isolated-world listener must remain singular.
 await sw(`Promise.all([1,2].map(()=>chrome.scripting.executeScript({target:{tabId:${b.tab.id},frameIds:[0]},files:["page-observe.js"]})))`);

 // A programmatically generated click is not an operator gesture.
 await ev(b.id,"document.querySelector('[data-cogentia-conversation-concurrency] button').click();true");
 await delay(350);assert.equal((await active()).id,b.tab.id);
 const {x,y}=await until(async()=>{const v=await banner(b.id);return v?.text.includes('Risque de fork')?v:null;},'stable warning button');
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1},b.id);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1},b.id);
 await until(async()=>(await active()).id===a.tab.id,'explicit peer activation');
 await sw(`chrome.tabs.remove(${b.tab.id})`);
 await until(async()=>!(await banner(a.id)),'warning disappears after peer closes');
 console.log('PASS: dynamic Core alert via actual gateway and extension, ignored synthetic click, trusted activation, cleanup; no provider requests and no extension reload');

 // Actual compact view in the native side panel; same application and server
 // as the extended view. Use only a temporary profile and loopback service.
 const coreTab=await sw(`chrome.tabs.create({url:${JSON.stringify(base+'/')},active:true})`);
 const coreTarget=await until(async()=>(await targets()).find(t=>t.url===base+'/'),'extended Core target');
 const coreSid=await attach(coreTarget);
 await until(()=>ev(coreSid,"document.getElementById('login')?.hidden===false"),'extended login');
 assert.equal(await ev(coreSid,"document.getElementById('inventory').hidden"),true);
 assert.match(await ev(coreSid,"document.getElementById('session-command').textContent"),/--session-code/);
 await ev(coreSid,"document.getElementById('session-code').value='bad';document.getElementById('login').requestSubmit();true");
 assert.match(await ev(coreSid,"document.getElementById('login-feedback').textContent"),/64 caractères/);
 await ev(coreSid,"document.getElementById('session-code').value='0'.repeat(64);document.getElementById('login').requestSubmit();true");
 await until(()=>ev(coreSid,"document.getElementById('login-feedback').textContent.includes('refusé')"),'rejected session feedback');
 assert.equal(await ev(coreSid,"document.getElementById('inventory').hidden && sessionStorage.getItem('navigator-session')===null"),true);
 await ev(coreSid,`document.getElementById('session-code').value=${JSON.stringify(core.token)};document.getElementById('login').requestSubmit();true`);
 await until(()=>ev(coreSid,"document.querySelectorAll('.tab').length>0"),'extended inventory');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false},coreSid);
 const layout=await ev(coreSid,"(()=>{const a=document.getElementById('workspace-tabs').getBoundingClientRect(),b=document.getElementById('workspace-context').getBoundingClientRect();return {display:getComputedStyle(document.getElementById('workspace')).display,sideBySide:b.left>a.right,wide:document.body.clientWidth>1000}})()");
 assert.deepEqual(layout,{display:'grid',sideBySide:true,wide:true});
 await send('Emulation.setDeviceMetricsOverride',{width:700,height:900,deviceScaleFactor:1,mobile:false},coreSid);
 assert.equal(await ev(coreSid,"getComputedStyle(document.getElementById('workspace')).display"),'block');
 await send('Emulation.clearDeviceMetricsOverride',{},coreSid);
 console.log('PASS: responsive extended workspace, inventory and context side by side at desktop width and stacked at narrow width');
 assert.equal(await ev(coreSid,"document.getElementById('inventory').hidden"),false);
 console.log('PASS: first login instructions, hidden unauthenticated inventory, invalid and refused code feedback, successful authentication');
 await until(()=>ev(coreSid,"document.getElementById('refresh-feedback').dataset.state==='ok'"),'initial refresh feedback');
 assert.match(await ev(coreSid,"document.getElementById('refresh-last').textContent"),/Dernière lecture automatique.*onglet.*1\/1 navigateurs/);
 await ev(coreSid,"window.fixtureFetch=window.fetch;window.fetch=async(...args)=>{if(String(args[0]).startsWith('/api/tabs?'))await new Promise(r=>setTimeout(r,350));return window.fixtureFetch(...args)};document.getElementById('refresh').click();true");
 assert.equal(await ev(coreSid,"document.getElementById('refresh').disabled && document.getElementById('refresh-feedback').dataset.state==='pending'"),true);
 await until(()=>ev(coreSid,"!document.getElementById('refresh').disabled && document.getElementById('refresh-feedback').textContent.includes('manuelle terminée')"),'manual refresh feedback');
 const lastRead=await ev(coreSid,"document.getElementById('refresh-last').textContent");
 assert.match(lastRead,/Dernière lecture manuelle/);
 await ev(coreSid,"window.fetch=async(...args)=>String(args[0]).startsWith('/api/tabs?')?new Response(JSON.stringify({error:'fixture_offline'}),{status:503}):window.fixtureFetch(...args);document.getElementById('refresh').click();true");
 await until(()=>ev(coreSid,"document.getElementById('refresh-feedback').dataset.state==='error'"),'failed refresh feedback');
 assert.equal(await ev(coreSid,"document.getElementById('refresh-last').textContent"),lastRead);
 assert.equal(await ev(coreSid,"document.querySelectorAll('#groups .tab').length>0 && !document.getElementById('refresh').disabled"),true);
 await ev(coreSid,"window.fetch=window.fixtureFetch;document.getElementById('refresh').click();true");
 await until(()=>ev(coreSid,"document.getElementById('refresh-feedback').dataset.state==='ok'"),'refresh recovery');
 console.log('PASS: manual inventory refresh pending, completion, timestamp, failed read preserves prior observation, recovery');
 const issueLabelsExpression="[...document.querySelectorAll('#groups .tab-issues')].map(e=>[...e.children].map(c=>[c.textContent,c.className])).find(a=>a[0]?.[0]==='project#341')";
 const expectedIssueLabels=[['project#341','primary'],['other#285','related'],['project#402','related']];
 assert.deepEqual(await ev(coreSid,issueLabelsExpression),expectedIssueLabels);
 await ev(coreSid,"{const q=document.getElementById('query');q.value='#285';q.dispatchEvent(new Event('input'));}true");
 await until(async()=>await ev(coreSid,"document.querySelectorAll('#groups .tab').length===1 && ![...document.querySelectorAll('#groups .tab')].some(b=>!b.textContent.includes('other#285'))"),'related issue search');
 await ev(coreSid,"{const q=document.getElementById('query');q.value='';q.dispatchEvent(new Event('input'));}true");
 await until(()=>ev(coreSid,"document.querySelectorAll('#groups .tab').length>2"),'restore inventory');
 const createdUrl=url(91);const countBefore=await sw('chrome.tabs.query({}).then(t=>t.length)');
 await ev(coreSid,`{document.getElementById('new-web-tab').open=true;document.getElementById('create-tab-url').value=${JSON.stringify(createdUrl)};document.getElementById('create-tab-active').checked=false;document.getElementById('create-tab-form').requestSubmit();}true`);
 const createdTab=await until(async()=>await sw(`chrome.tabs.query({}).then(t=>t.find(x=>x.url===${JSON.stringify(createdUrl)}))`),'Core created native web tab');
 assert.equal(createdTab.active,false);assert.equal(await sw('chrome.tabs.query({}).then(t=>t.length)'),countBefore+1);
 await until(()=>ev(coreSid,"document.getElementById('status').textContent.includes('Onglet ouvert') && !document.getElementById('refresh').disabled"),'creation receipt');
 if(!legacy){
  const clickClose="[...document.querySelectorAll('#groups .close-tab')].find(x=>x.getAttribute('aria-label')==='Fermer : Fixture /work/91').click();true";
  await until(()=>ev(coreSid,"[...document.querySelectorAll('#groups .close-tab')].some(x=>x.getAttribute('aria-label')==='Fermer : Fixture /work/91')"),'new tab closable');
  const pinClick="[...document.querySelectorAll('#groups .organize-tab')].find(x=>x.getAttribute('aria-label')==='Épingler : Fixture /work/91').click();true";
  await until(()=>ev(coreSid,"[...document.querySelectorAll('#groups .organize-tab')].some(x=>x.getAttribute('aria-label')==='Épingler : Fixture /work/91'&&!x.disabled)"),'new tab pin control');
  await ev(coreSid,pinClick);await until(async()=>await sw(`chrome.tabs.get(${createdTab.id}).then(t=>t.pinned)`),'Core pin native');
  await until(()=>ev(coreSid,"[...document.querySelectorAll('#groups .organize-tab')].some(x=>x.getAttribute('aria-label')==='Désépingler : Fixture /work/91'&&!x.disabled)"),'unpin control');
  await ev(coreSid,"[...document.querySelectorAll('#groups .organize-tab')].find(x=>x.getAttribute('aria-label')==='Désépingler : Fixture /work/91').click();true");
  await until(async()=>await sw(`chrome.tabs.get(${createdTab.id}).then(t=>!t.pinned)`),'Core unpin native');
  const moveLabel=await until(()=>ev(coreSid,"[...document.querySelectorAll('#groups .organize-tab')].find(x=>x.getAttribute('aria-label').startsWith('Déplacer à ')&&x.getAttribute('aria-label').endsWith(' : Fixture /work/91')&&!x.disabled)?.getAttribute('aria-label')"),'move control');
  const initialIndex=await sw(`chrome.tabs.get(${createdTab.id}).then(t=>t.index)`),delta=moveLabel.includes('gauche')?-1:1;
  await ev(coreSid,`[...document.querySelectorAll('#groups .organize-tab')].find(x=>x.getAttribute('aria-label')===${JSON.stringify(moveLabel)}).click();true`);
  await until(async()=>await sw(`chrome.tabs.get(${createdTab.id}).then(t=>t.index===${initialIndex+delta})`),'Core physical reorder');
  await until(()=>ev(coreSid,"document.getElementById('status').textContent.includes('Onglet déplacé')&&!document.getElementById('refresh').disabled"),'organization receipt');
  console.log('PASS: Core pin/unpin and physical reorder through leased shared native implementation');

  await ev(coreSid,clickClose);assert.equal(await ev(coreSid,"document.getElementById('close-tab-dialog').open"),true);
  await ev(coreSid,"document.getElementById('close-tab-cancel').click();true");assert.equal(await sw(`chrome.tabs.get(${createdTab.id}).then(t=>!!t)`),true);
  await ev(coreSid,clickClose);await ev(coreSid,"document.getElementById('close-tab-confirm').click();true");
  await until(async()=>await sw(`chrome.tabs.query({}).then(t=>!t.some(x=>x.id===${createdTab.id}))`),'Core closed exact web tab');
  await until(()=>ev(coreSid,"document.getElementById('status').textContent.includes('Onglet fermé')"),'close receipt');
 }else await sw(`chrome.tabs.remove(${createdTab.id})`);
 console.log('PASS: Core creates a native web tab in selected browser; current bridge exact close with cancel/confirm, no provider mutation');

 await fs.writeFile(path.join(extension,'endpoint.json'),JSON.stringify({endpoint:address+'/extension',browser_instance_id:'concurrency-fixture',navigator_url:base+'/'}));
 // Reopen the already tested native shell after selecting the new local route.
 const oldPanel=(await targets()).find(t=>t.url===panelUrl);
 if(oldPanel){const oldSid=await attach(oldPanel);await ev(oldSid,"document.getElementById('close-panel').click();true",true);await until(async()=>!(await targets()).some(t=>t.targetId===oldPanel.targetId),'old panel closed');}
 p=await popup();await p.evalPopup("document.getElementById('open-panel').click();true",true);
 const newPanel=await until(async()=>(await targets()).find(t=>t.url===panelUrl),'shared Core panel target');
 const newSid=await attach(newPanel);
 await until(()=>ev(newSid,"document.getElementById('core-panel-frame')?.src"),'compact frame route');
 assert.equal(await ev(newSid,"document.getElementById('core-panel-frame').src"),base+'/panel');
 const frameTarget=await until(async()=>(await targets()).find(t=>t.url===base+'/panel'),'embedded Core target');
 const frameSid=await attach(frameTarget);
 await until(()=>ev(frameSid,"document.documentElement.dataset.surface==='panel'"),'compact shared HTML');
 assert.equal(await ev(frameSid,"getComputedStyle(document.getElementById('workspace')).display"),'block');
 // Session reuse is preferred; if the browser partitions storage, qualify
 // the same existing login without making a new session or touching parent.
 await delay(500);
 const reused=await ev(frameSid,"document.getElementById('controls').hidden===false");
 if(!reused)await ev(frameSid,`document.getElementById('session-code').value=${JSON.stringify(core.token)};document.getElementById('login').requestSubmit();true`);
 await until(()=>ev(frameSid,"document.querySelectorAll('.tab').length>0"),'compact authenticated inventory');
 assert.deepEqual(await ev(frameSid,issueLabelsExpression),expectedIssueLabels);
 console.log('PASS: principal and related issue labels in both Core views, search by secondary Issue number');
 await until(()=>ev(newSid,"document.getElementById('core-panel-status').textContent===''"),'native frame ready');
 if(!legacy){
  const panelCreatedUrl=url(92);
  await ev(frameSid,`{document.getElementById('new-web-tab').open=true;document.getElementById('create-tab-url').value=${JSON.stringify(panelCreatedUrl)};document.getElementById('create-tab-active').checked=false;document.getElementById('create-tab-form').requestSubmit();}true`);
  const panelCreated=await until(async()=>await sw(`chrome.tabs.query({}).then(t=>t.find(x=>x.url===${JSON.stringify(panelCreatedUrl)}))`),'compact created native tab');
  const panelRow=`#groups [data-tab-id="${panelCreated.id}"]`;
  await until(()=>ev(frameSid,`!!document.querySelector(${JSON.stringify(panelRow+' .organize-tab:not(:disabled)')})`),'compact organization control');
  const pinPanel=()=>ev(frameSid,`document.querySelector(${JSON.stringify(panelRow+' .organize-tab')}).click();true`);
  await pinPanel();await until(async()=>await sw(`chrome.tabs.get(${panelCreated.id}).then(t=>t.pinned)`),'compact native pin');
  await until(()=>ev(frameSid,`document.getElementById('status').textContent.includes('Onglet épinglé')&&!document.getElementById('refresh').disabled`),'compact pin receipt');
  await pinPanel();await until(async()=>await sw(`chrome.tabs.get(${panelCreated.id}).then(t=>!t.pinned)`),'compact native unpin');
  await until(()=>ev(frameSid,`!!document.querySelector(${JSON.stringify(panelRow+' .close-tab:not(:disabled)')})`),'compact close control');
  await ev(frameSid,`document.querySelector(${JSON.stringify(panelRow+' .close-tab')}).click();true`);
  assert.equal(await ev(frameSid,"document.getElementById('close-tab-dialog').open"),true);
  await ev(frameSid,"document.getElementById('close-tab-confirm').click();true");
  await until(async()=>await sw(`chrome.tabs.query({}).then(t=>!t.some(x=>x.id===${panelCreated.id}))`),'compact closed native tab');
  await until(()=>ev(frameSid,"document.getElementById('status').textContent.includes('Onglet fermé') && !document.getElementById('refresh').disabled"),'compact close receipt');
  console.log('PASS: shared compact Core creates and confirms exact native close inside iframe');
 }
 // Independent view snapshots: refreshing extended view does not break
 // the compact view's previously observed selection.
 await ev(coreSid,"document.getElementById('refresh').click();true");
 await until(()=>ev(coreSid,"document.querySelectorAll('.tab').length>0"),'extended refresh');
 await ev(frameSid,"[...document.querySelectorAll('.tab')].find(x=>x.textContent==='Fixture /work/1').click();true");
 await until(async()=>(await active())?.id===first.id,'activation from compact shared application');
 await ev(newSid,"[...document.querySelectorAll('#core-panel-switch button')].find(x=>x.textContent==='Onglets locaux').click();true");
 assert.equal(await ev(newSid,"document.getElementById('native-panel-local').hidden"),false);
 assert.equal(await ev(newSid,"document.getElementById('core-panel-frame').hidden"),true);
 assert.equal(await ev(newSid,"document.querySelector('[aria-label=\"État : Work 1\"]').value"),'ready');
 await ev(newSid,"[...document.querySelectorAll('#core-panel-switch button')].find(x=>x.textContent==='Travaux (Core)').click();true");
 assert.equal(await ev(newSid,"document.getElementById('core-panel-frame').hidden"),false);
 console.log('PASS: actual native side panel embeds same authenticated Core application; independent selections and native fallback preserved; same-origin session reuse='+reused);
 // Generic native substrate on a synthetic local page only. The Core's
 // application-level ChatGPT scope and draft checks are tested separately.
 const cold=await sw(`chrome.tabs.create({url:${JSON.stringify(url(9))},active:false})`);
 await until(async()=>await sw(`chrome.tabs.get(${cold.id}).then(t=>t.status==='complete')`),'discard fixture loaded');
 const nativeBefore=await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'});
 assert.equal(nativeBefore.tabs.find(t=>t.id===cold.id).discarded,false);
 let changes=[];const off=session.onEvent(e=>{if(e.method==='page.discardChanged'&&e.params?.tab?.url===url(9))changes.push(e.params.tab.discarded);});
 await session.call('events.subscribe',{browser_instance_id:'concurrency-fixture',methods:['page.discardChanged']});
 const result=await session.withTabLease('concurrency-fixture',cold.id,peer=>peer.call('tabs.discard',{browser_instance_id:'concurrency-fixture',tabId:cold.id,expectedUrl:url(9)}));
 assert.equal(result.previousTabId,cold.id);assert.equal(result.tab.url,url(9));assert.equal(result.tab.discarded,true);
 const coldId=result.tab.id;
 assert.equal((await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'})).tabs.find(t=>t.id===coldId).discarded,true);
 await session.call('tabs.activate',{browser_instance_id:'concurrency-fixture',tabId:coldId,expectedUrl:url(9)});
 await until(async()=>await sw(`chrome.tabs.get(${coldId}).then(t=>!t.discarded&&t.status==='complete')`),'native wake');
 await until(async()=>changes.includes(false),'wake event');
 off();await session.call('events.unsubscribeAll');
 assert.equal((await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'})).tabs.find(t=>t.id===coldId).url,url(9));
 console.log('PASS: native tabs.discard, same URL, native replacement ID handled, observed wake event, activation reloads the document');
 // The preceding observation fixture is complete. Release its leases before
 // the independent exit fixture, rather than race two test actors.
 observer.stop();observer=null;
 if(!legacy){
 // Actual exit against a third, network-intercepted synthetic provider page.
 // This fixture owns the isolated browser and grants the exact close.
 const exiting=await conversationFixture('EXIT'),exitUrl='https://chatgpt.com/c/12345678-1234-1234-1234-123456789def';
 const exitRoot=path.join(stage,'exit-memory');await fs.mkdir(exitRoot,{mode:0o700});
 const exitMemory=createTabMemoryStore(exitRoot),exitRef=tabMemoryRef('concurrency-fixture',{id:exiting.tab.id,url:exitUrl});
 exitMemory.patch(exitRef,{revision:0,patch:{summary:'Fixture handoff preserved',work_ref:'https://github.com/fixture/project/issues/1'},declared_author:'Fixture'});
 await ev(exiting.id,"document.body.appendChild(Object.assign(document.createElement('button'),{id:'exit-fixture-stop'})).setAttribute('data-testid','stop-button');true");
 const observeExit=async()=>observeNavigatorConversationTurn(session,await observeBrowserInventory(session),exitUrl);
 const activeExit=await observeExit();assert.equal(activeExit.state,'generating');
 prepareConversationExit({memory:exitMemory,target:{browser_id:'concurrency-fixture',tab_id:exiting.tab.id,exact_url:exitUrl,conversation_ref:exitRef},
  boundary:activeExit,checkpointRef:'https://github.com/fixture/project/issues/1#issuecomment-1',revision:1});
 assert.equal((await executeConversationExit({memory:exitMemory,ref:exitRef,boundary:activeExit,admittedSession:session})).status,'waiting');
 await session.withTabLease('concurrency-fixture',exiting.tab.id,async peer=>{
  await assert.rejects(peer.call('tabs.close',{browser_instance_id:'concurrency-fixture',tabId:exiting.tab.id,expectedUrl:exitUrl+'?wrong=1'}));
 });
 assert((await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'})).tabs.some(t=>t.id===exiting.tab.id));
 await ev(exiting.id,"document.getElementById('exit-fixture-stop').remove();const r=document.querySelector('[data-conversation-role=assistant]').parentElement;r.setAttribute('data-final-response','');r.setAttribute('data-local-conversation-final-assistant','');true");
 const finalExit=await observeExit();assert.equal(finalExit.state,'completed_observed');
 assert.equal((await executeConversationExit({memory:exitMemory,ref:exitRef,boundary:finalExit})).status,'ready');
 const beforeExit=(await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'})).tabs.map(t=>t.id).sort((a,b)=>a-b);
 assert.deepEqual(await executeConversationExit({memory:exitMemory,ref:exitRef,boundary:finalExit,admittedSession:session}),{status:'closed',closedTabId:exiting.tab.id});
 const afterExit=(await session.call('tabs.list',{browser_instance_id:'concurrency-fixture'})).tabs.map(t=>t.id).sort((a,b)=>a-b);
 assert.deepEqual(afterExit,beforeExit.filter(id=>id!==exiting.tab.id));
 assert.equal(exitMemory.read(exitRef).value.conversation_disposition,'archive');
 assert.equal(exitMemory.read(exitRef).value.summary,'Fixture handoff preserved');
 console.log('PASS: actual isolated Chromium Conversation exit waits for final Turn, rejects mismatched native URL, closes exact tab, preserves archive and other tabs');
 }else console.log('PASS: dynamic title and response attention qualified with published extension 1.0.38; exit requires 1.0.39 for native URL check');




}finally{
 observer?.stop();session?.close();if(coreServer)await new Promise(resolve=>coreServer.close(resolve));
 if(ws)ws.close();if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(1500)]);if(child.exitCode===null)child.kill('SIGKILL');}
 if(gateway)await gateway.close();if(server)server.close();await fs.rm(stage,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
