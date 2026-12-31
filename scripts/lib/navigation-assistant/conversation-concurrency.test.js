import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createNavigatorConcurrencyObserver,concurrentConversationGroups} from './conversation-concurrency.js';

const url='https://chatgpt.com/c/abc';
const tab=(id,browser_id,suffix)=>({id,browser_id,url:url+suffix,windowId:1,active:true});
const a=tab(1,'thinkpad','?src=history'),b=tab(1,'hosted','#branch'),c={...tab(2,'thinkpad',''),url:'https://chatgpt.com/c/other'};
const inventory=tabs=>['thinkpad','hosted'].map(browser_id=>({browser_id,status:'connected',tabs:tabs.filter(t=>t.browser_id===browser_id)}));
test('same conversation across two browser profiles, even overlapping native tab IDs',()=>{
 assert.deepEqual(concurrentConversationGroups(inventory([a,b,c])),[[a,b]]);
 assert.deepEqual(concurrentConversationGroups(inventory([a,c])),[]);
});

test('Core observes only duplicates, reuses injected renderer, trusts native click only and revalidates exact target',async()=>{
 let tabs=[a,b,c],listener=null,calls=[],rendered=new Map(),lease=[],closed=0;
 const session={
  onEvent(fn){listener=fn;},
  async withTabLease(browser,id,fn){lease.push([browser,id]);return fn(this);},
  async call(m,p={}){
   calls.push([m,p]);
   if(m==='browser.instances')return {browsers:['thinkpad','hosted'].map(browser_instance_id=>({browser_instance_id,registered:true,extension_version:'1.0.35'}))};
   if(m==='tabs.list')return {tabs:tabs.filter(t=>t.browser_id===p.browser_instance_id)};
   if(m.startsWith('events.'))return {};
   const t=tabs.find(t=>t.browser_id===p.browser_instance_id&&t.id===p.tabId);
   if(m==='tabs.activate')return {tab:t};
   assert.equal(m,'page.evaluate');assert.equal(p.expectedUrl,t.url);
   assert.notEqual(t.id,2,'no unrelated transcript probe');
   if(p.code.includes('function readRenderedTurnBoundary'))return {tab:t,value:{state:'completed_observed',user_key:'u1',response_ids:[t.browser_id]}};
   const args=p.code.slice(p.code.lastIndexOf(')(')+2,-1);
   const [,peers]=JSON.parse('['+args+']');
   rendered.set(t.browser_id,peers);return {tab:t,value:{rendered:true,count:peers.length}};
  },
  close(){closed++;}
 };
 const observer=createNavigatorConcurrencyObserver({connect:async()=>session,pollMs:5000,ttlMs:20000});
 try{
  observer.start();await observer.cycle();
  assert.equal(observer.status().groups,1);assert.equal(observer.status().rendered,2);
  assert.equal(rendered.get('thinkpad')[0].relation,'different');assert.equal(rendered.get('thinkpad')[0].sameBrowser,false);
  const button=rendered.get('thinkpad')[0].buttonId;
  await observer.cycle();assert.equal(rendered.get('thinkpad')[0].buttonId,button);
  const event=(trusted,extra={})=>({method:'page.event',params:{browser_instance_id:'thinkpad',tabId:1,via:'content-script',event:{type:'click',trusted,target:{id:button},context:{url:a.url},...extra}}});
  listener(event(false));await delay(20);assert(!calls.some(([m])=>m==='tabs.activate'));
  listener(event(true,{context:{url:b.url}}));await delay(20);assert(!calls.some(([m])=>m==='tabs.activate'));
  listener(event(true));await delay(30);
  assert.equal(calls.filter(([m])=>m==='tabs.activate').length,1);
  assert.deepEqual(calls.find(([m])=>m==='tabs.activate')[1],{browser_instance_id:'hosted',tabId:1,expectedUrl:b.url});
  assert.equal(observer.status().last_activation,'observed');
  tabs=[a,{...b,url:'https://chatgpt.com/c/other2'},c];
  listener(event(true));await delay(30);assert.equal(calls.filter(([m])=>m==='tabs.activate').length,1);
  await observer.cycle();assert.deepEqual(rendered.get('thinkpad'),[]);assert.equal(observer.status().groups,0);
 }finally{observer.stop();}
 assert.equal(closed,1);
});
