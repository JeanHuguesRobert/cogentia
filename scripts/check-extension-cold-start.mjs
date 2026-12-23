#!/usr/bin/env node
// Opt-in Reality Test: a real isolated Chromium profile and loopback gateway.
// No existing browser, profile, tab, credential or production gateway touched.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createNavigationGateway} from './ops/navigation-assistant-gateway.js';
import {createGatewaySession} from './lib/navigation-assistant/gateway-session.js';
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
let browser,session;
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
 browser=spawn(process.env.CHROMIUM_BIN||'/usr/bin/chromium',args,{stdio:['ignore','ignore','pipe']});
 browser.stderr.on('data',()=>{});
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
}finally{
 await stop();
 session?.close();
 await gateway.close();
 await rm(dir,{recursive:true,force:true});
}
