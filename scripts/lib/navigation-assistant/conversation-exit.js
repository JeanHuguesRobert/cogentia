/** Conversation exit is a handoff, not authority to close a browser tab.
 * The caller verifies the CPS checkpoint and supplies actual Turn evidence.
 * Only an already admitted browser session may consume an exit.
 */
import {randomUUID} from 'node:crypto';
import {canonicalConversationUrl,tabMemoryRef} from './tab-memory.js';
import {closeIdentifiedTab} from './tab-close.js';
import {conversationQuiescent} from './tab-regulation.js';
import {readRenderedTurnBoundary} from '../../../browser-stdlib/adapters/chatgpt-conversation.js';

const boundedString=(s,max=500)=>typeof s==='string'&&s.length>0&&s.length<=max;
const ids=x=>Array.isArray(x)&&x.length<=32&&x.every(s=>boundedString(s,200));
export const conversationExitPending=x=>['waiting','ready'].includes(x?.state);
const pending=conversationExitPending;
const author='Navigation Assistant (Conversation exit)';
function targetValid(t){
 return boundedString(t?.browser_id,128)&&Number.isSafeInteger(t.tab_id)&&t.tab_id>0&&
  canonicalConversationUrl(t.exact_url)!==null&&t.conversation_ref===tabMemoryRef(t.browser_id,{id:t.tab_id,url:t.exact_url});
}
function bound(t,b){
 return b?.status==='observed'&&b.browser_id===t.browser_id&&b.tab_id===t.tab_id&&b.conversation_ref===t.conversation_ref;
}
function patch(memory,ref,revision,intent,extra={}){
 return memory.patch(ref,{revision,patch:{conversation_exit:intent,...extra},declared_author:author,source_ref:intent.checkpoint_ref});
}
function settle(memory,intent,state,extra={}){
 const current=memory.read(intent.conversation_ref);
 if(current.value.conversation_exit?.id!==intent.id||current.value.conversation_exit.state!=='dispatching')
  throw Error('exit_receipt_reconciliation_required');
 return patch(memory,intent.conversation_ref,current.revision,{...intent,state,settled_at:new Date().toISOString()},extra);
}
/** Called once during the final user Turn, after a verified durable handoff.
 * A completed prior answer is not an exit boundary. No browser effect.
 */
export function prepareConversationExit({memory,target,boundary,checkpointRef,revision}){
 if(!targetValid(target)||!bound(target,boundary)||!boundedString(checkpointRef)||
  !['generating','user_message_observed'].includes(boundary.state)||!boundedString(boundary.user_key,200)||!ids(boundary.response_ids))
  throw Error('exit_boundary_not_current');
 const current=memory.read(target.conversation_ref);
 if(current.revision!==revision)throw Error('memory_revision_conflict');
 if(['waiting','ready','dispatching','close_unknown'].includes(current.value.conversation_exit?.state))
  throw Error('exit_already_pending_or_unreconciled');
 const intent={...target,id:randomUUID(),state:'waiting',user_key:boundary.user_key,
  response_ids:[...new Set(boundary.response_ids)].sort(),checkpoint_ref:checkpointRef,
  prepared_at:new Date().toISOString()};
 return patch(memory,target.conversation_ref,revision,intent,{ready_to_close:true});
}
/** Do not use chronological assumptions about different rendered responses.
 * Only the same observed user Turn and, when available, response identity
 * may qualify the final boundary. Missing evidence is not completion.
 */
export function conversationExitDecision(intent,boundary){
 if(!pending(intent))return 'not_pending';
 if(!targetValid(intent)||!bound(intent,boundary))return 'target_unconfirmed';
 if(!boundedString(boundary.user_key,200)||!ids(boundary.response_ids))return 'boundary_unconfirmed';
 if(boundary.user_key!==intent.user_key)return 'superseded';
 if(boundary.response_ids.length&&intent.response_ids.some(id=>!boundary.response_ids.includes(id)))return 'superseded';
 if(intent.final_response_ids&&boundary.response_ids.length&&JSON.stringify([...new Set(boundary.response_ids)].sort())!==JSON.stringify(intent.final_response_ids))return 'superseded';
 if(boundary.state!=='completed_observed'||!boundary.response_ids.length)return 'waiting';
 return 'ready';
}
/** Read-only observation can return a ready candidate, but cannot confer
 * authority. The injected session must already be admitted for this close;
 * a free JSON note never grants it. Recheck under the existing tab lease.
 */
export async function executeConversationExit({memory,ref,boundary,admittedSession}){
 const initial=memory.read(ref),intent=initial.value.conversation_exit;
 const decision=conversationExitDecision(intent,boundary);
 if(decision==='superseded'){
  patch(memory,ref,initial.revision,{...intent,state:'cancelled',reason:decision},{ready_to_close:false});
  return {status:'cancelled'};
 }
 if(decision!=='ready')return {status:decision};
 if(!admittedSession){
  if(intent.state==='waiting')patch(memory,ref,initial.revision,{...intent,state:'ready',final_response_ids:[...new Set(boundary.response_ids)].sort(),ready_at:new Date().toISOString()});
  return {status:'ready',dispatch:'not_admitted'};
 }
 const {browser_id:b,tab_id:t,exact_url:u}=intent;
 let dispatched=null;
 const expectedIds=JSON.stringify([...new Set(boundary.response_ids)].sort());
 async function verify(peer){
  const r=await peer.call('page.evaluate',{browser_instance_id:b,tabId:t,expectedUrl:u,
   code:'('+readRenderedTurnBoundary.toString()+')('+JSON.stringify(u)+')'});
  if(r?.tab?.id!==t||r.tab.url!==u||!r.value)throw Error('exit_target_changed');
  const current={...r.value,status:'observed',browser_id:b,tab_id:t,conversation_ref:ref};
  if(conversationExitDecision(intent,current)!=='ready'||
   JSON.stringify([...new Set(current.response_ids)].sort())!==expectedIds)throw Error('exit_turn_changed');
 }
 try{
  // Older native bridges ignored expectedUrl in tabs.close. Do not silently
  // downgrade this operation to an ID-only close during extension convergence.
  const peers=(await admittedSession.call('browser.instances')).browsers;
  const matching=Array.isArray(peers)?peers.filter(p=>p.registered&&!p.provider&&p.browser_instance_id===b):[];
  const version=matching.length===1&&/^\d+\.\d+\.\d+$/.test(matching[0].extension_version||'')?matching[0].extension_version.split('.').map(Number):null;
  if(!version||version[0]<1||version[0]===1&&version[1]===0&&version[2]<39)throw Error('exit_native_close_not_qualified');
  await closeIdentifiedTab(admittedSession,{browserInstanceId:b,tabId:t,expectedUrl:u,
   async beforeClose(tab,peer){
    if(tab.discarded===true||tab.pendingUrl)throw Error('exit_target_changed');
    if(!await conversationQuiescent(tab,peer,b))throw Error('exit_not_quiescent');
    await verify(peer);
    const current=memory.read(ref);
    if(current.revision!==initial.revision||current.value.conversation_exit?.id!==intent.id||
     current.value.ready_to_close!==true)throw Error('exit_checkpoint_changed');
    const next={...intent,state:'dispatching',final_response_ids:JSON.parse(expectedIds),dispatched_at:new Date().toISOString()};
    patch(memory,ref,current.revision,next);dispatched=next;
   }});
  const after=await admittedSession.call('tabs.list',{browser_instance_id:b});
  if(!Array.isArray(after?.tabs)||after.tabs.some(tab=>tab.id===t))throw Error('exit_absence_unconfirmed');
 }catch(error){
  if(dispatched){
   settle(memory,dispatched,'close_unknown',{ready_to_close:false});
   return {status:'close_unknown',reason:error.message};
  }
  return {status:'not_dispatched',reason:error.message};
 }
 settle(memory,dispatched,'closed',{ready_to_close:false,conversation_disposition:'archive'});
 return {status:'closed',closedTabId:t};
}
