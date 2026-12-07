/** A single-turn lifecycle for the FIFO, using only governed John commands
 * and the canonical native MCP return. The operator supplies a real admission
 * verifier, a canonical non-assigned continuation producer, a restricted
 * journal reader and an independently authorized, lease-bound close transport.
 * There is no ungoverned default and no assistant-output inspection.
 */
import {setTimeout as delay} from 'node:timers/promises';
const root='https://chatgpt.com/';
const continuation=/^ctn_chatgpt_browser_[a-f0-9]{32}$/;
const localRequest=/^local_[a-f0-9]{32}$/;
const ownedTabRef=/^owned-tab:[a-f0-9-]{36}$/;
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const reject=code=>{throw Error(code);};

export function projectChatgptMcpReturn(events,binding){
 const {continuationId,attemptId,bindingRef}=binding;
 const topic='continuation:'+continuationId;
 if(!Array.isArray(events)||events.some(e=>e?.topic?.id!==topic))
   reject('mcp_return_topic_mismatch');
 const rows=events.filter(e=>e.actor_ref==='cop:continuation-result-recognizer'&&
   e.payload?.profile==='cop.continuation-result/v1'&&e.payload.phase==='returned');
 if(!rows.length)return null;
 if(rows.length!==1)reject('mcp_return_ambiguous');
 const r=rows[0], p=r.payload, step=p.candidate_result;
 const native=events.filter(e=>e.payload?.surface==='mcp'&&e.meta?.transport==='mcp'&&
   e.payload?.attempt_id===attemptId&&e.payload.execution_binding_ref===bindingRef&&
   e.payload?.candidate_result?.continuation_id===continuationId&&
   nonempty(e.idempotency_key)&&r.parent_event_ids?.includes(e.idempotency_key));
 if(native.length!==1||p.continuation_id!==continuationId||
   p.correlation_valid!==true||p.schema_valid!==true||
   step?.continuation_id!==continuationId||step.protocol!=='cogentia.step_result/v1'||
   step.status!=='answered'||!nonempty(step.result?.answer)||!nonempty(r.event_id)||
   step.result.answer!==native[0].payload.candidate_result.result?.answer)
   reject('mcp_return_unverified');
 return {answer:step.result.answer,receiptRef:r.event_id};
}

export function createChatgptMcpLifecycle({browserInstanceId,admit,prepare,invoke,
 readTopic,closeOwnedTab,pollMs=250}={}){
 if(browserInstanceId!=='fracta2-hosted'||
   [admit,prepare,invoke,readTopic,closeOwnedTab].some(fn=>typeof fn!=='function')||
   !Number.isSafeInteger(pollMs)||pollMs<10||pollMs>10000)
   reject('governed_mcp_lifecycle_dependencies_required');
 // In-memory ownership deliberately does not survive process loss; SQLite's
 // FIFO holds that slot on restart until an independent reconciliation.
 const owned=new Map();
 const closing=new Set();
 return {
  async runTurn(question,{requestId,browserInstanceId:targetInstance,signal,onTab}={}){
   if(!localRequest.test(requestId??'')||targetInstance!==browserInstanceId||
     !signal||typeof onTab!=='function'||!nonempty(question)||question.length>4500||
     owned.has(requestId))reject('mcp_lifecycle_request_invalid');
   signal.throwIfAborted();
   const admission=await admit({requestId,browserInstanceId,signal});
   if(admission?.granted!==true||!nonempty(admission.permissionRef)||
      !nonempty(admission.mandateRef)||!nonempty(admission.budgetRef))
     reject('mcp_lifecycle_admission_denied');
   signal.throwIfAborted();
   const p=await prepare({requestId,question,admission,signal});
   if(!continuation.test(p?.continuationId??'')||p.attemptId!=='a1'||
      p.bindingRef!=='binding:'+p.continuationId||!nonempty(p.prompt)||
      p.prompt.length>6000||!p.prompt.includes(p.continuationId)||p.duplicate!==false)
     reject('mcp_lifecycle_preparation_unverified');
   const call=async(action,args)=>{
     signal.throwIfAborted();
     const s=await invoke(action,p.continuationId,{action,...args},0,{signal});
     signal.throwIfAborted();
     if(s?.ok!==true||!nonempty(s.request_id)||!s.observation)
       reject('mcp_lifecycle_browser_unconfirmed');
     return s;
   };
   const created=await call('ensure_tab',{fresh_only:true});
   const t=created.observation;
   if(t.created!==true||t.reused!==false||!Number.isSafeInteger(t.tab_id)||t.tab_id<1||
     !ownedTabRef.test(t.ownership_ref??''))
     reject('mcp_lifecycle_new_tab_required');
   const tab=Object.freeze({browserInstanceId,tabId:t.tab_id,expectedUrl:root,
     creationRef:created.request_id,continuationId:p.continuationId,ownershipRef:t.ownership_ref});
   const ownership=Object.freeze({tab,requestId,continuationId:p.continuationId,
     creationRef:created.request_id});
   onTab(tab);
   owned.set(requestId,ownership);
   const bound={tab_id:tab.tabId,ownership_ref:tab.ownershipRef,expected_continuation_id:p.continuationId};
   const ready=(await call('status',bound)).observation;
   if(ready.tab_id!==tab.tabId||ready.stable_composer!==true||ready.composer_blank!==true||
     ready.generating!==false)reject('mcp_lifecycle_composer_not_ready');
   const sent=(await call('submit',{...bound,prompt:p.prompt})).observation;
   if(sent.tab_id!==tab.tabId||sent.submitted!==true||
      sent.delivery_state!=='ui_click_dispatched_not_model_result')
     reject('mcp_lifecycle_submit_unconfirmed');
   while(true){
     signal.throwIfAborted();
     const r=projectChatgptMcpReturn(await readTopic('continuation:'+p.continuationId,{signal}),p);
     signal.throwIfAborted();
     if(r)return {...r,tab};
     await delay(pollMs,null,{signal});
   }
  },
  async closeTab(target,{signal,requestId,reason}={}){
   const evidence=owned.get(requestId);
   if(!signal||!evidence||closing.has(requestId)||evidence.tab.tabId!==target?.tabId||
      target.browserInstanceId!==browserInstanceId||target.expectedUrl!==root||
      target.creationRef!==evidence.creationRef||target.continuationId!==evidence.continuationId||
      target.ownershipRef!==evidence.tab.ownershipRef||
      !['answered','timed_out'].includes(reason))reject('mcp_lifecycle_close_not_owned');
   signal.throwIfAborted();
   // This transport must verify its own close authority and exact creation
   // receipt, then check current URL and identity under the same tab lease.
   closing.add(requestId); // Never repeat an ambiguous close.
   const closed=await closeOwnedTab({ownership:evidence,reason,signal});
   signal.throwIfAborted();
   if(closed?.closedTabId!==target.tabId||!nonempty(closed.receiptRef))
     reject('mcp_lifecycle_close_unverified');
   owned.delete(requestId);
   closing.delete(requestId);
   return {closedTabId:closed.closedTabId,receiptRef:closed.receiptRef};
  },
 };
}
