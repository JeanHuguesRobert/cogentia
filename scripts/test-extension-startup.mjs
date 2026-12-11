import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
test('MV3 startup, installation and alarm wait for the local endpoint and do not duplicate connections',()=>{
 const fixture = `
 import assert from 'node:assert/strict';
 const listeners={};
 const event=name=>({addListener(fn){listeners[name]=fn;}});
 let release;
 globalThis.fetch=()=>new Promise(resolve=>{release=resolve;});
 globalThis.chrome={
  runtime:{getURL:name=>'chrome-extension://fixture/'+name,
   onStartup:event('startup'),onInstalled:event('installed'),onMessage:event('message')},
  tabs:{create(){},get(){},remove(){},onActivated:event('activated'),onUpdated:event('updated'),onReplaced:event('replaced'),onRemoved:event('removed')},
  windows:{onFocusChanged:event('focus')},
  debugger:{onDetach:event('detach'),onEvent:event('debugger')},
  alarms:{onAlarm:event('alarm'),create(){}}
 };
 const opened=[];
 globalThis.WebSocket=class{constructor(url){opened.push(url);}};
 // Suppress only the connection timeout, not the promise scheduling.
 globalThis.setTimeout=()=>1;
 await import('./browser-extension/background.js');
 listeners.startup();listeners.installed();listeners.alarm({name:'cogentia-navigation-reconnect'});
 await Promise.resolve();
 assert.deepEqual(opened,[]);
 release({json:async()=>({endpoint:'ws://127.0.0.1:9876/extension',browser_instance_id:'fixture'})});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(opened,['ws://127.0.0.1:9876/extension']);
 listeners.startup();listeners.alarm({name:'cogentia-navigation-reconnect'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(opened.length,1);
 `;
 const r=spawnSync(process.execPath,['--input-type=module','-e',fixture],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:5000});
 assert.equal(r.status,0,r.stderr||r.error?.message);
});
