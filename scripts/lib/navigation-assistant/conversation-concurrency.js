/** Core-owned transient projection of concurrent conversation views.
 * No independent work registry, new browser RPC, transcript capture or inference.
 */
import {randomUUID} from 'node:crypto';
import {tabMemoryRef,conversationBindingNeeded} from './tab-memory.js';
import {observeBrowserInventory} from './cognitive-navigator.js';
import {conversationIdentity,compareConversationBoundaries,readRenderedTurnBoundary,renderConversationConcurrency,conversationAttentionCode} from '../../../browser-stdlib/adapters/chatgpt-conversation.js';

const key=t=>JSON.stringify([t.browser_id,t.id]);
const identity=t=>conversationIdentity(t.url);
const exact=(a,b)=>a&&b&&key(a)===key(b)&&a.url===b.url&&a.windowId===b.windowId;
const observed=inventory=>inventory.filter(b=>b.status==='connected').flatMap(b=>b.tabs);

export function concurrentConversationGroups(inventory){
 const groups=new Map();
 for(const t of observed(inventory)){
  const id=identity(t);if(!id)continue;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(t);
 }
 return [...groups.values()].filter(g=>g.length>1);
}
async function evaluate(s,t,fn,args){
 if(t.discarded===true)return null;
 return s.withTabLease(t.browser_id,t.id,async peer=>{
  const r=await peer.call('page.evaluate',{browser_instance_id:t.browser_id,tabId:t.id,expectedUrl:t.url,
   code:'('+fn.toString()+')('+[t.url,...args].map(x=>JSON.stringify(x)).join(',')+')'});
  if(r?.tab?.id!==t.id||r.tab.url!==t.url)throw Error('conversation_target_changed');
  return r.value;
 },10000);
}

// Use the existing native inventory and bridge events. Only duplicate views
// and changed title projections need page evaluations. The repair poll also covers SPA history changes
// that do not emit a document navigation notification.
export function createNavigatorConcurrencyObserver({connect,memory=null,pollMs=5000,ttlMs=20000}={}){
 if(typeof connect!=='function'||!Number.isInteger(pollMs)||pollMs<1000||!Number.isInteger(ttlMs)||ttlMs<2*pollMs)throw Error('invalid_concurrency_observer');
 let session=null,subscription='',running=null,stopped=true,timer=null,queued=false,activating=false;
 let projections=new Map(),titles=new Map(),sensors=new Map(),dirtyTitles=new Set(),unwatch=null;
 let status={cycles:0,groups:0,views:0,rendered:0,last_outcome:'not_started'};
 function schedule(ms=pollMs){
  if(stopped)return;
  clearTimeout(timer);timer=setTimeout(()=>void cycle(),ms);timer.unref?.();
 }
 function wake(){
  if(stopped)return;
  if(running||activating){queued=true;return;}
  schedule(200);
 }
 async function activate(event){
  const p=event?.params,e=p?.event;
  if(event.method!=='page.event'||p?.via!=='content-script'||e?.type!=='click'||e.trusted!==true||e.modified)return;
  const sourceKey=JSON.stringify([p.browser_instance_id,p.tabId]),button=e.target?.id;
  const projection=projections.get(sourceKey),peer=projection?.peers.find(x=>x.buttonId===button);
  if(!peer||projection.source.url!==e.context?.url||Date.now()>projection.expires||activating)return;
  activating=true;
  try{
   if(running)await running;
   if(stopped||!session)return;
   const current=projections.get(sourceKey);
   if(!current?.peers.some(x=>x.buttonId===button)||Date.now()>current.expires)return;
   const inventory=await observeBrowserInventory(session);
   const live=observed(inventory),source=live.find(t=>key(t)===sourceKey),target=live.find(t=>key(t)===key(peer.tab));
   if(!exact(source,projection.source)||!exact(target,peer.tab)||identity(source)!==identity(target))return;
   const activated=await session.withTabLease(target.browser_id,target.id,async s=>{
    const tabs=(await s.call('tabs.list',{browser_instance_id:target.browser_id})).tabs;
    const t=tabs.find(x=>x.id===target.id);
    if(!exact({...t,browser_id:target.browser_id},target))return;
    const r=await s.call('tabs.activate',{browser_instance_id:target.browser_id,tabId:target.id,expectedUrl:target.url});
    if(r?.tab?.id!==target.id||r.tab.url!==target.url)throw Error('activation_unconfirmed');
    return true;
   },10000);
   status.last_activation=activated?'observed':'target_changed';
  }catch{status.last_activation='unavailable';}
  finally{activating=false;wake();}
 }
 async function ensureSession(){
  if(session)return session;
  const s=await connect();session=s;subscription='';
  s.onEvent(event=>{
   if(['page.navigationCompleted','page.activeChanged','page.tabRemoved','page.discardChanged'].includes(event.method)){
    const p=event.params||{};
    const k=JSON.stringify([p.browser_instance_id,p.tab?.id??p.tabId]);
    if(event.method!=='page.activeChanged'||titles.get(k)?.retryAt||sensors.get(k)?.retryAt)dirtyTitles.add(k);
    wake();return;
   }
   if(event.method==='page.event'&&event.params?.event?.type==='click')void activate(event);
  });
  return s;
 }
 async function subscribe(s,inventory,groups){
  const scope=inventory.filter(b=>b.status==='connected').map(b=>{
   const ids=groups.flat().filter(t=>t.browser_id===b.browser_id).map(t=>t.id).sort((a,b)=>a-b);
   return [b.browser_id,ids];
  });
  const fingerprint=JSON.stringify(scope);if(fingerprint===subscription)return;
  await s.call('events.unsubscribeAll');
  for(const [browser_instance_id,ids] of scope){
   await s.call('events.subscribe',{browser_instance_id,methods:['page.navigationCompleted','page.activeChanged','page.tabRemoved','page.discardChanged']});
   for(let i=0;i<ids.length;i+=100)await s.call('events.subscribe',{browser_instance_id,methods:['page.event'],tabIds:ids.slice(i,i+100)});
  }
  subscription=fingerprint;
 }
 async function reconcileTitles(s,live,inventory){
  if(!memory)return;
  const tabs=live.filter(t=>identity(t)&&!String(t.title||'').startsWith('[COGENTIA JUDGMENT'));
  let values;
  try{values=memory.readMany([...new Set(tabs.map(t=>tabMemoryRef(t.browser_id,t)).filter(Boolean))]);}
  catch{status.binding_titles={outcome:'memory_unavailable'};return;}
  const capable=new Set(inventory.filter(b=>{
   const [major,minor,patch]=String(b.extension_version||'').split('.').map(Number);
   return major>1||major===1&&(minor>0||minor===0&&patch>=38);
  }).map(b=>b.browser_id));
  const dirty=dirtyTitles;dirtyTitles=new Set();
  // One bounded installation per cycle, foreground first. Once installed the
  // dynamic sensor observes locally, even after the debugger is detached.
  const capableAttention=new Set(inventory.filter(b=>{
   const [major,minor,patch]=String(b.extension_version||'').split('.').map(Number);
   return major>1||major===1&&(minor>0||minor===0&&patch>=40);
  }).map(b=>b.browser_id));
  const eligible=tabs.filter(t=>capableAttention.has(t.browser_id)&&t.discarded===false&&t.frozen!==true);
  const keys=new Set(eligible.map(key));
  for(const [k,v] of sensors)if(!keys.has(k)||dirty.has(k)&&v.url!==eligible.find(t=>key(t)===k)?.url)sensors.delete(k);
  // Navigation/wake may replace a same-URL document; reinstallation is
  // idempotent and preserves the local attempt if the document survived.
  for(const k of dirty)if(sensors.has(k))sensors.set(k,{...sensors.get(k),refresh:true});
  const ready=t=>{const x=sensors.get(key(t));return x?.url===t.url&&x.installed&&!x.refresh;};
  const candidate=eligible.filter(t=>!ready(t)&&(dirty.has(key(t))||!(sensors.get(key(t))?.retryAt>Date.now())))
   .sort((a,b)=>Number(!!b.active)-Number(!!a.active))[0];
  if(candidate){
   const k=key(candidate);
   try{
    const r=await s.withTabLease(candidate.browser_id,candidate.id,peer=>peer.call('page.evaluate',{
     browser_instance_id:candidate.browser_id,tabId:candidate.id,expectedUrl:candidate.url,code:conversationAttentionCode(candidate.url)
    }),10000);
    if(r?.tab?.id!==candidate.id||r.tab.url!==candidate.url||r.value?.installed!==true)throw Error('attention_sensor_unconfirmed');
    sensors.set(k,{url:candidate.url,installed:true});
   }catch{ sensors.set(k,{url:candidate.url,installed:false,retryAt:Date.now()+60000}); }
  }
  status.response_attention={eligible:eligible.length,installed:eligible.filter(ready).length,
   pending_installation:eligible.filter(t=>!ready(t)).length};
  const next=new Map(),failures={};let needed=0,deferred=0,applied=0,unavailable=0,awaitingBridge=0;
  const failure=(k,t,want,reason,retryAt=Date.now()+60000)=>{next.set(k,{url:t.url,want,sensor:ready(t),reason,retryAt});unavailable++;failures[reason]=(failures[reason]||0)+1;};
  for(const t of tabs){
   const ref=tabMemoryRef(t.browser_id,t),m=values.get(ref);
   if(!m)continue;
   const want=conversationBindingNeeded(m),k=key(t),prior=dirty.has(k)?null:titles.get(k),sensor=ready(t);
   if(want)needed++;
   if(t.discarded!==false||t.frozen===true){deferred++;continue;}
   if(!capable.has(t.browser_id)){awaitingBridge++;continue;}
   const marked=String(t.title||'').startsWith('! ');
   if(prior?.url===t.url&&prior.want===want&&prior.sensor===sensor&&prior.retryAt>Date.now()){failure(k,t,want,prior.reason,prior.retryAt);continue;}
   if(prior?.url===t.url&&prior.want===want&&prior.sensor===sensor&&!prior.retryAt&&(want?marked:prior.marked===marked)){next.set(k,prior);applied++;continue;}
   // Do not probe a normal linked tab just to confirm the absence of a prefix.
   if(!want&&!marked&&!prior&&!sensor){next.set(k,{url:t.url,want,sensor,marked:false});applied++;continue;}
   try{
    const r=await s.withTabLease(t.browser_id,t.id,peer=>peer.call('page.evaluate',{
     browser_instance_id:t.browser_id,tabId:t.id,expectedUrl:t.url,
     nativeTitlePrefix:{prefix:'! ',enabled:want,protectedPrefix:'[COGENTIA JUDGMENT'}
    }),10000);
    if(r?.tab?.id!==t.id||r.tab.url!==t.url)throw Error('conversation_target_changed');
    const v=r.value;
    if(v?.applied){next.set(k,{url:t.url,want,sensor,marked:v.marked===true});applied++;}else failure(k,t,want,'document_changed');
   }catch(e){
    const reason=/Cannot access contents of the page|document_not_resident/i.test(e.message)?'document_unavailable':/timeout|timed out/i.test(e.message)?'transport_timeout':'operation_unconfirmed';
    failure(k,t,want,reason);
   }
  }
  titles=next;status.binding_titles={outcome:unavailable||awaitingBridge?'partial':'observed',needed,deferred,applied,unavailable,awaiting_bridge:awaitingBridge,failures};
 }
 async function cycle(){
  if(running)return running;
  if(activating){queued=true;return;}
  running=(async()=>{
   try{
    const s=await ensureSession(),inventory=await observeBrowserInventory(s);
    const groups=concurrentConversationGroups(inventory),targets=groups.flat(),live=observed(inventory);
    await subscribe(s,inventory,groups);
    await reconcileTitles(s,live,inventory);
    const previous=projections,next=new Map();let rendered=0;
    for(const group of groups){
     const boundaries=new Map();
     // The Chromium bridge attaches to one tab at a time; serialize evaluations.
     for(const t of group){
      let value=null;
      try{value=await evaluate(s,t,readRenderedTurnBoundary,[]);}catch{/* unknown, still warn */}
      boundaries.set(key(t),value);
     }
     for(const t of group){
      const old=previous.get(key(t));
      const peers=group.filter(peer=>key(peer)!==key(t)).map(peer=>({
       tab:peer,buttonId:exact(old?.source,t)&&old.peers.find(p=>exact(p.tab,peer))?.buttonId||'cogentia-peer-'+randomUUID(),
       relation:compareConversationBoundaries(boundaries.get(key(t)),boundaries.get(key(peer)))
      }));
      try{
       const value=await evaluate(s,t,renderConversationConcurrency,[peers.map(p=>({buttonId:p.buttonId,relation:p.relation,sameBrowser:p.tab.browser_id===t.browser_id,browserLabel:p.tab.browser_id})),ttlMs]);
       if(value?.rendered){next.set(key(t),{source:t,peers,expires:Date.now()+ttlMs});rendered++;}
      }catch{/* stale page or leased tab; previous projection expires */}
     }
    }
    for(const [k,p] of previous){
     if(targets.some(t=>key(t)===k))continue;
     const t=live.find(t=>key(t)===k);
     if(!exact(t,p.source))continue;
     try{await evaluate(s,t,renderConversationConcurrency,[[],ttlMs]);}catch{/* TTL removes it */}
    }
    projections=next;
    status={...status,groups:groups.length,views:targets.length,rendered,last_outcome:rendered===targets.length?'observed':'partial'};
   }catch{
    session?.close();session=null;subscription='';projections=new Map();titles=new Map();sensors=new Map();dirtyTitles.clear();
    status.last_outcome='unavailable';
   }finally{status.cycles++;status.last_cycle_at=new Date().toISOString();}
  })();
  try{await running;}finally{running=null;const soon=queued;queued=false;schedule(soon?200:pollMs);}
 }
 return {cycle,start(){if(!stopped)return;stopped=false;try{unwatch=memory?.watchChanges?.(wake);}catch{}void cycle();},stop(){stopped=true;unwatch?.();unwatch=null;clearTimeout(timer);session?.close();session=null;projections=new Map();},status(){return {...status,running:!stopped};}};
}
