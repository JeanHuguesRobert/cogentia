import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTabMemoryStore,tabMemoryRef,locateTabMemory,briefTabMemories} from './tab-memory.js';
import {createNavigator} from './cognitive-navigator.js';
const tab={id:1,windowId:3,title:'Example',url:'https://example.test/work'};
const ref=tabMemoryRef('fixture',tab);
function fixture(t){const root=mkdtempSync(join(tmpdir(),'tab-memory-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,store:createTabMemoryStore(root)};}
test('private JSON cell, optimistic patch, complete attributable history and durable reread',t=>{
 const {root,store}=fixture(t);assert.equal(store.read(ref).revision,0);assert(!existsSync(join(root,'tab-memory.sqlite')));
 const a=store.patch(ref,{revision:0,patch:{summary:'A',state:'waiting'},declared_author:'Agent A',source_ref:'work:fixture'});assert.equal(a.revision,1);assert.equal(a.recent[0].uid,process.getuid());
 assert.throws(()=>store.patch(ref,{revision:0,patch:{summary:'lost'},declared_author:'Agent B'}),/conflict/);
 const b=store.patch(ref,{revision:1,patch:{summary:'B',state:null,next:{action:'test'}},declared_author:'Agent B'});assert.deepEqual(b.value,{summary:'B',next:{action:'test'}});assert.deepEqual(b.recent.map(e=>e.declared_author),['Agent B','Agent A']);assert.deepEqual(b.recent[1].patch,{summary:'A',state:'waiting'});
 assert.deepEqual(createTabMemoryStore(root).read(ref),b);assert.equal(statSync(join(root,'tab-memory.sqlite')).mode&0o777,0o600);assert.equal(store.history(ref,{before:2})[0].revision,1);
 assert.throws(()=>store.patch(ref,{revision:2,patch:JSON.parse('{"__proto__":{"bad":true}}'),declared_author:'A'}),/key_invalid/);
 assert.throws(()=>store.patch(ref,{revision:2,patch:{oversize:'x'.repeat(5000)},declared_author:'A'}),/too_large/);
 assert.equal(store.read(ref).revision,2);
});
test('scope follows exact native tab, browser and URL, not a title or naked id',()=>{
 assert.equal(tabMemoryRef('fixture',{...tab,title:'Changed'}),ref);
 assert.notEqual(tabMemoryRef('other',tab),ref);assert.notEqual(tabMemoryRef('fixture',{...tab,url:tab.url+'/new'}),ref);assert.notEqual(tabMemoryRef('fixture',{...tab,id:2}),ref);
});
test('Navigator projects latest state and edits, then avoids attaching memory to changed URL',async t=>{
 const {store}=fixture(t);store.patch(ref,{revision:0,patch:{next:'test'},declared_author:'Agent A'});let observed={...tab};
 const navigator=createNavigator({browserId:'fixture',memory:store,connect:async()=>({async call(m){if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.28'}]};return {tabs:[observed]};},close(){}})});
 const get=async()=>(await navigator.observe()).groups[0].tabs[0];assert.equal((await get()).memory.value.next,'test');store.patch(ref,{revision:1,patch:{next:'done'},declared_author:'Agent B'});assert.equal((await get()).memory.recent[0].declared_author,'Agent B');observed.url+='/changed';assert.equal((await get()).memory.revision,0);
});

test('all browsers share one projection without conflating identical native tab IDs or memory keys',async t=>{
 const {store}=fixture(t);
 const ids=['desktop','hosted'];
 const tabs={desktop:[{...tab,title:'Desktop tab'}],hosted:[{...tab,title:'Hosted tab'}]};
 for(const id of ids)store.patch(tabMemoryRef(id,tab),{revision:0,patch:{owner:id},declared_author:'Fixture'});
 let down=false;const actions=[];
 const navigator=createNavigator({memory:store,connect:async()=>({
  async call(m,p){if(m==='browser.instances')return {browsers:[...ids.map(browser_instance_id=>({registered:true,browser_instance_id,extension_version:'1.0.28'})),{registered:true,browser_instance_id:'firefox',provider:{}}]};
   if(m==='tabs.list'){if(down&&p.browser_instance_id==='desktop')throw Error('offline');return {tabs:tabs[p.browser_instance_id]};}
   if(m==='tabs.activate'){actions.push(p);return {tab:tabs[p.browser_instance_id][0]};}throw Error(m);
  },async withTabLease(browser,id,fn){assert.equal(browser,'hosted');assert.equal(id,1);return fn();},close(){}
 })});
 const view=await navigator.observe({mode:'browsers'});assert.equal(view.total,2);assert.deepEqual(view.groups.map(g=>g.label),ids);
 assert.deepEqual(view.groups.map(g=>g.tabs[0].memory.value.owner),ids);
 assert.notEqual(view.groups[0].tabs[0].memory_ref,view.groups[1].tabs[0].memory_ref);
 const windows=await navigator.observe({mode:'windows'});assert.equal(windows.groups.length,2);
 const sites=await navigator.observe({mode:'sites'});assert.equal(sites.groups.length,1);assert.equal(sites.groups[0].tabs.length,2);
 await assert.rejects(navigator.activate({revision:sites.revision,tabId:1}),/stale_selection/);
 assert.deepEqual(await navigator.activate({revision:sites.revision,tabId:1,browser_id:'hosted'}),{ok:true,tabId:1,browser_id:'hosted'});
 assert.deepEqual(actions,[{browser_instance_id:'hosted',tabId:1}]);
 down=true;const partial=await navigator.observe({mode:'browsers'});assert.equal(partial.total,1);
 assert.equal(partial.browsers[0].status,'unavailable');assert.equal(partial.browsers[0].total,null);assert.equal(partial.browsers[1].status,'connected');
 assert.equal(partial.groups[0].tabs[0].memory.value.owner,'hosted');
});

test('cooperative lookup uses exact known URL and refuses ambiguity; brief includes only contributed cells',t=>{
 const {store}=fixture(t);const inv=[{browser_id:'fixture',status:'connected',tabs:[tab]}];
 assert.equal(locateTabMemory(inv,tab.url+'/different',store).status,'not_observed');
 assert.equal(locateTabMemory(inv,tab.url,store).ref,ref);
 assert.equal(locateTabMemory([...inv,{browser_id:'other',status:'connected',tabs:[tab]}],tab.url,store).status,'ambiguous');
 assert.equal(locateTabMemory([...inv,{browser_id:'other',status:'unavailable',tabs:[]}],tab.url,store).status,'partial_inventory');
 store.patch(ref,{revision:0,patch:{next:'test'},declared_author:'Fixture A',source_ref:'fixture'});
 const memory=store.read(ref),brief=briefTabMemories([{ref,memory},{ref:'empty',memory:{revision:0,value:{},recent:[]}}]);
 assert.equal(brief.length,1);assert.deepEqual(brief[0].value,{next:'test'});assert.equal(brief[0].last_write.declared_author,'Fixture A');assert(!Object.hasOwn(brief[0],'memory'));
});
