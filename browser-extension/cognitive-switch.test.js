import test from 'node:test';
import assert from 'node:assert/strict';
import {KEY,loadHints,saveHints,associate,setState,projectHints,nextReady,activateHint} from './cognitive-switch.js';
const ref='https://github.com/fixture/project/issues/341';
const url=n=>`https://example.test/work/${n}`;
const hint=(n,state='ready')=>({url:url(n),ref,label:`Work ${n}`,state});
const tab=n=>({id:n,windowId:1,url:url(n),active:false});
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
test('manual associations survive reload; stable order, no new task identity',()=>{
 const store=memory();let rs=associate([],hint(1,'waiting'));rs=associate(rs,hint(2));rs=associate(rs,{...hint(1),label:'Renamed'});saveHints(store,rs);
 assert.deepEqual(loadHints(store),rs);assert.equal(rs.find(x=>x.url===url(1)).order,0);assert.equal(rs.length,2);
 assert.throws(()=>associate(rs,{...hint(3),ref:'not-a-ref'}));assert.throws(()=>associate(rs,{...hint(3),url:'javascript:alert(1)'}));
 assert.throws(()=>associate(rs,{...hint(3),url:'https://user:pass@example.test'}));assert.throws(()=>setState(rs,url(9),'ready'));
 store.setItem(KEY,'{"unexpected":true}');assert.throws(()=>loadHints(store),/invalid_local_hints/);
});
test('only ready available work; rotate after active; duplicates and missing remain unresolved',()=>{
 let rs=[];for(let i=1;i<=5;i++)rs=associate(rs,hint(i,i===4?'waiting':'ready'));
 let rows=projectHints(rs,[tab(1),tab(2),tab(3),tab(4),{...tab(5),pendingUrl:url(6)}]);
 assert.equal(nextReady(rows,1).tab.id,2);assert.equal(nextReady(rows,2).tab.id,3);assert.equal(nextReady(rows,3).tab.id,1);assert.equal(rows[4].availability,'missing');
 rows=projectHints(setState(rs,url(2),'deferred'),[tab(1),tab(2),tab(3),{...tab(3),id:33},tab(4)]);
 assert.equal(rows[2].availability,'ambiguous');assert.equal(nextReady(rows,1),null);
});
test('activation selects exact revalidated tab, never creates, closes or reads content',async()=>{
 const row=projectHints(associate([],hint(1)),[tab(1)])[0];const calls=[];
 const browser={tabs:{get:async id=>{calls.push(['get',id]);return tab(id)},update:async(id,change)=>{calls.push(['tab',id,change]);return {...tab(id),active:true}}},windows:{update:async(id,change)=>calls.push(['window',id,change])}};
 await activateHint(browser,row);assert.deepEqual(calls,[['get',1],['tab',1,{active:true}],['window',1,{focused:true}]]);
 for(const change of [{url:url(9)},{pendingUrl:url(9)},{windowId:2}]){
  calls.length=0;browser.tabs.get=async()=>({...tab(1),...change});await assert.rejects(activateHint(browser,row),/tab_changed/);assert.deepEqual(calls,[]);
 }
 await assert.rejects(activateHint(browser,{...row,availability:'ambiguous'}),/tab_unavailable/);
});
