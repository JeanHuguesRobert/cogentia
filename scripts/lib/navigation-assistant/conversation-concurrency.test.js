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

test('title projection uses shared binding, journal events and never probes suspended tabs',async()=>{
 const {tabMemoryRef}=await import('./tab-memory.js');
 const url='https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc';
 const x={...a,url,title:'Original',discarded:false},y={...b,url:url+'?src=history_search',title:'Original',discarded:true};
 let tabs=[x,y],listener,changed,linked=false,attempts=[];
 const memory={readMany(refs){assert.equal(refs.length,1);return new Map([[refs[0],{value:linked?{work_ref:'work:fixture',summary:'Tested',next:'Resume'}:{}}]]);},watchChanges(fn){changed=fn;return ()=>{changed=null;}}};
 const session={onEvent(fn){listener=fn;},close(){},async withTabLease(_b,_id,fn){return fn(this);},async call(m,p={}){
  if(m==='browser.instances')return {browsers:['thinkpad','hosted'].map(browser_instance_id=>({registered:true,browser_instance_id,extension_version:'1.0.38'}))};
  if(m==='tabs.list')return {tabs:tabs.filter(t=>t.browser_id===p.browser_instance_id)};
  if(m.startsWith('events.'))return {};
  const t=tabs.find(t=>t.browser_id===p.browser_instance_id&&t.id===p.tabId);
  assert.equal(t.discarded,false);
  if(p.code?.startsWith('(function installConversationTitle')){
   const want=p.code.includes(')('+JSON.stringify(t.url)+',true,');attempts.push([t.browser_id,want]);t.title=want?'! Original':'Original';return {tab:t,value:{applied:true,installed:true,marked:want}};
  }
  return {tab:t,value:null};
 }};
 const observer=createNavigatorConcurrencyObserver({connect:async()=>session,memory,pollMs:5000,ttlMs:20000});
 try{
  assert.equal(tabMemoryRef(x.browser_id,x),tabMemoryRef(y.browser_id,y));
  observer.start();await observer.cycle();assert.deepEqual(attempts,[['thinkpad',true]]);
  assert.equal(observer.status().binding_titles.deferred,1);
  await observer.cycle();assert.equal(attempts.length,1);
  linked=true;changed();await delay(400);assert.deepEqual(attempts,[['thinkpad',true],['thinkpad',false]]);
  linked=false;y.discarded=false;listener({method:'page.discardChanged',params:{browser_instance_id:y.browser_id,tab:{id:y.id,discarded:false}}});
  await delay(400);assert.equal(attempts.filter(([b,w])=>b==='hosted'&&w).length,1);
 }finally{observer.stop();}
});

test('inaccessible native documents are not repeatedly probed; activation retries immediately',async()=>{
 const x={...a,url:'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',title:'Original',discarded:false};
 let listener,attempts=0,accessible=false;
 const memory={readMany(refs){return new Map(refs.map(r=>[r,{value:{}}]));}};
 const session={onEvent(fn){listener=fn;},close(){},async withTabLease(_b,_id,fn){return fn(this);},async call(m,p={}){
  if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'thinkpad',extension_version:'1.0.38'}]};
  if(m==='tabs.list')return {tabs:[x]};
  if(m.startsWith('events.'))return {};
  if(p.nativeTitlePrefix){assert.equal(p.nativeTitlePrefix.enabled,true);throw Error('Cannot access contents of the page');}
  assert(p.code?.startsWith('(function installConversationTitle'));attempts++;
  if(!accessible)throw Error('Cannot access contents of the page. Extension manifest must request permission to access the respective host.');
  x.title='! Original';return {tab:x,value:{applied:true,installed:true,marked:true}};
 }};
 const o=createNavigatorConcurrencyObserver({connect:async()=>session,memory,pollMs:5000,ttlMs:20000});
 try{
  o.start();await o.cycle();assert.equal(attempts,1);assert.equal(o.status().binding_titles.failures.document_unavailable,1);
  await o.cycle();assert.equal(attempts,1);
  accessible=true;listener({method:'page.activeChanged',params:{browser_instance_id:x.browser_id,tab:{id:x.id}}});
  await o.cycle();assert.equal(attempts,2);assert.equal(x.title,'! Original');assert.equal(o.status().binding_titles.unavailable,0);
 }finally{o.stop();}
});

test('legacy native fallback preserves binding but does not claim attention; later dynamic repair supersedes it',async()=>{
 const x={...a,url:'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc',title:'Original',discarded:false};
 let listener,available=false,dynamic=0,native=0;
 const memory={readMany(refs){return new Map(refs.map(r=>[r,{value:{}}]));}};
 const session={onEvent(fn){listener=fn;},close(){},async withTabLease(_b,_id,fn){return fn(this);},async call(m,p={}){
  if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'thinkpad',extension_version:'1.0.38'}]};
  if(m==='tabs.list')return {tabs:[x]};
  if(m.startsWith('events.'))return {};
  if(p.nativeTitlePrefix){native++;x.title='! Original';return {tab:x,value:{applied:true,marked:true}};}
  dynamic++;if(!available)throw Error('transport timeout');
  return {tab:x,value:{applied:true,installed:true,marked:true}};
 }};
 const o=createNavigatorConcurrencyObserver({connect:async()=>session,memory,pollMs:5000,ttlMs:20000});
 try{
  o.start();await o.cycle();assert.equal(dynamic,1);assert.equal(native,1);
  assert.equal(o.status().response_attention.installed,0);assert.equal(o.status().binding_titles.applied,1);
  await o.cycle();assert.equal(dynamic,1);assert.equal(native,1);
  available=true;listener({method:'page.activeChanged',params:{browser_instance_id:x.browser_id,tab:{id:x.id}}});
  await o.cycle();assert.equal(dynamic,2);assert.equal(native,1);
  assert.equal(o.status().response_attention.installed,1);
 }finally{o.stop();}
});
