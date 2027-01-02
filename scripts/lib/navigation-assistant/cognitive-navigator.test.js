import test from 'node:test';
import assert from 'node:assert/strict';
import {projectNavigator,createNavigator} from './cognitive-navigator.js';
import {tabMemoryRef} from './tab-memory.js';
import {createNavigatorServer} from '../../ops/cognitive-navigator.mjs';
const issue='https://github.com/example/project/issues/42';
const sample=[{id:1,windowId:3,title:'Example work',url:issue,active:false},{id:2,windowId:3,title:'Mail',url:'https://mail.example.test/private?token=hidden',active:true},{id:3,windowId:5,title:'Notes',url:'https://mail.example.test/other'}];
test('Core projection groups windows, sites and exact work references without guessing readiness',()=>{
 assert.deepEqual(projectNavigator(sample).map(g=>g.tabs.length),[2,1]);
 assert.deepEqual(projectNavigator(sample,{mode:'sites'}).map(g=>g.tabs.length),[1,2]);
 assert.deepEqual(projectNavigator(sample,{mode:'works'}).map(g=>g.label),['Références de travaux GitHub','Autres onglets']);
 assert.equal(projectNavigator(sample,{query:'Mail'})[0].tabs.length,1);
 assert.equal(projectNavigator(sample)[0].tabs[0].work_ref,issue);
 assert(!JSON.stringify(projectNavigator(sample)).includes('token=hidden'));
 assert(!JSON.stringify(projectNavigator(sample)).includes('ready'));
});
test('activation selects one browser, revalidates snapshot, leases and verifies result',async()=>{
 const calls=[];let live=sample.map(t=>({...t}));
 const navigator=createNavigator({browserId:'fixture',connect:async()=>({async call(method,params){calls.push([method,params]);if(method==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.28'},{registered:true,browser_instance_id:'other',extension_version:'1.0.28'}]};if(method==='tabs.list')return {tabs:live};if(method==='tabs.activate')return {tab:live.find(t=>t.id===params.tabId)};throw Error(method);},async withTabLease(browserId,id,fn){assert.equal(browserId,'fixture');assert.equal(id,1);return fn();},close(){}})});
 const a=await navigator.observe();assert.equal(a.total,3);assert.equal(a.extension_version,'1.0.28');
 const b=await navigator.observe({mode:'sites'});await assert.rejects(navigator.activate({revision:a.revision,tabId:1}),/stale_selection/);
 live[0].url='https://example.test/changed';await assert.rejects(navigator.activate({revision:b.revision,tabId:1}),/tab_changed/);assert(!calls.some(([m])=>m==='tabs.activate'));
 const c=await navigator.observe();assert.deepEqual(await navigator.activate({revision:c.revision,tabId:1}),{ok:true,tabId:1});await assert.rejects(navigator.activate({revision:c.revision,tabId:1}),/stale_selection/);
 assert(calls.filter(([m])=>m.startsWith('tabs.')).every(([,p])=>p.browser_instance_id==='fixture'));
});
test('local UI requires bearer for data, same origin for activation and has no arbitrary RPC',async()=>{
 const calls=[];const {server,token,generation}=createNavigatorServer({navigator:{observe:async o=>{calls.push(o);return {total:0,groups:[]};},activate:async o=>{calls.push(o);return {ok:true};}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;const auth={authorization:'Bearer '+token,'x-navigator-generation':generation};
 try{
  const page=await fetch(base);assert.equal(page.status,200);const html=await page.text();assert.match(html,/Programme Core/);assert.match(html,/cogentia_host_process_run \(target: node:fracta2, provider: unix-process, execution_mode: normal\)/);assert.equal(page.headers.get('cache-control'),'no-store');
  assert.equal((await fetch(base+'/api/tabs?mode=sites')).status,401);assert.equal(calls.length,0);
  assert.equal((await fetch(base+'/api/tabs?mode=sites',{headers:auth})).status,200);assert.deepEqual(calls[0],{mode:'sites',query:''});
  const post=origin=>fetch(base+'/api/activate',{method:'POST',headers:{...auth,origin,'content-type':'application/json'},body:JSON.stringify({revision:1,tabId:2})});
  assert.equal((await post('https://other.example')).status,403);assert.equal(calls.length,1);assert.equal((await fetch(base+'/api/activate',{method:'POST',headers:{...auth,'x-navigator-generation':'old',origin:base,'content-type':'application/json'},body:JSON.stringify({revision:1,tabId:2})})).status,409);assert.equal(calls.length,1);assert.equal((await post(base)).status,200);
  assert.equal((await fetch(base+'/api/page.evaluate',{headers:auth})).status,404);assert.equal(calls.length,2);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('declared work participates in projection and search; direct issue provenance and conflicts stay distinct',()=>{
 const other='https://github.com/example/project/issues/43';
 const conversation={id:4,windowId:3,title:'Conversation',url:'https://chatgpt.com/c/00000000-0000-0000-0000-000000000001',memory:{revision:1,value:{work_ref:issue}}};
 const direct={...sample[0],memory:{revision:1,value:{work_ref:other}}};
 const unbound={...conversation,id:5,memory:{revision:0,value:{}}};
 const groups=projectNavigator([conversation,direct,unbound],{mode:'works'});
 assert.deepEqual(groups.map(g=>g.tabs.map(t=>t.id)),[[4,1],[5]]);
 assert.equal(groups[0].tabs[0].work_ref_source,'memory');
 assert.equal(groups[0].tabs[1].work_ref_source,'issue_url');
 assert.equal(groups[0].tabs[1].declared_work_ref,other);
 assert.deepEqual(projectNavigator([conversation,direct,unbound],{query:issue}).flatMap(g=>g.tabs.map(t=>t.id)),[4,1]);
 assert.deepEqual(projectNavigator([conversation,direct,unbound],{query:other}).flatMap(g=>g.tabs.map(t=>t.id)),[1]);
 assert.equal(projectNavigator([{...conversation,memory:{value:{work_ref:'work:example'}}}],{mode:'works'})[0].label,'Autres travaux référencés');
});
test('observe joins memory before filtering and retains exact inventory when memory is unavailable',async()=>{
 const conversation={id:4,windowId:3,title:'Conversation',url:'https://chatgpt.com/c/00000000-0000-0000-0000-000000000001'};
 const ref=tabMemoryRef('fixture',conversation);let unavailable=false;
 const memory={readMany(){if(unavailable)throw Error('fixture_memory_unavailable');return new Map([[ref,{revision:1,value:{work_ref:issue},recent:[]}]]);}};
 const navigator=createNavigator({browserId:'fixture',memory,connect:async()=>({async call(method){if(method==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.31'}]};if(method==='tabs.list')return {tabs:[sample[0],conversation]};throw Error(method);},close(){}})});
 const ready=await navigator.observe({mode:'works',query:issue});
 assert.deepEqual(ready.groups.flatMap(g=>g.tabs.map(t=>t.id)),[1,4]);
 assert.equal(ready.groups[0].tabs[1].memory_ref,ref);
 unavailable=true;
 const degraded=await navigator.observe({mode:'works',query:issue});
 assert.equal(degraded.memory_error,'fixture_memory_unavailable');
 assert.deepEqual(degraded.groups.flatMap(g=>g.tabs.map(t=>t.id)),[1]);
 assert.equal(degraded.total,2);
});

test('conversation turn observation is scoped and repeatable; different rendered response is not proof of a new Turn',async()=>{
 const {observeNavigatorConversationTurn}=await import('./cognitive-navigator.js');
 const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
 const inventory=[{browser_id:'fixture',status:'connected',tabs:[{id:7,url}]}];
 let state='completed_observed',id='message-1',calls=0;
 const session={async withTabLease(b,t,fn){assert.equal(b,'fixture');assert.equal(t,7);return fn(this);},
  async call(method,args){calls++;assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,url);assert.equal(args.tabId,7);
   return {tab:{id:7,url},value:{state,response_ids:[id]}};}};
 const first=await observeNavigatorConversationTurn(session,inventory,url);
 assert.equal(first.transition,'baseline');assert.equal(first.turn_ref.length,64);
 assert.equal((await observeNavigatorConversationTurn(session,inventory,url,first)).transition,'unchanged');
 id='message-2';state='generating';
 const active=await observeNavigatorConversationTurn(session,inventory,url,first);
 assert.equal(active.transition,'changed_response');
 state='completed_observed';
 assert.equal((await observeNavigatorConversationTurn(session,inventory,url,active)).transition,'completion_observed');
 assert.equal((await observeNavigatorConversationTurn(session,inventory,url,first)).transition,'different_completed_response');
 assert.equal((await observeNavigatorConversationTurn(session,[...inventory,...inventory],url)).status,'ambiguous');
 assert.equal(calls,5);
});

test('turn synchronization retains one cursor, not a new journal or repeated checkpoints',async()=>{
 const {syncNavigatorConversationTurn}=await import('./cognitive-navigator.js');
 const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
 const inventory=[{browser_id:'fixture',status:'connected',tabs:[{id:7,url}]}];
 let id='message-1',state='completed_observed',writes=0,cell={revision:3,value:{summary:'Existing note'}};
 const memory={read:()=>structuredClone(cell),patch(_ref,p){assert.equal(p.revision,cell.revision);writes++;cell={revision:cell.revision+1,value:{...cell.value,...p.patch}};return structuredClone(cell);}};
 const session={async withTabLease(_b,_t,fn){return fn(this);},async call(m){assert.equal(m,'page.evaluate');return {tab:{id:7,url},value:{state,response_ids:[id]}};}};
 const sync=()=>syncNavigatorConversationTurn(session,inventory,url,memory);
 const baseline=await sync();
 assert.equal(baseline.cursor_updated,true);assert.equal(baseline.cursor.observation,'baseline');
 assert.equal(cell.value.summary,'Existing note');
 assert.equal((await sync()).cursor_updated,false);assert.equal(writes,1);
 state='generating';id='message-2';
 assert.equal((await sync()).cursor_updated,false);
 state='completed_observed';
 const next=await sync();assert.equal(next.cursor_updated,true);
 assert.equal(next.cursor.previous_turn_ref,baseline.cursor.turn_ref);
 assert.equal(next.cursor.observation,'different_completed_response');
 assert.equal((await sync()).cursor_updated,false);assert.equal(writes,2);
});
test('scoped event wakes a bounded watcher; absence or failure of notifications falls back to polling',async()=>{
 const {watchNavigatorConversationTurn}=await import('./cognitive-navigator.js');
 const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
 const inventory=[{browser_id:'fixture',status:'connected',tabs:[{id:7,url}]}];
 for(const mode of ['event','poll','subscription-failure']){
  let listener,reads=0,unsubscribed=false,leases=0;
  const session={onEvent(fn){listener=fn;return ()=>{listener=null;};},async withTabLease(_b,_t,fn){leases++;try{return await fn(this);}finally{leases--;}},
   async call(method,args){
    if(method==='events.subscribe'){assert.deepEqual(args.tabIds,[7]);if(mode==='subscription-failure')throw Error('offline');return {subscribed:true};}
    if(method==='events.unsubscribeAll'){unsubscribed=true;return {};}
    assert.equal(method,'page.evaluate');reads++;assert.equal(leases,1);
    if(reads===1&&mode==='event')setTimeout(()=>listener?.({method:'page.event',params:{browser_instance_id:'fixture',tabId:7,event:{type:'fieldInput'}}}),20);
    return {tab:{id:7,url},value:{state:reads===1?'generating':'completed_observed',response_ids:['message-1']}};
   }};
  const result=await watchNavigatorConversationTurn(session,inventory,url,{waitMs:450,pollMs:150,minProbeMs:30});
  assert.equal(result.completed_response.state,'completed_observed');
  assert.equal(result.completion_transition,'completion_observed');
  assert.equal(reads,2);assert.equal(leases,0);assert.equal(listener,null);
  assert.equal(unsubscribed,mode!=='subscription-failure');
  assert.equal(result.watch.notifications,mode==='event'?1:0);
 }
});

test('resident observation rotates only enrolled unambiguous conversations, without an extra store',async()=>{
 const {createNavigatorTurnObserver}=await import('./cognitive-navigator.js');
 const urls=[1,2,3].map(n=>'https://chatgpt.com/c/00000000-0000-0000-0000-00000000000'+n);
 const tabs=urls.map((url,i)=>({id:i+1,url}));
 const refs=tabs.map(t=>tabMemoryRef('fixture',t));
 const cells=new Map(refs.map((ref,i)=>[ref,{revision:1,value:i<2?{turn_cursor:{conversation_ref:ref,turn_ref:'a'.repeat(64),state:'completed_observed'}}:{summary:'not enrolled'}}]));
 const calls=[];
 const memory={readMany(rs){return new Map(rs.map(r=>[r,cells.get(r)]));},read:r=>structuredClone(cells.get(r)),patch(r,p){const before=cells.get(r);assert.equal(p.revision,before.revision);const after={revision:before.revision+1,value:{...before.value,...p.patch}};cells.set(r,after);return after;}};
 const connect=async()=>({async withTabLease(_b,_t,fn){return fn(this);},async call(m,a){
  if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.32'}]};
  if(m==='tabs.list')return {tabs};
  assert.equal(m,'page.evaluate');calls.push(a.tabId);
  return {tab:{id:a.tabId,url:a.expectedUrl},value:{state:'completed_observed',response_ids:['new-'+a.tabId]}};
 },close(){}});
 const observer=createNavigatorTurnObserver({connect,memory,waitMs:0});
 await observer.cycle();await observer.cycle();await observer.cycle();
 assert.equal(new Set(calls.slice(0,2)).size,2);assert.equal(calls[0],calls[2]);assert(!calls.includes(3));
 assert.equal(observer.status().eligible,2);assert.equal(observer.status().cycles,3);
 assert.equal(observer.status().last_outcome,'observed_unchanged');
 assert.equal(cells.get(refs[0]).revision,2);assert.equal(cells.get(refs[1]).revision,2);
 tabs.push({id:9,url:urls[0]});
 await observer.cycle();assert.equal(observer.status().eligible,1);assert.equal(calls.at(-1),2);
 tabs.pop();
 const historyUrl=urls[0]+'?src=history_search';
 tabs.push({id:9,url:historyUrl});
 const first=cells.get(refs[0]);
 first.value.conversation_url=historyUrl;
 await observer.cycle();
 assert.equal(observer.status().eligible,2);
 await observer.cycle();
 assert(calls.slice(-2).includes(9));
 assert(!calls.slice(-2).includes(1));

});

test('existing explicit cell binding composes synchronization and targeted context, even when browser is unavailable',async()=>{
 const {syncNavigatorBoundTurn}=await import('./cognitive-navigator.js');
 const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
 const tab={id:7,url};
 const ref=tabMemoryRef('fixture',tab),old='a'.repeat(64),next='b'.repeat(64);
 const inventory=[{browser_id:'fixture',status:'connected',tabs:[tab]}];
 let cell={revision:2,value:{summary:'Existing note',turn_cursor:{conversation_ref:ref,turn_ref:next,previous_turn_ref:old,state:'completed_observed',observation:'different_completed_response'}}};
 let calls=0;
 const memory={read:r=>{assert.equal(r,ref);return structuredClone(cell);},patch(r,p){assert.equal(r,ref);assert.equal(p.revision,cell.revision);cell={revision:cell.revision+1,value:{...cell.value,...p.patch}};return structuredClone(cell);}};
 const session={async withTabLease(b,t,fn){assert.equal(b,'fixture');assert.equal(t,7);return fn(this);},async call(m,a){assert.equal(m,'page.evaluate');assert.equal(a.expectedUrl,url);calls++;return {tab:{id:7,url},value:{state:'completed_observed',response_ids:['new-response']}};}};
 const binding={browser_id:'fixture',cell_ref:ref};
 const unavailable=await syncNavigatorBoundTurn(null,[],binding,memory);
 assert.equal(unavailable.status,'browser_unavailable');assert.equal(unavailable.metacognitive_opportunity.turn_ref,next);
 assert.equal(unavailable.memory.value.summary,'Existing note');assert.equal(calls,0);
 const observed=await syncNavigatorBoundTurn(session,inventory,binding,memory);
 assert.equal(observed.status,'observed');assert.equal(observed.turn_sync.cursor_updated,true);
 assert.equal(observed.metacognitive_opportunity.turn_ref,cell.value.turn_cursor.turn_ref);
 assert.equal(observed.memory.value.summary,'Existing note');
 const duplicate=await syncNavigatorBoundTurn(session,[{...inventory[0],tabs:[tab,{...tab,id:8}]}],binding,memory);
 assert.equal(duplicate.status,'ambiguous');assert.equal(duplicate.metacognitive_opportunity.turn_ref,cell.value.turn_cursor.turn_ref);
 assert.equal(calls,1);
});

test('explicit Core Markdown download uses exact observed tab and returns only a request receipt',async()=>{
 const url='https://chatgpt.com/c/export-fixture',t={id:7,windowId:3,url,title:'Fixture'};
 let live=t,calls=[];
 const n=createNavigator({browserId:'fixture',connect:async()=>({
  async call(m,p){calls.push([m,p]);if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.35'}]};if(m==='tabs.list')return {tabs:[live]};if(m==='page.evaluate'){assert.equal(p.tabId,7);assert.equal(p.expectedUrl,url);assert.match(p.code,/requestMarkdownDownload/);return {tab:t,value:{requested:true,count:3,failed:1,filename:'Fixture.md'}};}throw Error(m);},
  async withTabLease(_b,_id,fn){return fn(this);},close(){}
 })});
 const a=await n.observe();
 assert.equal(a.groups[0].tabs[0].conversation_export,true);
 assert.deepEqual(await n.downloadConversation({revision:a.revision,tabId:7}),{requested:true,browser_id:'fixture',count:3,failed:1});
 await assert.rejects(n.downloadConversation({revision:a.revision,tabId:7}),/stale_selection/);
 const b=await n.observe();live={...t,url:'https://chatgpt.com/c/other'};
 await assert.rejects(n.downloadConversation({revision:b.revision,tabId:7}),/tab_changed/);
 assert.equal(calls.filter(([m])=>m==='page.evaluate').length,1);
});

test('two Core surfaces share inventory without invalidating one another',async()=>{
 const live=[{id:1,windowId:1,url:'https://example.test/a',title:'A'}];
 const n=createNavigator({browserId:'fixture',connect:async()=>({async call(m,p){if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.36'}]};if(m==='tabs.list')return {tabs:live};if(m==='tabs.activate')return {tab:live[0]};throw Error(m);},async withTabLease(_b,_id,fn){return fn(this);},close(){}})});
 const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
 const x=await n.observe({},a),y=await n.observe({},b);
 assert.notEqual(x.revision,y.revision);
 await assert.rejects(n.activate({revision:x.revision,tabId:1},b),/stale_selection/);
 assert.equal((await n.activate({revision:x.revision,tabId:1},a)).ok,true);
 assert.equal((await n.activate({revision:y.revision,tabId:1},b)).ok,true);
 const x2=await n.observe({},a);await n.observe({},a);
 await assert.rejects(n.activate({revision:x2.revision,tabId:1},a),/stale_selection/);
});

test('same Core HTML has a compact route only for enrolled extension origins',async()=>{
 const origin='chrome-extension://abcdefghijklmnopabcdefghijklmnop';
 const {server}=createNavigatorServer({navigator:{},panelOrigins:[origin]});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const a=await fetch(base),b=await fetch(base+'/panel');
  assert.match(a.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.match(b.headers.get('content-security-policy'),new RegExp('frame-ancestors '+origin));
  assert.equal((await b.text()).replace(' data-surface="panel"',''),await a.text());
  assert.equal((await fetch(base+'/api/tabs?mode=browsers')).status,401);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('native discard is scoped to saved ChatGPT, verifies quiescence, retains identity and proposes missing binding on wake',async()=>{
 const url='https://chatgpt.com/c/discard-fixture',t={id:7,windowId:3,url,title:'Fixture',active:false,discarded:false},other={id:8,windowId:3,url:'https://example.test/a',active:false,discarded:false};
 let live=[t,other],draft=false,effects=0;const calls=[];
 const n=createNavigator({browserId:'fixture',memory:{readMany:refs=>new Map(refs.map(ref=>[ref,{revision:0,value:{},recent:[]}]))},connect:async()=>({
  async call(m,p){calls.push(m);if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.37'}]};if(m==='tabs.list')return {tabs:live};if(m==='page.evaluate')return {value:{ok:true,composer_present:true,composer_blank:!draft,generating:false,stable_composer:!draft,send_failure_visible:false}};if(m==='tabs.discard'){assert.equal(p.tabId,7);assert.equal(p.expectedUrl,url);effects++;live=[{...t,discarded:true},other];return {previousTabId:p.tabId,tab:live[0]};}if(m==='tabs.activate'){live=[{...t,active:true,discarded:false},other];return {tab:live[0]};}throw Error(m);},async withTabLease(_b,_id,fn){return fn(this);},close(){}
 })});
 let v=await n.observe();await assert.rejects(n.discard({revision:v.revision,tabId:8}),/invalid_conversation_target/);assert.equal(effects,0);
 draft=true;v=await n.observe();await assert.rejects(n.discard({revision:v.revision,tabId:7}),/conversation_not_quiescent/);assert.equal(effects,0);
 draft=false;v=await n.observe();assert.equal((await n.discard({revision:v.revision,tabId:7})).discarded,true);assert.equal(effects,1);
 v=await n.observe();let item=v.groups.flatMap(g=>g.tabs).find(t=>t.id===7);assert.equal(item.discarded,true);const ref=item.memory_ref;
 const before=calls.filter(m=>m==='page.evaluate').length;assert.equal((await n.discard({revision:v.revision,tabId:7})).already_discarded,true);assert.equal(effects,1);assert.equal(calls.filter(m=>m==='page.evaluate').length,before);
 v=await n.observe();await n.activate({revision:v.revision,tabId:7});v=await n.observe();item=v.groups.flatMap(g=>g.tabs).find(t=>t.id===7);assert.equal(item.memory_ref,ref);assert.equal(item.active,true);assert.equal(item.discarded,false);assert.equal(item.binding_needed,true);
});

test('Issue indicators preserve declared priority across repositories and are searchable without changing default binding',()=>{
 const second='https://github.com/example/other/issues/7',third='https://github.com/example/project/issues/9';
 const t={id:5,windowId:3,title:'Conversation',url:'https://chatgpt.com/c/00000000-0000-0000-0000-000000000005',discarded:true,memory:{value:{work_ref:issue,related_work_refs:[second,issue,third,second,null,'#88']}}};
 const row=projectNavigator([t])[0].tabs[0];
 assert.equal(row.work_ref,issue);assert.equal(row.title,t.title);assert.equal(row.discarded,true);
 assert.deepEqual(row.issues.map(i=>[i.label,i.role]),[['project#42','primary'],['other#7','related'],['project#9','related']]);
 for(const q of ['#7','other#7',second,'#42'])assert.equal(projectNavigator([t],{query:q})[0].tabs[0].id,5);
 assert.deepEqual(projectNavigator([t],{query:'#4'}),[]);
 const unknown={...t,memory:{value:{related_work_refs:[third]}}};
 assert.equal(projectNavigator([unknown])[0].tabs[0].work_ref,null);
 assert.equal(projectNavigator([unknown])[0].tabs[0].issues[0].role,'related');
 assert.deepEqual(projectNavigator([{...t,memory:{value:{summary:'Discussion #7'}}}])[0].tabs[0].issues,[]);
});


test('Core creates and closes only the explicitly observed browser and exact tab, without retry',async()=>{
 let version='1.0.42',nextId=9;
 const live=new Map([['fixture',sample.map(t=>({...t}))],['other',[{...sample[0]}]]]),calls=[];
 const navigator=createNavigator({connect:async()=>({async call(m,p){calls.push([m,p]);
  if(m==='browser.instances')return {browsers:[...live.keys()].map(id=>({registered:true,browser_instance_id:id,extension_version:version}))};
  const tabs=live.get(p.browser_instance_id);assert(tabs);
  if(m==='tabs.list')return {tabs:[...tabs]};
  if(m==='tabs.create'){const tab={id:nextId++,windowId:3,url:p.url,active:p.active};tabs.push(tab);return {tab};}
  if(m==='tabs.close'){assert.equal(tabs.find(t=>t.id===p.tabId).url,p.expectedUrl);live.set(p.browser_instance_id,tabs.filter(t=>t.id!==p.tabId));return {closedTabId:p.tabId};}
  throw Error(m);
 },async withTabLease(b,id,fn){assert.equal(b,'fixture');assert.equal(id,9);return fn(this);},close(){}})});
 const a=await navigator.observe();assert(a.groups.flatMap(g=>g.tabs).every(t=>t.close_available));
 const input={revision:a.revision,browser_id:'fixture',url:'https://example.test/work',active:false};
 await assert.rejects(navigator.createTab({...input,url:'javascript:alert(1)'}),/invalid_web_tab/);
 await assert.rejects(navigator.createTab({...input,browser_id:'unknown'}),/stale_selection/);
 assert.deepEqual(await navigator.createTab(input),{ok:true,tabId:9,browser_id:'fixture'});
 await assert.rejects(navigator.createTab(input),/stale_selection/);
 assert.equal(live.get('other').length,1);assert.equal(calls.filter(([m])=>m==='tabs.create').length,1);
 let b=await navigator.observe();version='1.0.38';
 await assert.rejects(navigator.closeTab({revision:b.revision,browser_id:'fixture',tabId:9}),/native_close_not_qualified/);
 b=await navigator.observe();assert(b.groups.flatMap(g=>g.tabs).every(t=>!t.close_available));
 version='1.0.42';b=await navigator.observe();live.get('fixture').find(t=>t.id===9).windowId=5;
 await assert.rejects(navigator.closeTab({revision:b.revision,browser_id:'fixture',tabId:9}),/tab_changed/);
 b=await navigator.observe();assert.deepEqual(await navigator.closeTab({revision:b.revision,browser_id:'fixture',tabId:9}),{ok:true,tabId:9,browser_id:'fixture'});
 assert.equal(calls.filter(([m])=>m==='tabs.close').length,1);assert.equal(live.get('fixture').length,3);assert.equal(live.get('other').length,1);
});
test('new native actions use the existing authenticated generation and same-origin HTTP boundary',async()=>{
 const calls=[];const {server,token,generation}=createNavigatorServer({navigator:{createTab:async p=>{calls.push(p);return {ok:true};},closeTab:async p=>{calls.push(p);return {ok:true};},organizeTab:async p=>{calls.push(p);return {ok:true};}}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const auth={authorization:'Bearer '+token,'x-navigator-generation':generation,origin:base,'content-type':'application/json'};
 const create={revision:1,browser_id:'fixture',url:'https://example.test/',active:false},close={revision:1,browser_id:'fixture',tabId:2};
 const post=(path,p,headers=auth)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(p)});
 try{
  assert.equal((await post('/api/tab-create',create,{...auth,authorization:''})).status,401);
  assert.equal((await post('/api/tab-close',close,{...auth,origin:'https://elsewhere.test'})).status,403);
  assert.equal((await post('/api/tab-create',create,{...auth,'x-navigator-generation':'old'})).status,409);
  assert.equal((await post('/api/tab-close',{...close,url:'https://example.test/'})).status,400);
  assert.equal(calls.length,0);
  const organize={...close,action:'pin'};
  assert.equal((await post('/api/tab-organize',organize,{...auth,origin:'https://elsewhere.test'})).status,403);
  assert.equal((await post('/api/tab-organize',{...organize,extra:true})).status,400);
  assert.equal((await post('/api/tab-create',create)).status,200);assert.equal((await post('/api/tab-close',close)).status,200);assert.equal((await post('/api/tab-organize',organize)).status,200);assert.deepEqual(calls,[create,close,organize]);
 }finally{await new Promise(resolve=>server.close(resolve));}
});


test('organization uses physical neighbors even under a filtered display, and rejects stale observations',async()=>{
 let bridge=true,version='1.0.43',tabs=[{...sample[0],index:0,groupId:-1,pinned:false},{...sample[1],index:1,groupId:-1,pinned:false}];let effects=0;
 const n=createNavigator({browserId:'fixture',connect:async()=>({async call(m,p){if(m==='browser.instances')return {tab_organization:bridge?1:0,browsers:[{registered:true,browser_instance_id:'fixture',extension_version:version}]};if(m==='tabs.list')return {tabs:tabs.map(t=>({...t}))};if(m==='tabs.organize'){effects++;assert.equal(p.tabId,1);assert.equal(p.expectedUrl,tabs[0].url);if(p.action==='down'){assert.equal(p.neighborId,2);tabs[0].index=1;tabs[1].index=0;}else tabs[0].pinned=true;return {tab:{...tabs[0]}};}throw Error(m);},async withTabLease(_b,_id,fn){return fn(this);},close(){}})});
 let p=await n.observe({mode:'alphabetical',query:'Example work'});assert.deepEqual(p.groups[0].tabs[0].organization,{pin:true,up:null,down:2});
 const action=(p,action)=>n.organizeTab({revision:p.revision,tabId:1,browser_id:'fixture',action});
 await assert.rejects(action(p,'up'),/tab_move_boundary/);
 assert.equal((await action(p,'down')).index,1);
 p=await n.observe();tabs[0].index=0;tabs[1].index=1;await assert.rejects(action(p,'pin'),/tab_changed/);
 p=await n.observe();bridge=false;await assert.rejects(action(p,'pin'),/organization_unavailable/);
 bridge=true;version='1.0.42';p=await n.observe();assert.equal(p.groups[0].tabs[0].organization,null);
 version='1.0.43';p=await n.observe();assert.equal((await action(p,'pin')).pinned,true);assert.equal(effects,2);
});
