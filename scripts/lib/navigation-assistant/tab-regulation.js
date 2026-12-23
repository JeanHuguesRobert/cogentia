import {statusCode} from '../browser-chatgpt-turn.js';
// Provisional one-action regulator. Missing lastAccessed is not evidence of age.
const docs=new Set(['https://riseandfall.baronsmariani.org','https://capable.acorsica.org']);
export const START_RATIO=0.8;
const MAX_SCREENED_TABS=3;
function rankedTabs(tabs){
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
 return candidates;
}
export function chooseTab(tabs){return rankedTabs(tabs)[0]??null;}
export async function conversationQuiescent(tab,peer,browserInstanceId){
 try{
  const result=await peer.call('page.evaluate',{browser_instance_id:browserInstanceId,
    tabId:tab.id,expectedUrl:tab.url,code:statusCode});
  const v=result?.value;
  return v?.ok===true&&v.composer_present===true&&v.composer_blank===true&&
   v.generating===false&&v.stable_composer===true&&v.send_failure_visible===false;
 }catch{return false}
}
// Permanent mode and temporary pilot share the same durable rate budget.
export function boundedParkDecision(records, browserInstanceId, nowMs) {
 const hour=3600000, cooldown=300000;
 if(!Number.isFinite(nowMs))return 'receipt_time_invalid';
 const relevant=records.filter(r=>r.browser_instance_id===browserInstanceId);
 if(relevant.some(r=>['prepared','close_unknown','wake_prepared','wake_unknown'].includes(r.state)))return 'receipt_unresolved';
 const timestamps=relevant.map(r=>Date.parse(r.created_at));
 if(timestamps.some(t=>!Number.isFinite(t)||t>nowMs))return 'receipt_time_invalid';
 const recent=timestamps.filter(t=>nowMs-t<hour);
 if(recent.length>=3)return 'hourly_limit';
 if(recent.some(t=>nowMs-t<cooldown))return 'cooldown';
 return 'admitted';
}
export function pilotParkDecision(records, browserInstanceId, nowMs, untilMs) {
 const hour=3600000;
 if(!Number.isFinite(nowMs)||!Number.isFinite(untilMs)||untilMs-nowMs>hour)return 'pilot_window_invalid';
 if(nowMs>=untilMs)return 'pilot_expired';
 const decision=boundedParkDecision(records,browserInstanceId,nowMs);
 return decision==='admitted'?decision:'pilot_'+decision;
}
export async function regulateOnce({session,registry,browserInstanceId,pressure,park,apply=false,batchIndex=0,pilotUntilMs=null,standing=false,now=Date.now}){
 if(standing&&pilotUntilMs!==null)throw Error('regulation_modes_conflict');
 if(standing&&!apply)throw Error('standing_requires_apply');
 const before=pressure();
 if(!Number.isFinite(before)||before<0)throw Error('regulation_pressure_unknown');
 if(before<START_RATIO)return {decision:'reserve_sufficient',ratio:before};
 const bounded=standing||pilotUntilMs!==null;
 const decisionNow=()=>standing?boundedParkDecision(registry.list(),browserInstanceId,now()):pilotParkDecision(registry.list(),browserInstanceId,now(),pilotUntilMs);
 if(bounded){
  if(!apply)throw Error('pilot_requires_apply');
  if(typeof registry?.list!=='function')throw Error('regulation_registry_required');
  const decision=decisionNow();
  if(decision!=='admitted')return {decision,ratio:before};
 }
 const inventory=await session.call('tabs.list',{browser_instance_id:browserInstanceId});
 if(!Array.isArray(inventory?.tabs))throw Error('regulation_inventory_unavailable');
 const candidates=rankedTabs(inventory.tabs);
 if(!candidates.length)return {decision:'no_eligible_tab',ratio:before};
 // Screen a bounded batch without effects. A busy or unverified conversation
 // must not prevent a different quiescent candidate from being considered.
 if(!Number.isSafeInteger(batchIndex)||batchIndex<0)throw Error('regulation_batch_invalid');
 const batches=Math.ceil(candidates.length/MAX_SCREENED_TABS);
 const batch=batchIndex%batches;
 let c=null, screened=0;
 for(const candidate of candidates.slice(batch*MAX_SCREENED_TABS,(batch+1)*MAX_SCREENED_TABS)){
  screened++;
  if(candidate.kind==='document'||await conversationQuiescent({id:candidate.tabId,url:candidate.expectedUrl},session,browserInstanceId)){
   c=candidate;break;
  }
 }
 if(!c)return {decision:'no_quiescent_tab_in_batch',ratio:before,screened,batch,batches};
 const view={tab_id:c.tabId,origin:c.origin,kind:c.kind,last_accessed_known:c.lastAccessed!==null};
 if(!apply)return {decision:'review_only',ratio:before,candidate:view,batch,batches};
 const current=pressure();
 if(!Number.isFinite(current)||current<0)throw Error('regulation_pressure_unknown');
 if(current<START_RATIO)return {decision:'reserve_sufficient',ratio:current};
 // Revalidate eligibility and activity under the existing tab lease. Never
 // proceed to another candidate after a park attempt with unknown outcome.
 const guard=async(tab,peer)=>{
  const livePressure=pressure();
  if(!Number.isFinite(livePressure)||livePressure<START_RATIO)return false;
  if(bounded&&decisionNow()!=='admitted')return false;
  const live=chooseTab([tab]);
  if(!live||live.tabId!==c.tabId||live.expectedUrl!==c.expectedUrl||live.kind!==c.kind)return false;
  return c.kind==='document'||conversationQuiescent(tab,peer,browserInstanceId);
 };
 const r=await park(session,registry,{browserInstanceId,tabId:c.tabId,expectedUrl:c.expectedUrl,guard,reason:'cooperative-memory-reserve'});
 return {decision:'parked',ratio_before:current,ratio_after:pressure(),candidate:view,record_id:r.id,snapshot_due:r.snapshot_due};
}
