import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createTabMemoryStore,tabMemoryRef,legacyTabMemoryRef,tabMemoryRefs,locateTabMemory,briefTabMemories,projectDurableBrief,projectWorkDestinations,displayedConversationTitle} from './tab-memory.js';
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
 assert.deepEqual(actions,[{browser_instance_id:'hosted',tabId:1,expectedUrl:'https://example.test/work'}]);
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

const conversation={id:42,windowId:3,title:'Fixture conversation',url:'https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc'};
const work='https://github.com/example/project/issues/42';
const otherWork='https://github.com/example/project/issues/43';
const successor={...conversation,id:43,url:'https://chatgpt.com/c/abcdef12-1234-1234-1234-123456789abc'};
test('stable conversation identity survives new native tab and browser, not a different conversation or homepage',()=>{
 const stable=tabMemoryRef('first',conversation);
 assert.equal(tabMemoryRef('second',{...conversation,id:93,windowId:15,title:'Renamed'}),stable);
 assert.notEqual(tabMemoryRef('first',successor),stable);
 assert.notEqual(tabMemoryRef('first',{...conversation,url:'https://chatgpt.com/'}),stable);
 assert.notEqual(tabMemoryRef('first',{...conversation,url:conversation.url+'?x=1'}),stable);
 const history={...conversation,url:conversation.url+'?src=history_search'};
 assert.equal(tabMemoryRef('second',history),stable);
 assert.deepEqual(tabMemoryRefs('second',history),[stable,legacyTabMemoryRef('second',history)]);
 assert.notEqual(tabMemoryRef('first',{...conversation,url:conversation.url+'?src=history_search&x=1'}),stable);
 const tracked={...conversation,url:conversation.url+'?utm_source=chatgpt.com'};
 assert.equal(tabMemoryRef('second',tracked),stable);
 assert.deepEqual(tabMemoryRefs('second',tracked),[stable,legacyTabMemoryRef('second',tracked)]);
 assert.notEqual(tabMemoryRef('first',{...conversation,url:conversation.url+'?utm_source=chatgpt.com&x=1'}),stable);
 assert.notEqual(legacyTabMemoryRef('first',conversation),stable);
 assert.deepEqual(tabMemoryRefs('first',conversation),[stable,legacyTabMemoryRef('first',conversation)]);
});
test('cold independent process recovers the checkpoint without the original tab; a successor recalls by exact work',t=>{
 const {root,store}=fixture(t),key=tabMemoryRef('first',conversation);
 const moduleUrl=new URL('./tab-memory.js',import.meta.url).href;
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 const code=`import {createTabMemoryStore,tabMemoryRef} from ${JSON.stringify(moduleUrl)};
 const store=createTabMemoryStore(process.argv[1]);
 const tab=JSON.parse(process.argv[2]);
 store.patch(tabMemoryRef('first',tab),{revision:0,patch:{work_ref:${JSON.stringify(work)},summary:'Tested',next:'Resume'},declared_author:'Original agent',source_ref:'receipt:fixture'});
 console.log('committed');`;
 const writer=spawnSync(process.execPath,['--input-type=module','-e',code,root,JSON.stringify(conversation)],{env,encoding:'utf8'});
 assert.equal(writer.status,0,writer.stderr);assert.match(writer.stdout,/committed/);
 // The producer has exited, and this handler has only the work reference.
 const reader=spawnSync(process.execPath,['--input-type=module','-e',`import {createTabMemoryStore} from ${JSON.stringify(moduleUrl)};console.log(JSON.stringify(createTabMemoryStore(process.argv[1]).brief({work_ref:process.argv[2]})))`,root,work],{env,encoding:'utf8'});
 assert.equal(reader.status,0,reader.stderr);
 const recalled=JSON.parse(reader.stdout);
 assert.equal(recalled.total,1);assert.equal(recalled.entries[0].value.next,'Resume');assert.equal(recalled.entries[0].last_write.declared_author,'Original agent');
 const reopened={...conversation,id:99};
 const match=locateTabMemory([{browser_id:'second',status:'connected',tabs:[reopened]}],reopened.url,store);
 assert.equal(match.ref,key);assert.equal(match.memory.revision,1);
 const next=tabMemoryRef('second',successor);
 assert.equal(store.read(next).revision,0); // do not silently merge distinct conversations
 store.patch(next,{revision:0,patch:{work_ref:work,summary:'Continued',next:'Verify'},declared_author:'Successor'});
 assert.equal(store.brief({work_ref:work}).total,2);
 assert.equal(store.history(key).length,1);assert.equal(store.read(key).value.summary,'Tested');
 const saved=projectDurableBrief(store.brief({work_ref:work}),[],{inventoryComplete:false});
 assert.ok(saved.entries.every(e=>e.observation==='not_observed'&&e.locations.length===0));
 assert.equal(saved.inventory_complete,false);
 assert.equal(statSync(join(root,'tab-memory.sqlite')).mode&0o777,0o600);
});
test('legacy cells remain discoverable without copying, and old work checkpoints remain historical',t=>{
 const {store}=fixture(t),old=legacyTabMemoryRef('first',conversation),stable=tabMemoryRef('first',conversation);
 store.patch(old,{revision:0,patch:{work_ref:work,summary:'Legacy'},declared_author:'Old agent'});
 const inv=[{browser_id:'first',status:'connected',tabs:[conversation]}];
 const match=locateTabMemory(inv,conversation.url,store);
 assert.equal(match.memory.revision,0);assert.equal(match.previous_native_memory.ref,old);assert.equal(match.previous_native_memory.memory.value.summary,'Legacy');
 store.patch(stable,{revision:0,patch:{work_ref:work,summary:'First work'},declared_author:'New agent'});
 store.patch(stable,{revision:1,patch:{work_ref:otherWork,summary:'Different work'},declared_author:'New agent'});
 const first=store.brief({work_ref:work,limit:1});
 assert.equal(first.total,2);assert.equal(first.next_offset,1);
 const second=store.brief({work_ref:work,limit:1,offset:first.next_offset});
 assert.equal(second.next_offset,null);assert.notEqual(first.entries[0].ref,second.entries[0].ref);
 const historical=[...first.entries,...second.entries].find(e=>e.ref===stable);
 assert.equal(historical.historical,true);assert.equal(historical.current_revision,2);assert.equal(historical.value.summary,'First work');
 assert.equal(store.brief().entries.find(e=>e.ref===stable).historical,false);
 assert.equal(store.read(old).revision,1);
 const joined=projectDurableBrief(store.brief(),[{browser_id:'first',tab_id:42,title:'Fixture',site:'chatgpt.com',refs:tabMemoryRefs('first',conversation)}],{inventoryComplete:true});
 assert.equal(joined.entries.find(e=>e.ref===old).observation,'observed');
 assert.equal(joined.entries.find(e=>e.ref===stable).locations[0].tab_id,42);
 assert.equal(store.brief({work_ref:'not the same reference'}).total,0);
});
test('Navigator reads retained memory with no browser connection and never invents an activatable tab',async t=>{
 const {store}=fixture(t),stable=tabMemoryRef('first',conversation);
 store.patch(stable,{revision:0,patch:{work_ref:work,next:'Resume'},declared_author:'Original'});
 let mode='closed';
 const connect=async()=>{if(mode==='offline')throw Error('fixture_gateway_offline');return {async call(m){if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'first',extension_version:'1.0.30'}]};return {tabs:mode==='reopened'?[{...conversation,id:99}]:[]}},close(){}}};
 const nav=createNavigator({memory:store,connect});
 let p=await nav.observe();assert.equal(p.total,0);assert.equal(p.durable_memory.entries[0].value.next,'Resume');assert.equal(p.durable_memory.entries[0].observation,'not_observed');
 mode='offline';p=await nav.observe();assert.equal(p.inventory_error,'fixture_gateway_offline');assert.equal(p.durable_memory.inventory_complete,false);assert.equal(p.durable_memory.entries.length,1);await assert.rejects(nav.activate({revision:p.revision,tabId:42,browser_id:'first'}),/stale_selection/);
 mode='reopened';p=await nav.observe();assert.equal(p.groups[0].tabs[0].memory_ref,stable);assert.equal(p.groups[0].tabs[0].memory.value.next,'Resume');assert.equal(p.durable_memory.entries.length,0);
 const named=createNavigator({browserId:'first',memory:store,connect});mode='offline';await assert.rejects(named.observe(),/fixture_gateway_offline/);
});

test('metacognitive opportunity survives synchronization until ordinary note acknowledges exact response',t=>{
 const {store}=fixture(t);
 const ref=tabMemoryRef('fixture',conversation);
 const first='a'.repeat(64),second='b'.repeat(64),third='c'.repeat(64);
 const cursor=(turn_ref,previous_turn_ref)=>({conversation_ref:ref,turn_ref,previous_turn_ref,state:'completed_observed',observed_at:'2026-12-30T00:00:00Z',observation:previous_turn_ref?'different_completed_response':'baseline'});
 const put=patch=>store.patch(ref,{revision:store.read(ref).revision,patch,declared_author:'Fixture'});
 const opportunity=()=>projectDurableBrief(store.brief(),[]).entries[0].metacognitive_opportunity;
 put({turn_cursor:cursor(first,null)});
 assert.equal(opportunity(),undefined);
 put({turn_cursor:cursor(second,first)});
 assert.equal(opportunity().turn_ref,second);assert.equal(opportunity().kind,'review_observed_response');
 put({summary:'Reviewed',turn_reviewed_ref:second});
 assert.equal(opportunity(),undefined);
 put({turn_cursor:cursor(third,second)});
 assert.equal(opportunity().turn_ref,third);
 put({turn_reviewed_ref:second});
 assert.equal(opportunity().turn_ref,third);
});


test('historical work projections do not revive an old metacognitive opportunity',()=>{
 const cursor={state:'completed_observed',turn_ref:'b'.repeat(64),previous_turn_ref:'a'.repeat(64)};
 const saved={entries:[{ref:'c'.repeat(64),historical:true,value:{turn_cursor:cursor}}]};
 assert.equal(projectDurableBrief(saved,[]).entries[0].metacognitive_opportunity,undefined);
});


test('exact work destinations distinguish a live conversation, its current binding, ambiguity and retained evidence',t=>{
 const {store}=fixture(t),key=tabMemoryRef('first',conversation),other=tabMemoryRef('second',successor);
 const put=(ref,work_ref)=>store.patch(ref,{revision:store.read(ref).revision,patch:{work_ref,state:'declared'},declared_author:'Fixture'});
 put(key,work);
 const live=[{browser_id:'first',tab_id:42,title:'First',site:'chatgpt.com',ref:key,refs:[key]}];
 const route=(rows=live,complete=true,currentRef=null,opts={})=>projectWorkDestinations(projectDurableBrief(store.brief({work_ref:work,...opts}),rows,{inventoryComplete:complete}),rows,{currentRef});
 assert.equal(route().status,'one_observed');assert.equal(route().candidates[0].ref,key);
 assert.equal(route(live,true,key).status,'current_work');
 assert.equal(route([],true).status,'retained_only');
 assert.equal(route(live,false).status,'partial_observation');
 assert.equal(route([{...live[0],site:'github.com'}]).status,'retained_only');
 assert.equal(route([{...live[0],tab_id:99,browser_id:'other',title:'Reopened'}]).candidates[0].tab_id,99);
 assert.equal(route([...live,{...live[0],browser_id:'second',tab_id:99}]).status,'multiple_observed');
 put(other,work);
 const both=[...live,{browser_id:'second',tab_id:43,title:'Successor',site:'chatgpt.com',ref:other,refs:[other]}];
 assert.equal(route(both).status,'multiple_observed');
 assert.equal(route(both,true,null,{limit:1}).status,'partial_observation');
 put(key,otherWork);
 assert.equal(route(both).status,'one_observed');assert.equal(route(both).candidates[0].ref,other);
 assert.equal(route(both).historical_cells,1);
 put(other,otherWork);
 assert.equal(route(both).status,'historical_only');assert.deepEqual(route(both).candidates,[]);
 assert.equal(store.read(key).revision,2);assert.equal(store.read(other).revision,2);
});
test('a legacy association cannot choose a different primary conversation binding',()=>{
 const old='a'.repeat(64),primary='b'.repeat(64);
 const brief={work_ref:work,offset:0,next_offset:null,inventory_complete:true,entries:[{ref:old,value:{work_ref:work},revision:1}]};
 const rows=[{browser_id:'first',tab_id:42,title:'Current',site:'chatgpt.com',ref:primary,refs:[primary,old]}];
 const x=projectWorkDestinations(brief,rows);
 assert.equal(x.status,'retained_only');assert.deepEqual(x.candidates,[]);
 const none=projectWorkDestinations({...brief,entries:[]},rows);assert.equal(none.status,'not_found');
});

test('last significant conversation title survives discarded generic title, restart and native ID replacement',async t=>{
 const {root,store}=fixture(t);
 const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
 const first={id:1,windowId:3,browser_id:'fixture',url,title:'! École 2',discarded:false};
 const ref=tabMemoryRef('fixture',first);
 store.patch(ref,{revision:0,patch:{summary:'Existing note'},declared_author:'Fixture'});
 assert.equal(store.conversationTitles([first],{observe:true}).get(ref),'École 2');
 const sleeping={...first,id:17,title:'ChatGPT',discarded:true,url:url+'?src=history_search'};
 const reloaded=createTabMemoryStore(root);
 assert.equal(reloaded.conversationTitles([sleeping],{observe:true}).get(ref),'École 2');
 assert.equal(reloaded.read(ref).revision,1);
 assert.equal(displayedConversationTitle(sleeping,reloaded.conversationTitles([sleeping]).get(ref)),'École 2');
 assert.equal(displayedConversationTitle({...sleeping,title:'! ChatGPT'},'École 2'),'! École 2');
 assert.match(displayedConversationTitle(sleeping,null),/Conversation ChatGPT · 00000000/);
 assert.equal(displayedConversationTitle({...sleeping,title:'[COGENTIA JUDGMENT] Job'},'École 2'),'[COGENTIA JUDGMENT] Job');
 assert.equal(reloaded.conversationTitles([{...sleeping,title:'Old label'}],{observe:true}).get(ref),'École 2');
 const awakened={...sleeping,title:'École 10',discarded:false};
 assert.equal(reloaded.conversationTitles([awakened],{observe:true}).get(ref),'École 10');
 const other={...first,url:'https://chatgpt.com/c/00000000-0000-0000-0000-000000000002',title:'ChatGPT'};
 assert.equal(reloaded.conversationTitles([other]).get(tabMemoryRef('fixture',other)),null);
 const navigator=createNavigator({memory:reloaded,connect:async()=>({async call(m){if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.38'}]};if(m==='tabs.list')return {tabs:[sleeping,{...other,title:'Abricot'}]};throw Error(m);},close(){}})});
 const view=await navigator.observe({mode:'alphabetical'});
 assert.deepEqual(view.groups.map(g=>g.tabs.map(t=>t.title)),[['Abricot','École 10']]);
 const found=await navigator.observe({mode:'alphabetical',query:'École'});
 assert.equal(found.groups[0].tabs[0].id,17);
 assert.equal(reloaded.read(ref).revision,1);
});
