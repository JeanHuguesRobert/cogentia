import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnedChatgptTabs} from './owned-chatgpt-tabs.js';

const root='https://chatgpt.com/';
const turn='https://chatgpt.com/c/11111111-2222-4333-a444-555555555555';
const uuid='00000000-0000-4000-8000-000000000001';
const open={url:root,active:false};
function make({get,remove}={}){
 const tabs=new Map([[8,{id:8,url:root,active:false}]]);
 const removed=[];
 let clock=0;
 const tracked=createOwnedChatgptTabs({now:()=>clock,uuid:()=>uuid,tabs:{
   async create(params){assert.deepEqual(params,open);const tab={id:9,...params};tabs.set(9,tab);return tab;},
   get:get??(async id=>tabs.get(id)),
   remove:remove??(async id=>{removed.push(id);tabs.delete(id);}),
 }});
 return {tracked,tabs,removed,advance(ms){clock+=ms;}};
}
test('only the tab created on this session can be used or closed',async()=>{
 const {tracked,tabs,removed}=make();
 await assert.rejects(tracked.create({url:'https://example.org/',active:false}),/scope/);
 await assert.rejects(tracked.create({url:root,active:true}),/scope/);
 const {tab,ownershipRef}=await tracked.create(open);
 assert.equal(tab.id,9);
 assert.throws(()=>tracked.assertCurrent(8,ownershipRef),/not_current/);
 await assert.rejects(tracked.close({tabId:8,ownershipRef}),/not_current/);
 assert.equal(tabs.has(8),true);
 tracked.assertCurrent(9,ownershipRef);
 tabs.set(9,{id:9,url:turn});
 const request={tabId:9,ownershipRef};
 assert.deepEqual(await tracked.close(request),{closedTabId:9});
 await assert.rejects(tracked.close(request),/not_current/);
 assert.deepEqual(removed,[9]);
});
test('reconnect, replacement, expiry or changed origin forbid close',async()=>{
 for(const mode of ['reconnect','replacement','expired','foreign','pending']){
   const {tracked,tabs,removed,advance}=make();
   const {tab,ownershipRef}=await tracked.create(open);
   if(mode==='reconnect')tracked.reset();
   if(mode==='replacement')tracked.forget(tab.id);
   if(mode==='expired')advance(16*60000);
   if(mode==='foreign')tabs.set(tab.id,{id:tab.id,url:'https://example.org/'});
   if(mode==='pending')tabs.set(tab.id,{id:tab.id,url:root,pendingUrl:'https://example.org/'});
   await assert.rejects(tracked.close({tabId:tab.id,ownershipRef}),/changed|not_current/);
   assert.deepEqual(removed,[]);
 }
});
test('disconnect while checking the URL prevents removal',async()=>{
 const latch=Promise.withResolvers();
 const {tracked,removed}=make({get:()=>latch.promise});
 const {tab,ownershipRef}=await tracked.create(open);
 const attempted=tracked.close({tabId:tab.id,ownershipRef});
 tracked.reset();
 latch.resolve({id:tab.id,url:root});
 await assert.rejects(attempted,/connection_changed/);
 assert.deepEqual(removed,[]);
});
test('ambiguous browser response consumes the proof; no second close',async()=>{
 let count=0;
 const {tracked}=make({remove:async()=>{count++;throw Error('uncertain');}});
 const {tab,ownershipRef}=await tracked.create(open);
 await assert.rejects(tracked.close({tabId:tab.id,ownershipRef}),/uncertain/);
 await assert.rejects(tracked.close({tabId:tab.id,ownershipRef}),/not_current/);
 assert.equal(count,1);
});


const docUrl='https://www.sqlite.org/wal.html';
function documentaryFixture(){
 const tabs=new Map([[8,{id:8,url:docUrl,active:false}]]),removed=[];
 const tracked=createOwnedChatgptTabs({uuid:()=>uuid,tabs:{
  async create(p){const tab={id:9,...p};tabs.set(9,tab);return tab},
  async get(id){return tabs.get(id)},async remove(id){removed.push(id);tabs.delete(id)}
 }});
 return {tracked,tabs,removed};
}
test('documentary ownership reuses the registry but cannot be used as ChatGPT ownership',async()=>{
 const {tracked,tabs,removed}=documentaryFixture();
 for(const url of ['http://example.org/','https://user:pass@example.org/','javascript:alert(1)'])
  await assert.rejects(tracked.create({kind:'documentary',url,active:false}),/scope/);
 const {tab,ownershipRef}=await tracked.create({kind:'documentary',url:docUrl,active:false});
 assert.throws(()=>tracked.assertCurrent(tab.id,ownershipRef),/not_current/);
 await assert.rejects(tracked.close({tabId:tab.id,ownershipRef}),/not_current/);
 await assert.rejects(tracked.close({tabId:8,ownershipRef,kind:'documentary',expectedUrl:docUrl}),/not_current/);
 await assert.rejects(tracked.close({tabId:tab.id,ownershipRef,kind:'documentary',expectedUrl:'https://example.org/'}),/target_invalid/);
 assert.equal(tabs.has(8),true);
 assert.deepEqual(await tracked.close({tabId:tab.id,ownershipRef,kind:'documentary',expectedUrl:docUrl}),{closedTabId:9});
 assert.deepEqual(removed,[9]);
});
test('documentary tab cannot be closed after activation, replacement, reconnection or changed document',async()=>{
 for(const mode of ['activated','active','changed','pending','replaced','reset']){
  const {tracked,tabs,removed}=documentaryFixture();
  const {tab,ownershipRef}=await tracked.create({kind:'documentary',url:docUrl,active:false});
  if(mode==='activated')tracked.relinquishDocument(tab.id);
  if(mode==='active')tabs.get(tab.id).active=true;
  if(mode==='changed')tabs.get(tab.id).url='https://example.org/';
  if(mode==='pending')tabs.get(tab.id).pendingUrl='https://example.org/';
  if(mode==='replaced')tracked.forget(tab.id);
  if(mode==='reset')tracked.reset();
  await assert.rejects(tracked.close({tabId:tab.id,ownershipRef,kind:'documentary',expectedUrl:docUrl}),/not_current|changed/);
  assert.deepEqual(removed,[]);
 }
});
