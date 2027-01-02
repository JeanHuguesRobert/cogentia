import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTabs,tabAction} from './cognitive-tabs.js';
const tab=(id,index,extra={})=>({id,index,windowId:1,url:`https://example.test/${id}`,title:`Tab ${id}`,pinned:false,groupId:-1,...extra});
test('native order and cognitive order use the same complete inventory; duplicate URLs not guessed',()=>{
 const tabs=[tab(1,2),tab(2,0),tab(3,1),tab(4,0,{windowId:2})];
 const hints=[{url:tabs[0].url,label:'Alpha',state:'ready',ref:'packet:a'},{url:tabs[1].url,label:'Beta',state:'waiting',ref:'packet:b'}];
 assert.deepEqual(projectTabs(tabs,hints).map(r=>r.tab.id),[2,3,1,4]);
 assert.deepEqual(projectTabs(tabs,hints,{mode:'cognitive'}).map(r=>r.tab.id),[1,2,3,4]);
 assert.deepEqual(projectTabs(tabs,hints,{search:'alpha'}).map(r=>r.tab.id),[1]);
 assert.equal(projectTabs([...tabs,tab(5,3,{url:tabs[0].url})],hints).filter(r=>r.tab.url===tabs[0].url).every(r=>r.state==='other'),true);
});
test('alphabetical order uses displayed labels across windows, accents and natural numbers',()=>{
 const tabs=[tab(1,0,{title:'Zèbre'}),tab(2,1,{title:'École 10'}),tab(3,0,{windowId:2,title:'ecole 2'}),tab(4,2,{title:'Zzz'}),tab(5,3,{title:'École 2'})];
 const hints=[{url:tabs[3].url,label:'abricot',state:'ready',ref:'packet:a'}];
 assert.deepEqual(projectTabs(tabs,hints,{mode:'alphabetical'}).map(r=>r.tab.id),[4,5,3,2,1]);
 assert.deepEqual(projectTabs(tabs,hints,{mode:'alphabetical',search:'cole'}).map(r=>r.tab.id),[5,3,2]);
 assert.deepEqual(projectTabs(tabs,hints).map(r=>r.tab.id),[1,2,4,5,3]);
});
test('explicit operations require same target; moves stay within pin and group boundaries',async()=>{
 const tabs=[tab(1,0),tab(2,1),tab(3,2,{groupId:2})];const calls=[];
 const browser={tabs:{get:async id=>tabs.find(t=>t.id===id),query:async()=>tabs,update:async(id,change)=>calls.push(['update',id,change]),remove:async id=>calls.push(['remove',id]),move:async(id,change)=>calls.push(['move',id,change])},windows:{update:async(id,change)=>calls.push(['window',id,change])}};
 await tabAction(browser,'activate',tabs[0]);await tabAction(browser,'pin',tabs[0]);await tabAction(browser,'down',tabs[0]);await tabAction(browser,'close',tabs[0]);
 assert.deepEqual(calls,[['update',1,{active:true}],['window',1,{focused:true}],['update',1,{pinned:true}],['move',1,{index:1}],['remove',1]]);
 calls.length=0;await assert.rejects(tabAction(browser,'down',tabs[1]),/tab_move_boundary/);await assert.rejects(tabAction(browser,'close',{...tabs[0],url:'https://example.test/changed'}),/tab_changed/);assert.deepEqual(calls,[]);
});


test('organization rejects changed physical neighbors and stale pin state',async()=>{
 const tabs=[tab(1,0),tab(2,1),tab(3,2)];const calls=[];
 const browser={tabs:{get:async id=>tabs.find(t=>t.id===id),query:async()=>tabs,update:async(...a)=>calls.push(a),move:async(...a)=>calls.push(a)}};
 await assert.rejects(tabAction(browser,'down',tabs[0],{neighborId:3}),/tab_changed/);
 await assert.rejects(tabAction(browser,'pin',{...tabs[0],pinned:true}),/tab_changed/);
 assert.deepEqual(calls,[]);
});
