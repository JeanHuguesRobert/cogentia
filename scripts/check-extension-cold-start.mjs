#!/usr/bin/env node
// Opt-in Reality Test: a real isolated Chromium profile and loopback gateway.
// No existing browser, profile, tab, credential or production gateway touched.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createNavigator} from './lib/navigation-assistant/cognitive-navigator.js';
import {createNavigatorServer} from './ops/cognitive-navigator.mjs';
import {createTabMemoryStore,tabMemoryRef} from './lib/navigation-assistant/tab-memory.js';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createNavigationGateway} from './ops/navigation-assistant-gateway.js';
import {createGatewaySession} from './lib/navigation-assistant/gateway-session.js';
import {compileUidStructure,projectElementTarget,callUidFormFill} from './lib/browser-element-target.js';
import {compileNonSecretDraftPreparation} from './lib/browser-form-script.js';
import {installNavigationExtension,releaseFiles,runtimeFiles} from './ops/install-navigation-extension.mjs';

const baseline=process.argv[2];
assert.match(baseline||'',/^[a-f0-9]{40}$/,'explicit published baseline required');
const repo=resolve(new URL('..',import.meta.url).pathname);
const read=(rev,file)=>execFileSync('git',['-C',repo,'show',rev+':browser-extension/'+file]);
const oldVersion=JSON.parse(read(baseline,'manifest.json')).version;
const repairLegacy=process.argv.includes('--repair-legacy');
const desired=execFileSync('git',['-C',repo,'rev-parse','refs/remotes/origin/main'],{encoding:'utf8'}).trim();
const dir=await mkdtemp(join(tmpdir(),'extension-cold-reality-'));
const installedDir=join(dir,'extension'),profile=join(dir,'profile');
const gateway=createNavigationGateway({instance:'cold-reality-fixture'});
let browser,session,fixtureSite,navigatorServer;
const id='isolated-cold-reality';
async function observed(predicate){
 for(let i=0;i<80;i++){
  const inventory=await session.call('browser.instances');
  const peer=inventory.browsers.find(p=>p.browser_instance_id===id);
  if(predicate(peer))return peer;
  if(browser&&browser.exitCode!==null)throw Error('isolated Chromium exited '+browser.exitCode);
  await delay(250);
 }
 throw Error('browser observation timed out');
}
function launch(){
 const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-sync','--disable-component-update','--user-data-dir='+profile,'--disable-extensions-except='+installedDir,'--load-extension='+installedDir,'about:blank'];
 if(process.argv.includes('--navigator'))args.unshift('--remote-debugging-port=0');
 browser=spawn(process.env.CHROMIUM_BIN||'/usr/bin/chromium',args,{stdio:['ignore','ignore','pipe']});
 browser.stderr.on('data',()=>{});
}
async function eventually(fn,label){for(let i=0;i<60;i++){const value=await fn();if(value)return value;await delay(100);}throw Error('fixture_timeout:'+label);}
// Only the synthetic Navigator page, never a personal browser or provider page.
async function checkNavigatorUi(base,token,target,writeNext){
 const port=await eventually(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null;}},'CDP port');
 const ui=await eventually(async()=>{const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return targets.find(t=>t.url===base+'/');},'Navigator page');
 const ws=new WebSocket(ui.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});let seq=0;
 function evalUi(expression){return new Promise((resolve,reject)=>{const id=++seq;const onMessage=e=>{const x=JSON.parse(e.data);if(x.id!==id)return;clearTimeout(timer);ws.removeEventListener('message',onMessage);if(x.error||x.result?.exceptionDetails)reject(Error(x.error?.message||x.result.exceptionDetails.text));else resolve(x.result.result.value);};const timer=setTimeout(()=>{ws.removeEventListener('message',onMessage);reject(Error('UI fixture timeout'));},4000);ws.addEventListener('message',onMessage);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true,userGesture:true}}));});}
 try{
  await eventually(()=>evalUi("document.getElementById('login')?.hidden===false"),'login rendered');
  await evalUi(`document.getElementById('session-code').value=${JSON.stringify(token)};document.getElementById('login').requestSubmit();true`);
  await eventually(()=>evalUi("document.querySelectorAll('.tab').length>=3"),'tab inventory rendered');
  await evalUi("document.getElementById('mode').value='sites';document.getElementById('mode').dispatchEvent(new Event('change'));true");
  await eventually(()=>evalUi("[...document.querySelectorAll('h2')].some(h=>h.textContent==='127.0.0.1')"),'site projection rendered');
  await evalUi("document.getElementById('query').value='Fixture B';document.getElementById('query').dispatchEvent(new Event('input'));true");
  await eventually(()=>evalUi("document.querySelectorAll('.tab').length===1 && document.querySelector('.tab').textContent==='Fixture B'"),'search rendered');
  await eventually(()=>evalUi("document.querySelector('.memory summary')?.textContent.includes('Fixture Agent A')"),'initial memory author');
  await eventually(()=>evalUi("document.querySelector('#memo .memo-card')?.textContent.includes('initial note')"),'compact working note');
  await evalUi("document.querySelector('.memory').open=true;document.querySelector('.memory .bind').click();true");
  await eventually(()=>evalUi("document.getElementById('binding-text').value.includes('node scripts/ops/tab-memory.mjs read isolated-cold-reality ') && !document.getElementById('binding').hidden"),'explicit binding prepared');
  await evalUi("document.getElementById('binding-close').click();true");
  await evalUi("document.querySelector('.memory').open=true;true");
  await eventually(()=>evalUi("document.querySelector('.memory pre')?.textContent.includes('initial note')"),'memory content rendered');
  writeNext();
  await evalUi("document.getElementById('refresh').click();true");
  await eventually(()=>evalUi("document.querySelector('.memory summary')?.textContent.includes('Fixture Agent B') && document.querySelector('.memory pre')?.textContent.includes('updated note') && document.querySelector('.memory').textContent.includes('Fixture Agent A') && document.getElementById('recent').textContent.includes('Fixture Agent B') && document.querySelector('#memo .memo-card')?.textContent.includes('updated note')"),'fresh state and both contributions');
  // Exercise the new single-gesture composition with a refused clipboard first.
  // Override only this synthetic fixture's Clipboard object, then restore it.
  await evalUi("window.fixtureWrite=Object.getOwnPropertyDescriptor(navigator.clipboard,'writeText');Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:()=>Promise.reject(new Error('fixture clipboard refusal'))});document.querySelector('.memory').open=true;document.querySelector('.memory .init').click();true");
  await eventually(()=>evalUi("!busy && document.getElementById('binding-status').textContent.includes('Copie automatique indisponible')"),'clipboard refusal without navigation');
  assert.equal((await session.call('tabs.list',{browser_instance_id:id})).tabs.find(t=>t.id===target.id)?.active,false);
  await eventually(()=>evalUi("!busy && document.getElementById('status').textContent.includes('Copie manuelle nécessaire')"),'fallback refresh complete');
  await eventually(()=>evalUi("document.hasFocus()"),'fixture Navigator focused before copy');
  // Grant clipboard read/write only to the loopback fixture in its disposable profile.
  await new Promise((resolve,reject)=>{const id=++seq;const onMessage=e=>{const x=JSON.parse(e.data);if(x.id!==id)return;clearTimeout(timer);ws.removeEventListener('message',onMessage);if(x.error)reject(Error(x.error.message));else resolve();};const timer=setTimeout(()=>{ws.removeEventListener('message',onMessage);reject(Error('fixture permission timeout'));},4000);ws.addEventListener('message',onMessage);ws.send(JSON.stringify({id,method:'Browser.grantPermissions',params:{origin:base,permissions:['clipboardReadWrite','clipboardSanitizedWrite']}}));});
  await evalUi("if(window.fixtureWrite)Object.defineProperty(navigator.clipboard,'writeText',window.fixtureWrite);else delete navigator.clipboard.writeText;document.getElementById('binding-close').click();document.querySelector('.memory').open=true;document.querySelector('.memory .init').click();true");
  try{await eventually(async()=>{const x=await session.call('tabs.list',{browser_instance_id:id});return x.tabs.find(t=>t.id===target.id)?.active;},'native selection after actual clipboard write');}catch(e){console.error('fixture diagnostic',await evalUi("JSON.stringify({status:document.getElementById('status').textContent,binding:document.getElementById('binding-status').textContent,busy,focus:document.hasFocus()})"));throw e;}
  await eventually(()=>evalUi("!busy && document.getElementById('binding-status').textContent.includes('Consigne copiée et onglet activé')"),'successful combined action');
  assert.equal(await evalUi("document.getElementById('binding-text').value.includes('AGENTS.shared.md') && document.getElementById('binding-text').value.includes('brief all') && document.getElementById('binding-text').value.includes('node scripts/ops/tab-memory.mjs read isolated-cold-reality ')"),true);
  // Return to the fixture Navigator and verify the actual clipboard payload.
  const list=(await session.call('tabs.list',{browser_instance_id:id})).tabs;
  const uiTab=list.find(t=>t.url===base+'/');assert(uiTab);
  await session.call('tabs.activate',{browser_instance_id:id,tabId:uiTab.id});
  await eventually(()=>evalUi("document.hasFocus()"),'fixture Navigator focused');
  assert.equal(await evalUi("navigator.clipboard.readText().then(s=>s===document.getElementById('binding-text').value)"),true);

 }finally{ws.close();}
}
async function stop(){
 if(!browser)return;
 const child=browser;
 browser=null;
 if(child.exitCode!==null||child.signalCode!==null)return;
 const exited=once(child,'exit');
 child.kill('SIGTERM');
 await Promise.race([exited,delay(5000)]);
 if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await exited;}
}
try{
 await mkdir(installedDir);
 if(repairLegacy){
  const published=releaseFiles(repo,desired);
  for(const f of runtimeFiles)await writeFile(join(installedDir,f),published[f]);
  await writeFile(join(installedDir,'.cogentia-extension-revision.json'),JSON.stringify({schema:'cogentia.extension-install/v1',installed_revision:desired,pending_revision:null}));
 }else for(const [f,data] of Object.entries(releaseFiles(repo,baseline)))await writeFile(join(installedDir,f),data);
 await writeFile(join(installedDir,'endpoint.json'),JSON.stringify({endpoint:'ws://127.0.0.1:18776/extension',browser_instance_id:id}));
 await gateway.listen(18776,['127.0.0.1']);
 session=await createGatewaySession('ws://127.0.0.1:18776/assistant',{timeoutMs:3000});
 if(!repairLegacy){
  launch();
  const first=await observed(p=>p?.extension_version===oldVersion);
  console.log(JSON.stringify({phase:'before_close',version:first.extension_version}));
  await stop();await observed(p=>!p);
 }
 console.log(JSON.stringify({phase:repairLegacy?'legacy_partial_install':'browser_closed'}));
 const result=await installNavigationExtension({repo,installedDir,baseline,fetchMain:false});
 assert.equal(result.state,repairLegacy?'files_repaired':'files_installed');
 assert.notEqual(result.installed_version,oldVersion);
 await observed(p=>!p);
 console.log(JSON.stringify({phase:'installed_while_closed',...result}));
 launch();
 const after=await observed(p=>p?.extension_version===result.installed_version);
 assert.equal(after.reload_pending,undefined);
 console.log(JSON.stringify({phase:'cold_start_verified',version:after.extension_version,reload_supported:after.reload_supported}));
 if(process.argv.includes('--navigator')){
  const published=releaseFiles(repo,desired),pid=browser.pid;
  fixtureSite=createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><title>Fixture '+(req.url==='/a'?'A':'B')+'</title>Local test'+(req.url==='/a'?'<form onsubmit="window.fixtureSubmissions=(window.fixtureSubmissions||0)+1;return false"><textarea></textarea><div contenteditable="true"><p><br></p></div><div contenteditable="true">Existing draft</div><button type="submit">Send</button></form>':''));});
  await new Promise(resolve=>fixtureSite.listen(0,'127.0.0.1',resolve));
  const site='http://127.0.0.1:'+fixtureSite.address().port;
  const a=(await session.call('tabs.create',{browser_instance_id:id,url:site+'/a',active:true})).tab;
  const b=(await session.call('tabs.create',{browser_instance_id:id,url:site+'/b',active:true})).tab;
  const memoryRoot=join(dir,'memory');await mkdir(memoryRoot,{mode:0o700});const memory=createTabMemoryStore(memoryRoot);const ref=tabMemoryRef(id,{id:b.id,url:site+'/b'});memory.patch(ref,{revision:0,patch:{summary:'initial note'},declared_author:'Fixture Agent A',source_ref:'fixture:A'});
  const navigator=createNavigator({memory,connect:()=>createGatewaySession('ws://127.0.0.1:18776/assistant',{timeoutMs:3000})});
  const {server,token,generation}=createNavigatorServer({navigator});navigatorServer=server;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port,auth={authorization:'Bearer '+token,'x-navigator-generation':generation};
  const get=async(mode,q='')=>{const r=await fetch(base+'/api/tabs?'+new URLSearchParams({mode,q}),{headers:auth});assert.equal(r.status,200);return r.json();};
  let windows;for(let i=0;i<30;i++){windows=await get('windows');if(windows.groups.flatMap(g=>g.tabs).some(t=>t.id===a.id&&t.title==='Fixture A')&&windows.groups.flatMap(g=>g.tabs).some(t=>t.id===b.id&&t.title==='Fixture B'))break;await delay(100);}
  assert(windows.groups.flatMap(g=>g.tabs).some(t=>t.id===a.id&&t.title==='Fixture A'));
  // Exercise the new library recipe only against our synthetic page.
  // Existing browser transport and exact UID, no new extension methods.
  await session.call('tabs.activate',{browser_instance_id:id,tabId:a.id});
  const fixtureUrl=site+'/a';
  const inspect=await session.withTabLease(id,a.id,peer=>peer.call('page.evaluate',{
    browser_instance_id:id,tabId:a.id,expectedUrl:fixtureUrl,code:compileUidStructure(fixtureUrl)}));
  const prepare=async(index,text,fieldKind)=>{
    const target=projectElementTarget(inspect.value,index,id,a.id);
    assert(target);
    return callUidFormFill({session,target,expectedUrl:fixtureUrl,code:compileNonSecretDraftPreparation({
      elementTarget:target,expectedUrl:fixtureUrl,text,fieldKind,allowLoopbackFixture:true})});
  };
  const plain=await prepare(0,'Fixture plain draft','plain');
  assert.equal(plain.ok,true);assert.equal(plain.submitted,false);
  const duplicate=await prepare(0,'Must not replace','plain');
  assert.equal(duplicate.reason,'existing_draft_preserved');
  const rich=await prepare(1,'Fixture rich draft','contenteditable');
  assert.equal(rich.ok,true);assert.equal(rich.submitted,false);
  const existing=await prepare(2,'Must not replace','contenteditable');
  assert.equal(existing.reason,'existing_draft_preserved');
  const contents=await session.withTabLease(id,a.id,peer=>peer.call('page.evaluate',{
    browser_instance_id:id,tabId:a.id,expectedUrl:fixtureUrl,
    code:"({plain:document.querySelector('textarea').value,rich:Array.from(document.querySelectorAll('[contenteditable=true]')).map(e=>e.innerText.trim()),submissions:window.fixtureSubmissions||0})"}));
  assert.deepEqual(contents.value,{plain:'Fixture plain draft',rich:['Fixture rich draft','Existing draft'],submissions:0});
  console.log(JSON.stringify({phase:'generic_draft_preparation_verified',empty_fields_prepared:2,existing_drafts_preserved:2,submission_count:0,fixture_only:true}));
  await session.call('tabs.activate',{browser_instance_id:id,tabId:b.id});
  const browsers=await get('browsers');assert.equal(browsers.browsers[0].browser_id,id);assert.equal(browsers.groups[0].label,id);
  const sites=await get('sites');assert(sites.groups.some(g=>g.label==='127.0.0.1'&&g.tabs.some(t=>t.id===a.id)&&g.tabs.some(t=>t.id===b.id)));
  const filtered=await get('sites','Fixture A');assert.deepEqual(filtered.groups.flatMap(g=>g.tabs).map(t=>t.id),[a.id]);
  const action=await fetch(base+'/api/activate',{method:'POST',headers:{...auth,origin:base,'content-type':'application/json'},body:JSON.stringify({revision:filtered.revision,tabId:a.id,browser_id:id})});
  assert.equal(action.status,200);assert.equal((await action.json()).ok,true);
  const final=(await session.call('tabs.list',{browser_instance_id:id})).tabs;assert.equal(final.find(t=>t.id===a.id).active,true);assert.equal(final.find(t=>t.id===b.id).active,false);
  await session.call('tabs.create',{browser_instance_id:id,url:base+'/',active:true});
  await checkNavigatorUi(base,token,b,()=>createTabMemoryStore(memoryRoot).patch(ref,{revision:1,patch:{summary:'updated note'},declared_author:'Fixture Agent B',source_ref:'fixture:B'}));
  for(const [f,bytes] of Object.entries(published))assert((await readFile(join(installedDir,f))).equals(bytes),'extension file unchanged: '+f);
  assert.equal(browser.pid,pid);assert.equal(browser.exitCode,null);const live=await observed(p=>p?.extension_version===result.installed_version);assert.equal(live.reload_pending,undefined);
  console.log(JSON.stringify({phase:'server_navigator_verified',extension_version:live.extension_version,unchanged_runtime_files:Object.keys(published).length,browser_pid_unchanged:true,server_projections:['windows','sites','search'],native_activation_verified:true,actual_ui_verified:true,tab_memory_history_ui_verified:true,compact_memo_and_binding_ui_verified:true,initialize_resume_clipboard_verified:true,clipboard_refusal_no_activation_verified:true}));
 }
}finally{
 await stop();
 if(navigatorServer)await new Promise(resolve=>navigatorServer.close(resolve));
 if(fixtureSite)await new Promise(resolve=>fixtureSite.close(resolve));
 session?.close();
 await gateway.close();
 await rm(dir,{recursive:true,force:true});
}
