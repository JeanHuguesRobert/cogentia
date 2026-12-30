/** Core-owned projection and bounded operator activation over existing bridge. */
import {tabSiteLabel} from './tab-location.js';
import {tabMemoryRef,tabMemoryRefs,projectDurableBrief} from './tab-memory.js';
import {createHash} from 'node:crypto';
import {isConversationUrl,readRenderedTurnBoundary} from '../../../browser-extension/conversation-markdown.js';

export const MODES=['browsers','windows','sites','works'];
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
  if(q&&![title,site,work,declared,t.browser_id].some(x=>String(x||'').toLocaleLowerCase().includes(q)))continue;
  const group=mode==='browsers'?(t.browser_id||'Navigateur'):mode==='windows'?`${t.browser_id?t.browser_id+' · ':''}Fenêtre ${t.windowId}`:mode==='sites'?site:exactIssue(work)?'Références de travaux GitHub':work?'Autres travaux référencés':'Autres onglets';
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push({id:t.id,title,site,windowId:t.windowId,active:!!t.active,work_ref:work,work_ref_source:direct?'issue_url':declared?'memory':null,...(conflict?{declared_work_ref:declared}:{}),...(t.browser_id?{browser_id:t.browser_id}:{})});
 }
 return [...groups].map(([label,tabs])=>({label,tabs}));
}
/** Discover the registered Chromium bridge peers, without guessing unavailable tabs. */
export async function observeBrowserInventory(s,browserId='all'){
 const peers=(await s.call('browser.instances')).browsers;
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
   return {browser_id:id,extension_version:version,status:'connected',total:x.tabs.length,tabs:x.tabs.map(t=>({...t,browser_id:id}))};
  }catch{return {browser_id:id,extension_version:version,status:'unavailable',total:null,tabs:[]};}
 }));
 return results;
}
export function createNavigator({browserId='all',connect,memory=null}){
 if(!validBrowser(browserId)||typeof connect!=='function')throw Error('explicit_browser_required');
 let snapshot=new Map(),sequence=0,issued=0;
 async function session(fn){const s=await connect();try{return await fn(s);}finally{s.close();}}
 return {scope:browserId,async observe(options={}){const request=++issued;
  let inventories=[],inventoryError=null;
  try{inventories=await session(s=>observeBrowserInventory(s,browserId));}
  catch(e){if(!memory||browserId!=='all')throw e;inventoryError=e.message;}

  if(browserId!=='all'&&inventories[0]?.status!=='connected')throw Error('browser_unavailable');
  const observed=inventories.flatMap(b=>b.tabs);
  let refs=new Map(),values=new Map(),memoryError=null;
  if(memory){try{refs=new Map(observed.map(t=>[tabKey(t.browser_id,t.id),tabMemoryRef(t.browser_id,t)]));values=memory.readMany([...new Set([...refs.values()].filter(Boolean))]);}catch(e){memoryError=e.message;}}
  const groups=projectNavigator(observed.map(t=>({...t,memory:values.get(refs.get(tabKey(t.browser_id,t.id)))})),options);
  if(memory&&!memoryError)for(const g of groups)for(const t of g.tabs){t.memory_ref=refs.get(tabKey(t.browser_id,t.id))||null;t.memory=t.memory_ref?values.get(t.memory_ref):null;}
  let durableMemory=null;
  if(memory&&browserId==='all'&&!memoryError){try{
   const live=observed.map(t=>({browser_id:t.browser_id,tab_id:t.id,title:String(t.title||'').slice(0,240),site:tabSiteLabel(t.url,{showLocation:false}),refs:tabMemoryRefs(t.browser_id,t)}));
   const durable=projectDurableBrief(memory.brief(),live,{inventoryComplete:!inventoryError&&inventories.length>0&&inventories.every(b=>b.status==='connected')});
   const primary=new Set(observed.map(t=>tabMemoryRef(t.browser_id,t)));
   durableMemory={...durable,entries:durable.entries.filter(e=>!primary.has(e.ref))};
  }catch(e){memoryError=e.message;}}
  const visible=new Set(groups.flatMap(g=>g.tabs.map(t=>tabKey(t.browser_id,t.id))));
  if(request!==issued)throw Error('stale_selection');
  snapshot=new Map(observed.filter(t=>visible.has(tabKey(t.browser_id,t.id))).map(t=>[tabKey(t.browser_id,t.id),{url:t.url,windowId:t.windowId}]));
  const revision=++sequence,browsers=inventories.map(({tabs,...b})=>b);
  return {browser_id:browserId,...(browserId!=='all'?{extension_version:browsers[0].extension_version}:{}),browsers,revision,total:observed.length,groups,...(durableMemory?{durable_memory:durableMemory}:{}),...(inventoryError?{inventory_error:inventoryError}:{}),...(memoryError?{memory_error:memoryError}:{}),as_of:new Date().toISOString()};
 },async activate({revision,tabId,browser_id}){
  const target=browser_id??(browserId==='all'?null:browserId),key=tabKey(target,tabId);
  if(!validBrowser(target)||(browserId!=='all'&&target!==browserId)||revision!==sequence||!Number.isSafeInteger(tabId)||!snapshot.has(key))throw Error('stale_selection');
  const expected=snapshot.get(key);snapshot.delete(key);
  return session(async s=>s.withTabLease(target,tabId,async()=>{
   const inventory=(await observeBrowserInventory(s,target))[0];
   if(inventory?.status!=='connected')throw Error('browser_unavailable');
   const t=inventory.tabs.find(t=>t.id===tabId);
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId)throw Error('tab_changed');
   const x=await s.call('tabs.activate',{browser_instance_id:target,tabId});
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
 if(!complete||complete.conversation_ref!==ref||!complete.turn_ref)
  return {...result,cursor_updated:false};
 if(previous?.turn_ref===complete.turn_ref)return {...result,cursor_updated:false};
 const cursor={conversation_ref:ref,turn_ref:complete.turn_ref,state:complete.state,
   observed_at:new Date().toISOString(),previous_turn_ref:previous?.turn_ref??null,
   observation:previous?'different_completed_response':'baseline'};
 // Do not turn a changed rendered view into a chronological Turn claim.
 // The next agent may review this response using its own current context.
 const saved=memory.patch(ref,{revision:before.revision,patch:{turn_cursor:cursor},
   declared_author:'Navigation Assistant (Turn observer)',source_ref:'turn:'+complete.turn_ref});
 return {...result,cursor_updated:true,cursor:saved.value.turn_cursor,memory_revision:saved.revision};
}
