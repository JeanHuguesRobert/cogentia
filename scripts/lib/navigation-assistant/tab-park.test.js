import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createParkRegistry,parkTab,resumeTab,summarizePark} from './tab-park.js';
const browserInstanceId='fixture',url='https://chatgpt.com/c/fixture';
function fixture(t,{active=false,fail=false}={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tab-park-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const registry=createParkRegistry(root);let tabs=[{id:17,url,active}],closes=0,opens=0;
 const session={async withTabLease(_b,_id,fn){return fn(this)},async call(m){
  if(m==='tabs.list')return {tabs};
  if(m==='tabs.close'){closes++;assert.equal(registry.list()[0].state,'prepared');assert.equal(registry.list()[0].url,url);
   if(fail)throw Error('timeout');tabs=[];return {closedTabId:17}}
  if(m==='tabs.create'){opens++;assert.equal(registry.list()[0].state,'wake_prepared');tabs=[{id:18,url,active:false}];return {tab:{id:18}}}
  throw Error('unexpected_call');
 }};
 return {registry,session,root,counts:()=>[closes,opens]};
}
test('durable reference before close, one wake and private projection',async t=>{
 const f=fixture(t),r=await parkTab(f.session,f.registry,{browserInstanceId,tabId:17});
 assert.equal(r.state,'closed');assert.equal(r.snapshot_due,true);
 assert.equal(fs.statSync(path.join(f.root,'parked-tabs',r.id+'.json')).mode&0o777,0o600);
 assert.equal(summarizePark(r).url,undefined);
 const restored=await resumeTab(f.session,f.registry,r.id,browserInstanceId);
 assert.equal(restored.state,'reopened');assert.equal(restored.reopened_tab_id,18);
 await assert.rejects(resumeTab(f.session,f.registry,r.id,browserInstanceId),/not_admitted/);
 assert.deepEqual(f.counts(),[1,1]);
});
test('active tab untouched',async t=>{
 const f=fixture(t,{active:true});await assert.rejects(parkTab(f.session,f.registry,{browserInstanceId,tabId:17}),/not_inactive/);
 assert.equal(f.registry.list().length,0);assert.deepEqual(f.counts(),[0,0]);
});
test('unknown close is recorded and never automatically repeated',async t=>{
 const f=fixture(t,{fail:true});await assert.rejects(parkTab(f.session,f.registry,{browserInstanceId,tabId:17}),/outcome_unknown/);
 const [r]=f.registry.list();assert.equal(r.state,'close_unknown');
 await assert.rejects(parkTab(f.session,f.registry,{browserInstanceId,tabId:17}),/previous_outcome_unknown/);
 const restored=await resumeTab(f.session,f.registry,r.id,browserInstanceId);
 assert.equal(restored.reopened_tab_id,17);assert.deepEqual(f.counts(),[1,0]);
});
test('unsafe registry permissions rejected',t=>{
 const f=fixture(t);fs.chmodSync(f.root,0o755);assert.throws(()=>createParkRegistry(f.root),/not_private/);
});

test('uncertain wake reconciles an existing URL, never opens another tab',async t=>{
 const f=fixture(t),r=await parkTab(f.session,f.registry,{browserInstanceId,tabId:17});
 f.registry.write({...r,state:'wake_unknown'});
 await assert.rejects(resumeTab(f.session,f.registry,r.id,browserInstanceId),/reconciliation_required/);
 assert.deepEqual(f.counts(),[1,0]);
 // Simulate a delayed provider receipt without an extra creation attempt.
 const peer={...f.session,async call(m){if(m==='tabs.list')return {tabs:[{id:18,url,active:false}]};throw Error('unexpected_effect')}};
 const restored=await resumeTab(peer,f.registry,r.id,browserInstanceId);
 assert.equal(restored.state,'reopened');
 assert.equal(restored.reopened_tab_id,18);
});

test('activity guard runs before the durable intent and close, under lease',async t=>{
 const f=fixture(t);
 let checked=false;
 await assert.rejects(parkTab(f.session,f.registry,{browserInstanceId,tabId:17,
  guard:async(tab,peer)=>{checked=true;assert.equal(tab.id,17);assert.equal(peer,f.session);return false}}),/preparation_failed/);
 assert.equal(checked,true);assert.equal(f.registry.list().length,0);assert.deepEqual(f.counts(),[0,0]);
});
