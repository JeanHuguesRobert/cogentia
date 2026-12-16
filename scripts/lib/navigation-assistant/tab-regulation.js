import {statusCode} from '../browser-chatgpt-turn.js';
// Provisional one-action regulator. Missing lastAccessed is not evidence of age.
const docs=new Set(['https://riseandfall.baronsmariani.org','https://capable.acorsica.org']);
export const START_RATIO=0.8;
export function chooseTab(tabs){
 const candidates=[];
 for(const t of tabs){
  if(t.active!==false||t.pinned===true||t.audible===true||t.discarded===true||
     !Number.isSafeInteger(t.id)||t.id<1)continue;
  let u;try{u=new URL(t.url)}catch{continue}
  if(u.username||u.password||t.url.length>4096)continue;
  const kind=docs.has(u.origin)?'document':
   u.origin==='https://chatgpt.com'&&/^\/c\/[a-zA-Z0-9-]+\/?$/.test(u.pathname)?'saved-conversation':null;
  if(!kind||String(t.title||'').startsWith('[COGENTIA JUDGMENT'))continue;
  candidates.push({tabId:t.id,expectedUrl:t.url,origin:u.origin,kind,lastAccessed:Number.isFinite(t.lastAccessed)?t.lastAccessed:null});
 }
 candidates.sort((a,b)=>(a.kind==='document'?0:1)-(b.kind==='document'?0:1)||
   (a.lastAccessed??Infinity)-(b.lastAccessed??Infinity)||a.tabId-b.tabId);
 return candidates[0]??null;
}
export async function conversationQuiescent(tab,peer,browserInstanceId){
 try{
  const result=await peer.call('page.evaluate',{browser_instance_id:browserInstanceId,
    tabId:tab.id,expectedUrl:tab.url,code:statusCode});
  const v=result?.value;
  return v?.ok===true&&v.composer_present===true&&v.composer_blank===true&&
   v.generating===false&&v.stable_composer===true&&v.send_failure_visible===false;
 }catch{return false}
}
export async function regulateOnce({session,registry,browserInstanceId,pressure,park,apply=false}){
 const before=pressure();
 if(!Number.isFinite(before)||before<0)throw Error('regulation_pressure_unknown');
 if(before<START_RATIO)return {decision:'reserve_sufficient',ratio:before};
 const inventory=await session.call('tabs.list',{browser_instance_id:browserInstanceId});
 if(!Array.isArray(inventory?.tabs))throw Error('regulation_inventory_unavailable');
 const c=chooseTab(inventory.tabs);
 if(!c)return {decision:'no_eligible_tab',ratio:before};
 const view={tab_id:c.tabId,origin:c.origin,kind:c.kind,last_accessed_known:c.lastAccessed!==null};
 if(!apply)return {decision:'review_only',ratio:before,candidate:view};
 const current=pressure();
 if(!Number.isFinite(current)||current<0)throw Error('regulation_pressure_unknown');
 if(current<START_RATIO)return {decision:'reserve_sufficient',ratio:current};
 const guard=c.kind==='saved-conversation'?(tab,peer)=>conversationQuiescent(tab,peer,browserInstanceId):undefined;
 const r=await park(session,registry,{browserInstanceId,tabId:c.tabId,expectedUrl:c.expectedUrl,guard,reason:'cooperative-memory-reserve'});
 return {decision:'parked',ratio_before:current,ratio_after:pressure(),candidate:view,record_id:r.id,snapshot_due:r.snapshot_due};
}
