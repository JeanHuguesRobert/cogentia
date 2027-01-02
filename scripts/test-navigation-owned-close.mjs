import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {createNavigationGateway} from './ops/navigation-assistant-gateway.js';
import {createGatewaySession} from './lib/navigation-assistant/gateway-session.js';
import {createOwnedChatgptTabs} from '../browser-extension/owned-chatgpt-tabs.js';

test('live gateway requires a lease; reconnected extension rejects old ownership even for the same ID',async()=>{
 const gateway=createNavigationGateway({instance:'owned-test'});
 await gateway.listen(0,['127.0.0.1']);
 const port=gateway._bound[0].address().port;
 const url='ws://127.0.0.1:'+port, browser_instance_id='owned-test-browser';
 const sessions=[];
 let removals=0, forwarded=0;
 async function extension(){
   const peer=new WebSocket(url+'/extension');
   const owned=createOwnedChatgptTabs({tabs:{async create(p){return {id:42,...p};},
     async get(id){return {id,url:'https://chatgpt.com/'};},
     async remove(){removals++;}}});
   peer.on('message',async raw=>{
     const x=JSON.parse(raw);
     if(!['tabs.createOwned','tabs.closeOwned'].includes(x.method))return;
     forwarded++;
     try{const result=await (x.method==='tabs.createOwned'?owned.create(x.params):owned.close(x.params));
       peer.send(JSON.stringify({jsonrpc:'2.0',id:x.id,result}));}
     catch(e){peer.send(JSON.stringify({jsonrpc:'2.0',id:x.id,error:{code:-32028,message:e.message}}));}
   });
   await once(peer,'open');
   const registered=once(peer,'message');
   peer.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id}}));
   const [ack]=await registered;
   assert.equal(JSON.parse(ack).result.registered,true);
   return peer;
 }
 const opt={WebSocketClass:WebSocket,timeoutMs:1500};
 try{
   let peer=await extension();
   const creator=await createGatewaySession(url+'/assistant',opt);sessions.push(creator);
   const closer=await createGatewaySession(url+'/assistant',opt);sessions.push(closer);
   const newTab=()=>creator.call('tabs.createOwned',{browser_instance_id,url:'https://chatgpt.com/',active:false});
   const first=await newTab();
   const params={browser_instance_id,tabId:42,ownershipRef:first.ownershipRef};
   await assert.rejects(closer.call('tabs.closeOwned',params),/requires the current tab lease/);
   assert.equal(forwarded,1);
   const disconnected=once(peer,'close');
   peer.close();await disconnected;
   peer=await extension();
   const second=await newTab();
   assert.notEqual(first.ownershipRef,second.ownershipRef);
   await closer.withTabLease(browser_instance_id,42,async owner=>{
     await assert.rejects(owner.call('tabs.closeOwned',params),/not_current/);
     assert.equal(removals,0);
     assert.deepEqual(await owner.call('tabs.closeOwned',{...params,ownershipRef:second.ownershipRef}),{closedTabId:42});
   });
   assert.equal(removals,1);
 }finally{
   for(const s of sessions)s.close();
   await gateway.close();
 }
});

test('documentary provenance travels through the existing gateway and leased close',async()=>{
 const gateway=createNavigationGateway({instance:'documentary-ownership-fixture'});
 await gateway.listen(0,['127.0.0.1']);
 const url='ws://127.0.0.1:'+gateway._bound[0].address().port,id='fracta2-hosted';
 const documentUrl='https://www.sqlite.org/wal.html';
 const tabs=new Map([[8,{id:8,url:documentUrl,active:false}]]);
 const removed=[];
 const tracked=createOwnedChatgptTabs({tabs:{
  async create(p){const t={id:9,...p};tabs.set(9,t);return t},
  async get(n){return tabs.get(n)},
  async remove(n){removed.push(n);tabs.delete(n)}
 }});
 let ext,session;
 try{
  ext=new WebSocket(url+'/extension');await once(ext,'open');
  const ack=once(ext,'message');
  ext.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:id}}));
  assert.equal(JSON.parse((await ack)[0]).result.registered,true);
  ext.on('message',async raw=>{
   const x=JSON.parse(raw);
   try{
    let result;
    if(x.method==='tabs.createOwned')result=await tracked.create(x.params);
    else if(x.method==='tabs.closeOwned')result=await tracked.close(x.params);
    else if(x.method==='tabs.list')result={tabs:[...tabs.values()]};
    else throw Error('unexpected operation');
    ext.send(JSON.stringify({jsonrpc:'2.0',id:x.id,result}));
   }catch(e){ext.send(JSON.stringify({jsonrpc:'2.0',id:x.id,error:{code:-32028,message:e.message}}))}
  });
  const {createHostedBrowserCapabilities}=await import('./lib/hosted-browser-capabilities.js');
  const {navigationOpenContract}=await import('./lib/john-cop-navigation-contract.js');
  const caps=createHostedBrowserCapabilities({gateway:url+'/assistant',browserInstanceId:id});
  const contract=navigationOpenContract(caps.find(c=>c.name==='browser.hosted.interact'),
   caps.find(c=>c.name==='browser.hosted.inspect'));
  const r=await contract.capability.execute({action:'open',browser_instance_id:id,url:documentUrl,active:false,owned:true});
  assert.equal(r.tab.id,9);assert.equal(r.ownership_kind,'documentary');
  session=await createGatewaySession(url+'/assistant',{timeoutMs:1000});
  const params={browser_instance_id:id,tabId:9,ownershipRef:r.ownership_ref,kind:'documentary',expectedUrl:documentUrl};
  await assert.rejects(session.call('tabs.closeOwned',params),/requires the current tab lease/);
  await session.withTabLease(id,9,async peer=>{
   await assert.rejects(peer.call('tabs.closeOwned',{...params,kind:'chatgpt'}),/not_current/);
   assert.deepEqual(await peer.call('tabs.closeOwned',params),{closedTabId:9});
  });
  assert.deepEqual(removed,[9]);assert.equal(tabs.has(8),true);
 }finally{session?.close();ext?.terminate();await gateway.close()}
});

test('Fracta2 module refuses startup without opt-in and separate provider-channel configuration',async()=>{
 const {createMcpBrowserLifecycle}=await import('./ops/chatgpt-mcp-fifo-fracta2.mjs');
 await assert.rejects(createMcpBrowserLifecycle({browserInstanceId:'fracta2-hosted',env:{}}),/fifo_disabled/);
 await assert.rejects(createMcpBrowserLifecycle({browserInstanceId:'fracta2-hosted',
   env:{COGENTIA_MAGISTRAL_MCP_FIFO_ENABLE:'1'}}),/channel_or_transport_not_configured/);
});

test('reload is targeted, waits for idle, and is verified only by a new connection',async()=>{
 const gateway=createNavigationGateway({instance:'reload-test'});
 await gateway.listen(0,['127.0.0.1']);
 const url='ws://127.0.0.1:'+gateway._bound[0].address().port;
 const sessions=[],peers=[];
 let reloadCalls=0,mode='accept';
 async function connect(id,version,reloadSupported=true){
   const peer=new WebSocket(url+'/extension');peers.push(peer);
   await once(peer,'open');
   const ack=once(peer,'message');
   peer.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:id}}));
   assert.equal(JSON.parse((await ack)[0]).result.registered,true);
   peer.send(JSON.stringify({type:'bridge.hello',extensionVersion:version,protocolVersion:2,reloadSupported}));
   peer.on('message',raw=>{
     const x=JSON.parse(raw);
     if(x.method==='extension.reload'){
       reloadCalls++;
       assert.equal(id,'browser-a');
       assert.deepEqual(Object.keys(x.params),['expected_version']);
       peer.send(JSON.stringify(mode==='accept'?{jsonrpc:'2.0',id:x.id,result:{status:'reload_requested',expected_version:x.params.expected_version}}:{jsonrpc:'2.0',id:x.id,error:{code:-32028,message:'installed_extension_version_unconfirmed'}}));
     }
   });
   return peer;
 }
 async function waitVersion(session,id,expected){
   for(let i=0;i<60;i++){
     const found=(await session.call('browser.instances')).browsers.find(p=>p.browser_instance_id===id);
     if(found?.extension_version===expected)return found;
     await new Promise(r=>setTimeout(r,10));
   }
   assert.fail('version not observed');
 }
 try{
   let a=await connect('browser-a','1.0.20');
   await connect('browser-b','1.0.19',false);
   const session=await createGatewaySession(url+'/assistant',{WebSocketClass:WebSocket,timeoutMs:1000});sessions.push(session);
   await waitVersion(session,'browser-a','1.0.20');
   await waitVersion(session,'browser-b','1.0.19');
   await assert.rejects(session.call('extension.reload',{browser_instance_id:'browser-b',expected_version:'1.0.20'}),/reload unsupported/);
   const reload=(expected_version='1.0.21')=>session.call('extension.reload',{browser_instance_id:'browser-a',expected_version});
   assert.equal((await reload('1.0.20')).status,'current');
   await session.withTabLease('browser-a',42,async()=>assert.rejects(reload(),/browser busy/));
   assert.equal(reloadCalls,0);
   mode='refuse';await assert.rejects(reload(),/installed_extension_version_unconfirmed/);
   assert.equal((await waitVersion(session,'browser-a','1.0.20')).reload_pending,undefined);
   mode='accept';
   assert.equal((await reload()).status,'reload_requested');
   assert.equal((await waitVersion(session,'browser-a','1.0.20')).reload_pending,true);
   await assert.rejects(reload(),/reload in progress/);
   await assert.rejects(session.call('tabs.lease.acquire',{browser_instance_id:'browser-a',tabId:42}),/reload in progress/);
   assert.equal((await waitVersion(session,'browser-b','1.0.19')).reload_pending,undefined);
   const closed=once(a,'close');a.close();await closed;
   a=await connect('browser-a','1.0.21');
   const observed=await waitVersion(session,'browser-a','1.0.21');
   assert.equal(observed.reload_outcome,'verified');assert.equal(observed.reload_pending,undefined);
   assert.equal((await reload()).status,'current');assert.equal(reloadCalls,2);
   await reload('1.0.22');
   const closed2=once(a,'close');a.close();await closed2;
   await connect('browser-a','1.0.21');
   assert.equal((await waitVersion(session,'browser-a','1.0.21')).reload_outcome,'version_mismatch');
 }finally{
   for(const s of sessions)s.close();
   for(const p of peers)p.terminate();
   await gateway.close();
 }
});

test('local reconciliation covers cold startup, hot reload, busy, offline and uninstalled releases',async()=>{
 const {reconcileNavigationExtension}=await import('./ops/reconcile-navigation-extension.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'extension-convergence-'));
 const m=v=>JSON.stringify({name:'Cogentia Navigation Assistant',manifest_version:3,version:v});
 const desiredManifest=join(dir,'desired.json');
 await writeFile(desiredManifest,m('1.0.21'));
 const setInstalled=v=>writeFile(join(dir,'manifest.json'),m(v));
 await writeFile(join(dir,'endpoint.json'),JSON.stringify({endpoint:'ws://127.0.0.1:8776/extension',browser_instance_id:'local-test'}));
 let peers=[],calls=0,connections=0,closed=0;
 const connect=async endpoint=>{connections++;assert.equal(endpoint,'ws://127.0.0.1:8776/assistant');return {
  async call(method,params){
   if(method==='browser.instances')return {browsers:peers};
   assert.equal(method,'extension.reload');assert.deepEqual(params,{browser_instance_id:'local-test',expected_version:'1.0.21'});
   calls++;return {status:'reload_requested',expected_version:'1.0.21'};
  },close(){closed++;}
 };};
 const run=()=>reconcileNavigationExtension({installedDir:dir,desiredManifest,connect});
 const peer=patch=>({registered:true,browser_instance_id:'local-test',extension_version:'1.0.20',reload_supported:true,...patch});
 try{
  await setInstalled('1.0.20');
  assert.equal((await run()).state,'files_update_required');assert.equal(connections,0);
  await setInstalled('1.0.21');
  assert.equal((await run()).state,'awaiting_browser_connection');
  peers=[peer({extension_version:'1.0.21'})];
  assert.equal((await run()).state,'current');assert.equal(calls,0);
  peers=[peer({busy:true})];assert.equal((await run()).state,'deferred_busy');
  peers=[peer({reload_supported:false})];assert.equal((await run()).state,'bootstrap_required');
  peers=[peer({extension_version:'1.0.22'})];assert.equal((await run()).state,'downgrade_not_automatic');
  peers=[peer({reload_outcome:'version_mismatch',reload_expected_version:'1.0.21'})];
  assert.equal((await run()).state,'reload_mismatch_requires_reconciliation');
  peers=[peer({})];assert.equal((await run()).state,'reload_requested');assert.equal(calls,1);
  peers=[peer({reload_pending:true})];assert.equal((await run()).state,'awaiting_reload_verification');assert.equal(calls,1);
  peers=[peer({extension_version:'1.0.21'})];assert.equal((await run()).state,'current');
  assert.equal(closed,connections);
  assert.equal((await reconcileNavigationExtension({installedDir:dir,desiredManifest,connect:async()=>{throw Error('offline')}})).state,'gateway_unavailable');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('scheduled extension observation preserves non-convergence in the ONA result',async()=>{
 const {runScheduledHeartbeat}=await import('./ops/reconcile-navigation-extension.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'extension-observation-'));
 const m=v=>JSON.stringify({name:'Cogentia Navigation Assistant',manifest_version:3,version:v});
 try{
  await writeFile(join(dir,'manifest.json'),m('1.0.19'));
  await writeFile(join(dir,'desired.json'),m('1.0.20'));
  const r=await runScheduledHeartbeat({args:[dir,join(dir,'desired.json')]});
  assert.equal(r.ok,true);
  assert.equal(r.event,'operium.convergence.observed.v1');
  assert.equal(r.detail.converged,false);
  assert.equal(r.detail.state,'files_update_required');
  assert.equal(r.detail.desired_version,'1.0.20');
  assert.equal(r.detail.installed_version,'1.0.19');
  assert.ok(Number.isFinite(Date.parse(r.detail.observed_at)));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('owner-local Git distribution installs only runtime files and resumes a partial forward update',async()=>{
 const {installNavigationExtension,runtimeFiles}=await import('./ops/install-navigation-extension.mjs');
 const {mkdtemp,mkdir,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const dir=await mkdtemp(join(tmpdir(),'extension-install-'));
 const repo=join(dir,'repo'),installedDir=join(dir,'installed'),src=join(repo,'browser-extension');
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const content=(file,v)=>file==='manifest.json'?JSON.stringify({name:'Cogentia Navigation Assistant',manifest_version:3,version:v})+'\n':'// '+file+' '+v+'\n';
 const release=async v=>{
  for(const f of runtimeFiles)await writeFile(join(src,f),content(f,v));
  git('add','browser-extension');git('commit','-m',v);
  const rev=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/main',rev);return rev;
 };
 const get=f=>readFile(join(installedDir,f),'utf8');
 const stateFile=join(installedDir,'.cogentia-extension-revision.json');
 try{
  await mkdir(src,{recursive:true});await mkdir(installedDir);
  git('init','-b','main');git('config','user.email','fixture@example.test');git('config','user.name','fixture');git('config','core.autocrlf','false');git('config','core.hooksPath',join(dir,'no-hooks'));
  git('remote','add','origin','https://github.com/JeanHuguesRobert/cogentia.git');
  const a=await release('1.0.19');
  for(const f of runtimeFiles)await writeFile(join(installedDir,f),content(f,'1.0.19').replace(/\n/g,'\r\n'));
  await writeFile(join(installedDir,'endpoint.json'),'owner config');
  const run=()=>installNavigationExtension({repo,installedDir,baseline:a,fetchMain:false});
  assert.equal((await run()).state,'files_current');
  const b=await release('1.0.20');
  await writeFile(join(installedDir,'background.js'),'local WIP');
  await assert.rejects(run(),/local_extension_change:background.js/);
  assert.equal(await get('manifest.json'),content('manifest.json','1.0.19').replace(/\n/g,'\r\n'));
  await writeFile(join(installedDir,'background.js'),content('background.js','1.0.19'));
  assert.equal((await run()).state,'files_installed');
  assert.equal(await get('endpoint.json'),'owner config');
  for(const f of runtimeFiles)assert.equal(await get(f),content(f,'1.0.20'));
  assert.equal((await run()).state,'files_current');
  const c=await release('1.0.21');
  await writeFile(stateFile,JSON.stringify({schema:'cogentia.extension-install/v1',installed_revision:b,pending_revision:c}));
  await writeFile(join(installedDir,'background.js'),content('background.js','1.0.21'));
  const d=await release('1.0.22');
  assert.equal((await run()).state,'forward_repair_completed');
  assert.equal(JSON.parse(await readFile(stateFile,'utf8')).installed_revision,c);
  assert.equal((await run()).installed_revision,d);
  assert.equal(await get('endpoint.json'),'owner config');
  await writeFile(join(src,'background.js'),'changed without version increment');
  git('add','browser-extension');git('commit','-m','bad version');git('update-ref','refs/remotes/origin/main',git('rev-parse','HEAD'));
  await assert.rejects(run(),/extension_change_requires_version_increment/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('orphaned managed sockets and silent Chromium workers expire; live workers and BiDi survive', async()=>{
 const gateway=createNavigationGateway({instance:'liveness-test',registrationMs:50,heartbeatMs:20,activityMs:100});
 await gateway.listen(0,['127.0.0.1']);
 const url='ws://127.0.0.1:'+gateway._bound[0].address().port;
 const peers=[];let assistant,interval;
 async function open(path='/extension'){
  const ws=new WebSocket(url+path);peers.push(ws);await once(ws,'open');return ws;
 }
 async function register(ws,id,provider){
  const ack=once(ws,'message');ws.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:id,...(provider?{provider}:{})}}));
  return JSON.parse((await ack)[0]);
 }
 const hello=ws=>ws.send(JSON.stringify({type:'bridge.hello',extensionVersion:'1.0.23',reloadSupported:true}));
 try{
  const orphan=await open(),silent=await open(),live=await open(),managed=await open();
  const orphanClosed=once(orphan,'close'),silentClosed=once(silent,'close');
  assert.equal((await register(silent,'silent')).result.registered,true);hello(silent);
  assert.equal((await register(live,'live')).result.registered,true);hello(live);
  assert.equal((await register(managed,'managed',{engine:'firefox',transport:'bidi',methods:['tabs.list']})).result.registered,true);
  interval=setInterval(()=>live.send(JSON.stringify({jsonrpc:'2.0',method:'bridge.ping'})),15);
  const duplicate=await open();const duplicateClosed=once(duplicate,'close');
  assert.equal((await register(duplicate,'silent')).error.code,-32022);
  await Promise.race([Promise.all([orphanClosed,silentClosed,duplicateClosed]),new Promise((_,reject)=>setTimeout(()=>reject(Error('orphan expiry failed')),1500))]);
  assistant=await createGatewaySession(url+'/assistant',{timeoutMs:1000});
  const inventory=await assistant.call('browser.instances');
  assert.deepEqual(inventory.browsers.map(p=>p.browser_instance_id).sort(),['live','managed']);
  assert.equal(gateway.snapshot().unregistered_instances,0);
  const restored=await open();assert.equal((await register(restored,'silent')).result.registered,true);
 }finally{clearInterval(interval);assistant?.close();for(const p of peers)p.terminate();await gateway.close();}
});

test('repair false v1 convergence at unchanged version; verify new resources, preserve owner configuration, refuse unknown bytes',async()=>{
 const {installNavigationExtension,runtimeFiles,releaseFiles}=await import('./ops/install-navigation-extension.mjs');
 const {mkdtemp,mkdir,writeFile,readFile,rm,unlink}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {execFileSync}=await import('node:child_process');
 const dir=await mkdtemp(join(tmpdir(),'extension-legacy-repair-'));
 const repo=join(dir,'repo'),installedDir=join(dir,'installed'),src=join(repo,'browser-extension');
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(f,v)=>writeFile(join(src,f),v);const get=f=>readFile(join(installedDir,f),'utf8');
 const marker=join(installedDir,'.cogentia-extension-revision.json');
 async function release(v,extra={}){for(const f of runtimeFiles)await put(f,f==='manifest.json'?JSON.stringify({name:'Cogentia Navigation Assistant',manifest_version:3,version:v,...(v==='1.0.28'?{side_panel:{default_path:'panel.html'}}:{})}):'// '+f+' '+v);for(const [f,b] of Object.entries(extra))await put(f,b);git('add','browser-extension');git('commit','-m',v);const rev=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/main',rev);return rev;}
 try{
  await mkdir(src,{recursive:true});await mkdir(installedDir);git('init','-b','main');git('config','user.email','fixture@example.test');git('config','user.name','fixture');git('config','core.hooksPath',join(dir,'no-hooks'));git('remote','add','origin','https://github.com/JeanHuguesRobert/cogentia.git');
  const a=await release('1.0.19');await release('1.0.25',{'panel.js':'// old panel'});const c=await release('1.0.28',{'panel.js':'// new panel','panel.html':'<!doctype html>','panel.css':'body{}','panel.test.js':'not runtime','endpoint.json':'not owner config'});
  const current=releaseFiles(repo,c);assert.deepEqual(Object.keys(current).sort(),[...new Set([...runtimeFiles,'panel.js','panel.html','panel.css'])].sort());assert(!current['endpoint.json']);assert(!current['panel.test.js']);
  for(const f of runtimeFiles)await writeFile(join(installedDir,f),current[f]);
  await writeFile(join(installedDir,'endpoint.json'),'owner config');await writeFile(join(installedDir,'panel.js'),'local edit');await writeFile(marker,JSON.stringify({schema:'cogentia.extension-install/v1',installed_revision:c,pending_revision:null}));
  const run=()=>installNavigationExtension({repo,installedDir,baseline:a,fetchMain:false});
  await assert.rejects(run(),/local_extension_change:panel.js/);assert.equal(await get('panel.js'),'local edit');await assert.rejects(get('panel.html'),{code:'ENOENT'});
  await writeFile(join(installedDir,'panel.js'),'// old panel');const repaired=await run();assert.equal(repaired.state,'files_repaired');assert.equal(repaired.installed_version,'1.0.28');assert.equal(repaired.verified_runtime_files,Object.keys(current).length);assert.equal(await get('panel.js'),'// new panel');assert.equal(await get('panel.html'),'<!doctype html>');assert.equal(await get('endpoint.json'),'owner config');assert.equal(JSON.parse(await readFile(marker,'utf8')).schema,'cogentia.extension-install/v2');assert.equal((await run()).state,'files_current');
  await unlink(join(installedDir,'panel.css'));await assert.rejects(run(),/local_extension_change:panel.css/);
 }finally{await rm(dir,{recursive:true,force:true});}
});


test('Linux extension lock excludes concurrent owners and is released on process death', {skip:process.platform!=='linux'}, async()=>{
 const {acquireInstallationLock}=await import('./ops/install-navigation-extension.mjs');
 const {mkdtemp,writeFile,utimes,readFile,rm}=await import('node:fs/promises');
 const {tmpdir,uptime}=await import('node:os');const {join}=await import('node:path');
 const {spawn}=await import('node:child_process');
 const dir=await mkdtemp(join(tmpdir(),'extension-lock-')), lock=join(dir,'install.lock');
 let held,child;
 try{
  await writeFile(lock,String(process.pid)+'\n',{mode:0o600});
  await assert.rejects(acquireInstallationLock(lock),/legacy_extension_install_busy/);
  const old=new Date(Date.now()-uptime()*1000-60000);await utimes(lock,old,old);
  held=await acquireInstallationLock(lock);
  assert.equal(await readFile(lock,'utf8'),'');
  await assert.rejects(acquireInstallationLock(lock),/extension_install_busy/);
  await held.close();held=null;
  const moduleUrl=new URL('./ops/install-navigation-extension.mjs',import.meta.url).href;
  child=spawn(process.execPath,['--input-type=module','-e',`import {acquireInstallationLock} from ${JSON.stringify(moduleUrl)}; const h=await acquireInstallationLock(process.argv[1]); console.log('locked'); setInterval(()=>{},1000);`,lock],{stdio:['ignore','pipe','pipe']});
  const exited=once(child,'exit');
  await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw Error('fixture exited before acquiring lock');}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('fixture lock timeout')),5000);t.unref();})]);
  await assert.rejects(acquireInstallationLock(lock),/extension_install_busy/);
  child.kill('SIGKILL');await exited;child=null;
  held=await acquireInstallationLock(lock);await held.close();held=null;
  assert.equal(await readFile(lock,'utf8'),'','stable inode remains, kernel ownership gone');
 }finally{if(child){child.kill('SIGKILL');await once(child,'exit').catch(()=>{});}if(held)await held.close();await rm(dir,{recursive:true,force:true});}
});


test('native organization requires the existing exact tab lease',async()=>{
 const gateway=createNavigationGateway({instance:'organize-fixture'});await gateway.listen(0,['127.0.0.1']);
 const base='ws://127.0.0.1:'+gateway._bound[0].address().port,id='organize-browser';
 const peer=new WebSocket(base+'/extension');let s,other,forwarded=0;
 try{
  await once(peer,'open');const ack=once(peer,'message');peer.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:id}}));assert.equal(JSON.parse((await ack)[0]).result.registered,true);
  peer.on('message',raw=>{const x=JSON.parse(raw);if(x.method==='tabs.organize'){forwarded++;peer.send(JSON.stringify({jsonrpc:'2.0',id:x.id,result:{ok:true}}));}});
  const opts={WebSocketClass:WebSocket,timeoutMs:1000};s=await createGatewaySession(base+'/assistant',opts);other=await createGatewaySession(base+'/assistant',opts);
  const p={browser_instance_id:id,tabId:1,action:'pin'};
  assert.equal((await s.call('browser.instances')).tab_organization,1);
  await assert.rejects(s.call('tabs.organize',p),/current tab lease/);
  await s.withTabLease(id,1,async()=>{await assert.rejects(other.call('tabs.organize',p),/current tab lease/);assert.deepEqual(await s.call('tabs.organize',p),{ok:true});});
  assert.equal(forwarded,1);
 }finally{s?.close();other?.close();peer.terminate();await gateway.close();}
});
