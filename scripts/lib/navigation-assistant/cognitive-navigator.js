import {physicalNeighbor} from '../../../browser-extension/cognitive-tabs.js';
/** Core-owned projection and bounded operator activation over existing bridge. */
import {conversationExitPending,executeConversationExit} from './conversation-exit.js';
import {closeIdentifiedTab,supportsExactTabClose,isWebTabUrl} from './tab-close.js';
import {conversationQuiescent} from './tab-regulation.js';
import {projectConversationGraph} from './conversation-graph.js';
import {tabSiteLabel} from './tab-location.js';
import {tabMemoryRef,tabMemoryRefs,projectDurableBrief,metacognitiveOpportunity,conversationBindingNeeded,displayedConversationTitle,conversationWorkRefs,issueWorkLabel} from './tab-memory.js';
import {createHash} from 'node:crypto';
import {isConversationUrl,readRenderedTurnBoundary,conversationDownloadCode} from '../../../browser-stdlib/adapters/chatgpt-conversation.js';

const supportsOrganization=v=>{const n=/^\d+\.\d+\.\d+$/.test(v||'')?v.split('.').map(Number):null;return !!n&&(n[0]>1||n[0]===1&&(n[1]>0||n[1]===0&&n[2]>=43));};
export const MODES=['browsers','windows','sites','works','alphabetical'];
const validBrowser=id=>typeof id==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(id);
const tabKey=(browserId,tabId)=>JSON.stringify([browserId,tabId]);
const declaredWork=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=500?value:null;
const exactIssue=url=>/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[1-9][0-9]*$/.test(url||'');
export function projectNavigator(tabs,{mode='windows',query=''}={}){
 if(!MODES.includes(mode)||typeof query!=='string'||query.length>200)throw Error('invalid_projection');
 const q=query.trim().toLocaleLowerCase();const groups=new Map();
 for(const t of tabs){
  if(!Number.isSafeInteger(t.id)||!Number.isSafeInteger(t.windowId))continue;
  const site=tabSiteLabel(t.url,{showLocation:false});const title=String(t.title||site||'Onglet').slice(0,240);
  const direct=exactIssue(t.url)?t.url:null,declared=declaredWork(t.memory?.value?.work_ref);
  const work=direct||declared,conflict=direct&&declared&&direct!==declared;
  const workRefs=isConversationUrl(t.url)?conversationWorkRefs(t.memory?.value):direct?[{ref:direct,role:'primary'}]:[];
  const issues=workRefs.flatMap(({ref,role})=>{const issue=issueWorkLabel(ref);return issue?[{ref,role,...issue}]:[];});
  if(q&&(/^#\d+$/.test(q)?!issues.some(i=>i.number===q):![title,site,work,declared,t.browser_id,...workRefs.map(w=>w.ref),...issues.map(i=>i.label)].some(x=>String(x||'').toLocaleLowerCase().includes(q))))continue;
  const group=mode==='alphabetical'?'Tous les onglets':mode==='browsers'?(t.browser_id||'Navigateur'):mode==='windows'?`${t.browser_id?t.browser_id+' · ':''}Fenêtre ${t.windowId}`:mode==='sites'?site:exactIssue(work)?'Références de travaux GitHub':work?'Autres travaux référencés':'Autres onglets';
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push({id:t.id,title,site,windowId:t.windowId,active:!!t.active,discarded:t.discarded??null,pinned:t.pinned??null,audible:t.audible??null,lastAccessed:t.lastAccessed??null,...(isConversationUrl(t.url)?{conversation_export:true}:{}),work_ref:work,issues,close_available:t.close_available===true,index:t.index??null,organization:t.organization??null,work_ref_source:direct?'issue_url':declared?'memory':null,...(conflict?{declared_work_ref:declared}:{}),...(t.browser_id?{browser_id:t.browser_id}:{})});
 }
 const collator=new Intl.Collator('fr',{sensitivity:'base',numeric:true});
 return [...groups].map(([label,tabs])=>({label,tabs:mode==='alphabetical'?tabs.sort((a,b)=>collator.compare(a.title.replace(/^! /,''),b.title.replace(/^! /,''))):tabs}));
}
/** Discover the registered Chromium bridge peers, without guessing unavailable tabs. */
export async function observeBrowserInventory(s,browserId='all'){
 const inventory=await s.call('browser.instances'),peers=inventory.browsers;
 if(!Array.isArray(peers))throw Error('invalid_inventory');
 const ids=[...new Set(peers.filter(p=>p.registered&&!p.provider&&validBrowser(p.browser_instance_id)&&p.browser_instance_id!=='all').map(p=>p.browser_instance_id))];
 if(browserId!=='all'&&!ids.includes(browserId))throw Error('browser_unavailable');
 const selected=ids.filter(id=>browserId==='all'||id===browserId).sort();
 const results=await Promise.all(selected.map(async id=>{
  const matches=peers.filter(p=>p.registered&&!p.provider&&p.browser_instance_id===id);
  if(matches.length!==1||!matches[0].extension_version)return {browser_id:id,status:'unavailable',total:null,tabs:[]};
  const version=matches[0].extension_version;
  try{
   const x=await s.call('tabs.list',{browser_instance_id:id});
   if(!Array.isArray(x.tabs)||x.tabs.length>500||new Set(x.tabs.map(t=>t.id)).size!==x.tabs.length)throw Error('invalid_inventory');
   return {browser_id:id,extension_version:version,organization:inventory.tab_organization===1&&supportsOrganization(version),status:'connected',total:x.tabs.length,tabs:x.tabs.map(t=>({...t,browser_id:id}))};
  }catch{return {browser_id:id,extension_version:version,status:'unavailable',total:null,tabs:[]};}
 }));
 return results;
}
export function createNavigator({browserId='all',connect,memory=null}){
 if(!validBrowser(browserId)||typeof connect!=='function')throw Error('explicit_browser_required');
 // The inventory is shared, but each presentation has its own optimistic
 // selection. Refreshing a side panel must not invalidate an ordinary tab.
 const views=new Map();let sequence=0;
 function view(id='default',create=false){
  if(id!=='default'&&!/^[a-f0-9-]{36}$/.test(id))throw Error('invalid_view');
  let v=views.get(id);
  if(!v&&create){v={snapshot:new Map(),browsers:new Set(),issued:0,revision:0,at:0};views.set(id,v);}
  if(v){v.at=Date.now();if(create){for(const [k,x] of views)if(k!==id&&v.at-x.at>300000)views.delete(k);while(views.size>64){const oldest=[...views].filter(([k])=>k!==id).sort((a,b)=>a[1].at-b[1].at)[0];views.delete(oldest[0]);}}}
  return v;
 }
 async function session(fn){const s=await connect();try{return await fn(s);}finally{s.close();}}
 return {scope:browserId,async projectWorkGraph(graph){
  const inventories=await session(s=>observeBrowserInventory(s,browserId));
  const refs=[...new Set(inventories.flatMap(b=>b.tabs.map(t=>tabMemoryRef(b.browser_id,t))).filter(Boolean))];
  let values=new Map(),memoryAvailable=!!memory;
  if(memory)try{values=memory.readMany(refs);}catch{memoryAvailable=false;}
  return projectConversationGraph(graph,inventories,values,{memoryAvailable});
 },async observe(options={},viewId='default'){const v=view(viewId,true),request=++v.issued;
  let inventories=[],inventoryError=null;
  try{inventories=await session(s=>observeBrowserInventory(s,browserId));}
  catch(e){if(!memory||browserId!=='all')throw e;inventoryError=e.message;}

  if(browserId!=='all'&&inventories[0]?.status!=='connected')throw Error('browser_unavailable');
  const observed=inventories.flatMap(b=>b.tabs.map(t=>({...t,close_available:supportsExactTabClose(b.extension_version)&&isWebTabUrl(t.url),organization:b.organization&&Number.isInteger(t.index)&&Number.isInteger(t.groupId)&&typeof t.pinned==='boolean'?{pin:true,up:physicalNeighbor(b.tabs,t,'up')?.id??null,down:physicalNeighbor(b.tabs,t,'down')?.id??null}:null})));
  let refs=new Map(),values=new Map(),memoryError=null;
  if(memory){try{refs=new Map(observed.map(t=>[tabKey(t.browser_id,t.id),tabMemoryRef(t.browser_id,t)]));values=memory.readMany([...new Set([...refs.values()].filter(Boolean))]);}catch(e){memoryError=e.message;}}
  let titles=new Map();
  if(memory?.conversationTitles)try{titles=memory.conversationTitles(observed,{observe:true});}catch(e){memoryError=memoryError||e.message;}
  const groups=projectNavigator(observed.map(t=>({...t,title:displayedConversationTitle(t,titles.get(tabMemoryRef(t.browser_id,t))),memory:values.get(refs.get(tabKey(t.browser_id,t.id)))})),options);
  if(memory&&!memoryError)for(const g of groups)for(const t of g.tabs){t.memory_ref=refs.get(tabKey(t.browser_id,t.id))||null;t.memory=t.memory_ref?values.get(t.memory_ref):null;if(t.conversation_export&&t.memory)t.binding_needed=conversationBindingNeeded(t.memory);}
  let durableMemory=null;
  if(memory&&browserId==='all'&&!memoryError){try{
   const live=observed.map(t=>({browser_id:t.browser_id,tab_id:t.id,title:String(t.title||'').slice(0,240),site:tabSiteLabel(t.url,{showLocation:false}),refs:tabMemoryRefs(t.browser_id,t)}));
   const durable=projectDurableBrief(memory.brief(),live,{inventoryComplete:!inventoryError&&inventories.length>0&&inventories.every(b=>b.status==='connected')});
   const primary=new Set(observed.map(t=>tabMemoryRef(t.browser_id,t)));
   durableMemory={...durable,entries:durable.entries.filter(e=>!primary.has(e.ref))};
  }catch(e){memoryError=e.message;}}
  const visible=new Set(groups.flatMap(g=>g.tabs.map(t=>tabKey(t.browser_id,t.id))));
  if(request!==v.issued||views.get(viewId)!==v)throw Error('stale_selection');
  v.snapshot=new Map(observed.filter(t=>visible.has(tabKey(t.browser_id,t.id))).map(t=>[tabKey(t.browser_id,t.id),{url:t.url,windowId:t.windowId,index:t.index,groupId:t.groupId,pinned:t.pinned,organization:t.organization}]));
  v.browsers=new Set(inventories.filter(b=>b.status==='connected').map(b=>b.browser_id));
  const revision=v.revision=++sequence,browsers=inventories.map(({tabs,...b})=>({...b,exact_close:supportsExactTabClose(b.extension_version)}));
  return {browser_id:browserId,...(browserId!=='all'?{extension_version:browsers[0].extension_version}:{}),browsers,revision,total:observed.length,groups,...(durableMemory?{durable_memory:durableMemory}:{}),...(inventoryError?{inventory_error:inventoryError}:{}),...(memoryError?{memory_error:memoryError}:{}),as_of:new Date().toISOString()};
 },async createTab({revision,browser_id:target,url,active},viewId='default'){
  const v=view(viewId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!v?.browsers.has(target))throw Error('stale_selection');
  if(!isWebTabUrl(url)||typeof active!=='boolean')throw Error('invalid_web_tab');
  v.browsers.delete(target);
  return session(async s=>{
   const before=(await observeBrowserInventory(s,target))[0];if(before?.status!=='connected')throw Error('browser_unavailable');
   const r=await s.call('tabs.create',{browser_instance_id:target,url:new URL(url).href,active});
   if(!Number.isSafeInteger(r?.tab?.id)||before.tabs.some(t=>t.id===r.tab.id))throw Error('creation_unconfirmed');
   const after=(await observeBrowserInventory(s,target))[0];
   if(after?.status!=='connected'||!after.tabs.some(t=>t.id===r.tab.id&&t.windowId===r.tab.windowId))throw Error('creation_unconfirmed');
   return {ok:true,tabId:r.tab.id,browser_id:target};
  });
 },async closeTab({revision,tabId,browser_id:target},viewId='default'){
  const v=view(viewId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!Number.isSafeInteger(tabId)||!v?.snapshot.has(key))throw Error('stale_selection');
  const expected=v.snapshot.get(key);if(!isWebTabUrl(expected.url))throw Error('invalid_web_tab');
  v.snapshot.delete(key);
  return session(async s=>{
   const before=(await observeBrowserInventory(s,target))[0];
   if(before?.status!=='connected')throw Error('browser_unavailable');
   if(!supportsExactTabClose(before.extension_version))throw Error('native_close_not_qualified');
   await closeIdentifiedTab(s,{browserInstanceId:target,tabId,expectedUrl:expected.url,beforeClose(t){if(t.windowId!==expected.windowId)throw Error('tab_changed');}});
   const after=(await observeBrowserInventory(s,target))[0];
   if(after?.status!=='connected'||after.tabs.some(t=>t.id===tabId))throw Error('tab_close_unconfirmed');
   return {ok:true,tabId,browser_id:target};
  });
 },async organizeTab({revision,tabId,browser_id:target,action},viewId='default'){
  const v=view(viewId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!Number.isSafeInteger(tabId)||!v?.snapshot.has(key))throw Error('stale_selection');
  const expected=v.snapshot.get(key);
  if(!['pin','up','down'].includes(action)||!expected.organization)throw Error('organization_unavailable');
  const neighborId=action==='pin'?undefined:expected.organization[action];if(action!=='pin'&&!Number.isSafeInteger(neighborId))throw Error('tab_move_boundary');
  v.snapshot.delete(key);
  return session(async s=>s.withTabLease(target,tabId,async peer=>{
   const before=(await observeBrowserInventory(peer,target))[0],t=before?.tabs.find(t=>t.id===tabId);
   if(!before?.organization)throw Error('organization_unavailable');
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId||t.index!==expected.index||t.groupId!==expected.groupId||t.pinned!==expected.pinned)throw Error('tab_changed');
   if(action!=='pin'&&physicalNeighbor(before.tabs,t,action)?.id!==neighborId)throw Error('tab_changed');
   const args={browser_instance_id:target,tabId,expectedUrl:t.url,windowId:t.windowId,index:t.index,groupId:t.groupId,pinned:t.pinned,action,...(neighborId!==undefined?{neighborId}:{})};
   const r=await peer.call('tabs.organize',args),after=(await observeBrowserInventory(peer,target))[0],a=after?.tabs.find(t=>t.id===tabId);
   if(r?.tab?.id!==tabId||!a||a.url!==t.url||a.windowId!==t.windowId||(action==='pin'?a.pinned!==!t.pinned:r.tab.index!==a.index||a.index!==t.index+(action==='up'?-1:1)||a.pinned!==t.pinned||a.groupId!==t.groupId))throw Error('organization_unconfirmed');
   return {ok:true,tabId,browser_id:target,pinned:a.pinned,index:a.index};
  }));
 },async downloadConversation({revision,tabId,browser_id},viewId='default'){
  const v=view(viewId);
  const target=browser_id??(browserId==='all'?null:browserId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!Number.isSafeInteger(tabId)||!v?.snapshot.has(key))throw Error('stale_selection');
  const expected=v.snapshot.get(key);
  if(!isConversationUrl(expected.url))throw Error('invalid_conversation_target');
  v.snapshot.delete(key);
  return session(async s=>s.withTabLease(target,tabId,async peer=>{
   const inventory=(await observeBrowserInventory(peer,target))[0];
   if(inventory?.status!=='connected')throw Error('browser_unavailable');
   const t=inventory.tabs.find(t=>t.id===tabId);
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId)throw Error('tab_changed');
   const r=await peer.call('page.evaluate',{browser_instance_id:target,tabId,expectedUrl:t.url,code:conversationDownloadCode(t.url)});
   const v=r?.value;
   if(r?.tab?.id!==tabId||r.tab.url!==t.url||v?.requested!==true||!Number.isSafeInteger(v.count)||v.count<1||!Number.isSafeInteger(v.failed)||v.failed<0||v.failed>v.count)throw Error('download_unconfirmed');
   return {requested:true,browser_id:target,count:v.count,failed:v.failed};
  },10000));
 },async discard({revision,tabId,browser_id},viewId='default'){
  const v=view(viewId),target=browser_id??(browserId==='all'?null:browserId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!v?.snapshot.has(key))throw Error('stale_selection');
  const expected=v.snapshot.get(key);if(!isConversationUrl(expected.url))throw Error('invalid_conversation_target');
  v.snapshot.delete(key);
  return session(async s=>s.withTabLease(target,tabId,async peer=>{
   const inventory=(await observeBrowserInventory(peer,target))[0],t=inventory?.tabs.find(t=>t.id===tabId);
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId)throw Error('tab_changed');
   if(t.discarded===true)return {ok:true,tabId,already_discarded:true};
   if(t.active!==false||t.audible===true||t.pinned===true||String(t.title||'').startsWith('[COGENTIA JUDGMENT')||!await conversationQuiescent(t,peer,target))throw Error('conversation_not_quiescent');
   memory?.conversationTitles?.([t],{observe:true});
   const result=await peer.call('tabs.discard',{browser_instance_id:target,tabId,expectedUrl:t.url});
   if(result?.previousTabId!==tabId||!Number.isSafeInteger(result.tab?.id)||result.tab.url!==t.url||result.tab.discarded!==true)throw Error('discard_unconfirmed');
   return {ok:true,tabId:result.tab.id,discarded:true};
  },10000));
 },async activate({revision,tabId,browser_id},viewId='default'){
  const v=view(viewId);
  const target=browser_id??(browserId==='all'?null:browserId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==v?.revision||!Number.isSafeInteger(tabId)||!v?.snapshot.has(key))throw Error('stale_selection');
  const expected=v.snapshot.get(key);v.snapshot.delete(key);
  return session(async s=>s.withTabLease(target,tabId,async()=>{
   const inventory=(await observeBrowserInventory(s,target))[0];
   if(inventory?.status!=='connected')throw Error('browser_unavailable');
   const t=inventory.tabs.find(t=>t.id===tabId);
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId)throw Error('tab_changed');
   const x=await s.call('tabs.activate',{browser_instance_id:target,tabId,expectedUrl:t.url});
   if(x.tab?.id!==tabId||x.tab.url!==expected.url||x.tab.windowId!==expected.windowId)throw Error('activation_unconfirmed');
   return {ok:true,tabId,...(browserId==='all'?{browser_id:target}:{})};
  },10000));
 }};
}


// Read only the explicitly selected conversation, never enumerate transcripts.
// No new journal: callers may compare with an earlier observation or retain
// its reference in the existing cooperative cell.
function conversationTarget(inventory,exactUrl){
 if(!isConversationUrl(exactUrl))throw Error('exact_conversation_url_required');
 const matches=inventory.flatMap(b=>b.status==='connected'?b.tabs.filter(t=>t.url===exactUrl).map(t=>({b:b.browser_id,t})):[]);
 if(matches.length!==1)return {status:matches.length?'ambiguous':'not_observed',matches:matches.map(({b,t})=>({browser_id:b,tab_id:t.id}))};
 return {status:'exact',...matches[0]};
}
export async function observeNavigatorConversationTurn(session,inventory,exactUrl,previous=null){
 const target=conversationTarget(inventory,exactUrl);
 if(target.status!=='exact')return target;
 const {b,t}=target;
 if(t.discarded===true)return {status:'discarded',browser_id:b,tab_id:t.id,conversation_ref:tabMemoryRef(b,t)};
 return session.withTabLease(b,t.id,async peer=>{
  const r=await peer.call('page.evaluate',{browser_instance_id:b,tabId:t.id,expectedUrl:exactUrl,
   code:'('+readRenderedTurnBoundary.toString()+')('+JSON.stringify(exactUrl)+')'});
  if(r?.tab?.id!==t.id||r.tab.url!==exactUrl||!r.value)throw Error('conversation_observation_unconfirmed');
  const observation=r.value;
  const conversation_ref=tabMemoryRef(b,t);
  const turn_ref=observation.response_ids?.length?createHash('sha256').update(JSON.stringify([conversation_ref,observation.response_ids])).digest('hex'):null;
  const prior=previous?.conversation_ref===conversation_ref?previous:null;
  // A different completed observation can be a new response, a branch or
  // a changed rendered view. Do not invent a chronological transition.
  const transition=!prior?'baseline':!turn_ref?'unresolved':
   prior.turn_ref===turn_ref?(prior.state!=='completed_observed'&&observation.state==='completed_observed'?'completion_observed':'unchanged'):
   observation.state==='completed_observed'?'different_completed_response':'changed_response';
  return {status:'observed',browser_id:b,tab_id:t.id,conversation_ref,turn_ref,transition,...observation};
 });
}


// Bounded observation on the existing gateway. Notifications only accelerate
// the same read as repair polling. Never hold a tab lease while waiting.
export async function watchNavigatorConversationTurn(session,inventory,exactUrl,{previous=null,waitMs=0,pollMs=3000,minProbeMs=750}={}){
 if(!Number.isInteger(waitMs)||waitMs<0||waitMs>30000||!Number.isInteger(pollMs)||pollMs<100||pollMs>30000||
    !Number.isInteger(minProbeMs)||minProbeMs<0||minProbeMs>pollMs)throw Error('invalid_turn_watch_bounds');
 const target=conversationTarget(inventory,exactUrl);
 if(target.status!=='exact')return target;
 const {b,t}=target,deadline=Date.now()+waitMs;
 let notified=false,wake=null,unsubscribe=null,subscribed=false,removed=false,reads=0,prior=previous,observation=null;
 let completed=null,completionTransition=null,notificationCount=0;
 const receipt=()=>({...observation,watch:{reads,notifications:notificationCount,subscribed,poll_ms:pollMs},
   completed_response:completed,completion_transition:completionTransition});
 try{
  if(waitMs){
   unsubscribe=session.onEvent(e=>{
    const p=e?.params;
    if(p?.browser_instance_id!==b||(p.tabId??p.tab?.id)!==t.id)return;
    if(e.method==='page.tabRemoved')removed=true;
    else if(!['page.navigationCompleted','page.activeChanged'].includes(e.method)&&
      !(e.method==='page.event'&&['pageShown','fieldInput','observing'].includes(p.event?.type)))return;
    notificationCount++;notified=true;wake?.();
   });
   try{subscribed=(await session.call('events.subscribe',{browser_instance_id:b,tabIds:[t.id],
     methods:['page.event','page.navigationCompleted','page.activeChanged','page.tabRemoved']}))?.subscribed===true;}
   catch{/* polling remains a valid fallback */}
  }
  do{
   if(removed)return {status:'not_observed',reason:'tab_removed',watch:{reads,notifications:notificationCount,subscribed}};
   notified=false;
   const started=Date.now();
   observation=await observeNavigatorConversationTurn(session,inventory,exactUrl,prior);
   reads++;
   if(observation.status!=='observed')return observation;
   if(observation.state==='completed_observed'&&observation.turn_ref){
    const earlierComplete=completed;
    completed=observation;
    completionTransition=observation.transition;
    // An initial baseline is useful, but not a new completion event.
    if(!waitMs||(previous?.turn_ref&&previous.turn_ref!==completed.turn_ref)||
       (earlierComplete&&earlierComplete.turn_ref!==completed.turn_ref)||
       observation.transition==='completion_observed'||
       (prior&&prior.state!=='completed_observed'&&prior.turn_ref!==observation.turn_ref))return receipt();
   }
   prior=observation;
   if(Date.now()>=deadline)break;
   // Coalesce bursts. A notification is never treated as proof of completion.
   await new Promise(resolve=>{
    let timer;
    const finish=()=>{clearTimeout(timer);wake=null;resolve();};
    const early=()=>{clearTimeout(timer);timer=setTimeout(finish,Math.min(Math.max(0,deadline-Date.now()),Math.max(0,minProbeMs-(Date.now()-started))));};
    wake=early;
    timer=setTimeout(finish,Math.min(pollMs,Math.max(0,deadline-Date.now())));
    if(notified)early();
   });
  }while(true);
  return receipt();
 }finally{
  unsubscribe?.();
  if(subscribed)await session.call('events.unsubscribeAll',{}).catch(()=>{});
 }
}

// One compact cursor in the existing cooperative cell, no transcript or
// second ledger. Read before watching; optimistic patch preserves other edits.
export async function syncNavigatorConversationTurn(session,inventory,exactUrl,memory,options={}){
 const target=conversationTarget(inventory,exactUrl);
 if(target.status!=='exact')return target;
 const ref=tabMemoryRef(target.b,target.t);
 const before=memory.read(ref),previous=before.value.turn_cursor??null;
 const result=await watchNavigatorConversationTurn(session,inventory,exactUrl,{...options,previous});
 const complete=result.completed_response;
 const current=()=>({cursor_updated:false,metacognitive_opportunity:metacognitiveOpportunity(memory.read(ref).value)});
 if(!complete||complete.conversation_ref!==ref||!complete.turn_ref)
  return {...result,...current()};
 if(previous?.turn_ref===complete.turn_ref)return {...result,...current()};
 const cursor={conversation_ref:ref,turn_ref:complete.turn_ref,state:complete.state,
   observed_at:new Date().toISOString(),previous_turn_ref:previous?.turn_ref??null,
   observation:previous?'different_completed_response':'baseline'};
 // Do not turn a changed rendered view into a chronological Turn claim.
 // The next agent may review this response using its own current context.
 const saved=memory.patch(ref,{revision:before.revision,patch:{turn_cursor:cursor},
   declared_author:'Navigation Assistant (Turn observer)',source_ref:'turn:'+complete.turn_ref});
 return {...result,cursor_updated:true,cursor:saved.value.turn_cursor,memory_revision:saved.revision,metacognitive_opportunity:metacognitiveOpportunity(saved.value)};
}


// Existing cells with an explicit turn cursor define the resident scope.
// Round-robin, one bounded watch per cycle: do not multiply polling by the
// number of browser tabs. No transcript collection or provider submission.
export function createNavigatorTurnObserver({connect,memory,restMs=60000,waitMs=10000,pollMs=10000}={}){
 if(typeof connect!=='function'||!memory||!Number.isInteger(restMs)||restMs<1000||
    !Number.isInteger(waitMs)||waitMs<0||waitMs>30000||
    !Number.isInteger(pollMs)||pollMs<100||pollMs>30000)throw Error('invalid_resident_turn_observer');
 let lastRef=null,stopped=true,timer=null,running=null,session=null;
 let status={cycles:0,eligible:0,last_outcome:'not_started',last_cycle_at:null,
   rest_ms:restMs,wait_ms:waitMs,poll_ms:pollMs};
 async function cycle(){
  if(running)return running;
  running=(async()=>{
   try{
    session=await connect();
    const inventory=await observeBrowserInventory(session);
    const candidates=inventory.flatMap(b=>b.status==='connected'?b.tabs.filter(t=>isConversationUrl(t.url)&&t.discarded!==true).map(t=>({b:b.browser_id,t,ref:tabMemoryRef(b.browser_id,t)})):[]);
    const cells=memory.readMany([...new Set(candidates.map(x=>x.ref).filter(Boolean))]);
    const targets=candidates.filter(x=>{
      const value=cells.get(x.ref)?.value;
      if(value?.turn_cursor?.conversation_ref!==x.ref&&!conversationExitPending(value?.conversation_exit))return false;
      const same=candidates.filter(y=>y.ref===x.ref||y.t.url===x.t.url);
      if(conversationExitPending(value?.conversation_exit)){
       const exit=value.conversation_exit;
       return same.length===1&&exit.browser_id===x.b&&exit.tab_id===x.t.id&&exit.exact_url===x.t.url;
      }
      if(same.length===1)return true;
      // Use the explicitly supplied current locator, not focus/title. If
      // several native tabs have that exact address, remain ambiguous.
      const preferred=same.filter(y=>y.t.url===value.conversation_url);
      return preferred.length===1&&preferred[0]===x;
    }).sort((a,b)=>a.ref.localeCompare(b.ref));
    status.eligible=targets.length;
    const waiting=targets.filter(x=>cells.get(x.ref)?.value?.conversation_exit?.state==='waiting');
    const pool=waiting.length?waiting:targets;
    const target=pool.find(x=>lastRef===null||x.ref>lastRef)??pool[0];
    if(!target){status.last_outcome='no_eligible_conversation';return;}
    lastRef=target.ref;
    const result=await syncNavigatorConversationTurn(session,inventory,target.t.url,memory,{waitMs,pollMs,minProbeMs:Math.min(750,pollMs)});
    status.last_outcome=result.cursor_updated?'cursor_updated':result.status==='observed'?'observed_unchanged':result.status;
    if(conversationExitPending(memory.read(target.ref).value.conversation_exit)){
     // The observer owns observation, not the browser-closing effect.
     const exit=await executeConversationExit({memory,ref:target.ref,boundary:result});
     status.last_outcome='exit_'+exit.status;
    }
   }catch(e){status.last_outcome='unavailable';status.last_error=e.message.slice(0,180);}
   finally{
    session?.close();session=null;
    status.cycles++;status.last_cycle_at=new Date().toISOString();
    if(status.last_outcome!=='unavailable')delete status.last_error;
   }
  })();
  try{await running;}finally{running=null;}
 }
 async function tick(){
  if(stopped)return;
  await cycle();
  if(!stopped){timer=setTimeout(tick,restMs);timer.unref?.();}
 }
 return {cycle,start(){if(!stopped)return;stopped=false;void tick();},
   stop(){stopped=true;clearTimeout(timer);session?.close();},
   status(){return {...status,running:!stopped};}};
}


export async function syncNavigatorBoundTurn(session,inventory,{browser_id,cell_ref},memory,options={}){
 if(!validBrowser(browser_id)||browser_id==='all'||!(/^[a-f0-9]{64}$/).test(cell_ref))throw Error('explicit_cell_binding_required');
 const cell=()=>memory.read(cell_ref);
 const result=(status,extra={})=>{
  const saved=cell();
  return {status,cell_ref,memory:saved,
   metacognitive_opportunity:metacognitiveOpportunity(saved.value),...extra};
 };
 const browser=inventory.find(b=>b.browser_id===browser_id);
 if(browser?.status!=='connected')return result('browser_unavailable');
 const matches=browser.tabs.filter(t=>tabMemoryRefs(browser_id,t).includes(cell_ref));
 const preferred=matches.filter(t=>t.url===cell().value.conversation_url);
 const tab=matches.length===1?matches[0]:preferred.length===1?preferred[0]:null;
 if(!tab)return result(matches.length?'ambiguous':'not_observed');
 if(!isConversationUrl(tab.url))return result('not_conversation');
 // A legacy binding remains a readable cell, not a license to silently
 // write a new cell under another identity.
 if(tabMemoryRef(browser_id,tab)!==cell_ref)return result('legacy_binding');
 try{
  const observation=await syncNavigatorConversationTurn(session,[browser],tab.url,memory,options);
  return result(observation.status,{turn_sync:observation});
 }catch(e){return result('observation_unavailable',{reason:e.message});}
}
