/** Server-side binding of the FIFO lifecycle to the existing signed John
 * admission, COP budget/claim ledger, event store and MCP turn transport.
 * The separately authorized close action uses the same canonical John
 * transport, never direct gateway access or shell execution.
 */
import {createHash,randomUUID} from 'node:crypto';
import {createCpsDefaultAssignedWorker} from './chatgpt-cps-default-worker.js';
import {createGovernedJohnBrowserAction} from './chatgpt-cps-john-dispatch.js';
import {createChatgptMcpLifecycle} from './chatgpt-mcp-lifecycle.mjs';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {declaredContinuationRecord} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {EventStorePacketClaimCoordinator} from '../../../inseme/packages/cop-kernel/src/packetCoordination.js';

const root='mandate:jhn:john-root';
const agent='agent:jhn';
const budget='budget:'+root;
const localRequest=/^local_[a-f0-9]{32}$/;
const refuse=code=>{throw Error(code);};

export function createCanonicalChatgptMcpLifecycle({browserInstanceId,store,verifyIssuer,
 env={},fetchImpl,pollMs}={}){
 if(env.COGENTIA_CPS_BROWSER_TAB_ID||
   typeof store?.auditTopicCommitment!=='function')
   refuse('mcp_lifecycle_requires_dedicated_tab_and_authorized_close');
 // Reuse the same provider permission, verified mandate lineage and budget
 // gate as the resident CPS worker, not its separate assigned-task dispatch.
 const worker=createCpsDefaultAssignedWorker({store,env,verifyIssuer,fetchImpl});
 if(!worker)refuse('mcp_lifecycle_canonical_admission_unavailable');
 const invoke=createGovernedJohnBrowserAction({token:env.COGENTIA_MCP_JHN_TOKEN,fetchImpl});
 async function admit(){
   const a=await worker.admit();
   const current=resolveMandate(store,root);
   const closeAdmitted=current?.scope?.chatgpt_turn_policy?.operations?.includes('close_owned_tab')===true&&
     a?.authorization_ref===root+'@'+current.version;
   const available=closeAdmitted?createEventSourcedExecutionBudgetLedger({store,budget_id:budget,
     require_authority_grant:true}).snapshot().available?.max_steps:0;
   // One native-result reservation and four bounded John calls of up to 3 steps.
   return a?.granted===true&&a.provider_permitted===true&&a.budget_admitted===true&&
     closeAdmitted&&available>=13
     ?{granted:true,permissionRef:a.provider_permission_receipt_ref,
       mandateRef:a.authorization_ref,budgetRef:a.budget_authorization_ref}
     :{granted:false};
 }
 async function prepare({requestId,question,admission,signal}){
   if(!localRequest.test(requestId)||typeof question!=='string'||
      !question.trim()||question.length>4500)refuse('mcp_lifecycle_bad_question');
   const continuationId='ctn_chatgpt_browser_'+createHash('sha256')
     .update('magistral-fifo:'+requestId).digest('hex').slice(0,32);
   const packet='packet:'+continuationId;
   const topic='continuation:'+continuationId;
   const attemptId='a1', bindingRef='binding:'+continuationId, challenge='browser-'+randomUUID();
   const submission={protocol:'cop.continuation-result-submit/v0',continuation_id:continuationId,
     attempt_id:attemptId,execution_binding_ref:bindingRef,continuation_version:'1',
     idempotency_key:'chatgpt-browser:'+continuationId+':final',
     step_result:{protocol:'cogentia.step_result/v1',continuation_id:continuationId,
       challenge,status:'answered',result:{answer:'[réponse]'}}};
   const prompt=[
     '[COGENTIA JUDGMENT - NE PAS INTERAGIR] Répondre aux messages ci-dessous.',
     'Livrer la réponse uniquement par le connecteur Cogentia. Appeler réellement cogentia_continuation_result_submit. Modifier seulement step_result.result.answer dans cet objet :',
     JSON.stringify(submission),
     'Si le connecteur manque, indiquer TOOL_UNAVAILABLE. Aucun autre acte ni communication.',
     question,
   ].join('\n\n');
   if(prompt.length>6000)refuse('mcp_lifecycle_prompt_too_long');
   signal.throwIfAborted();
   const now=await admit();
   if(now.granted!==true||now.mandateRef!==admission.mandateRef||
     now.permissionRef!==admission.permissionRef||now.budgetRef!==admission.budgetRef)
     refuse('mcp_lifecycle_admission_changed');
   signal.throwIfAborted();
   if(store.listTopic(topic).some(e=>e.payload?.profile==='cop/continuation'))
     refuse('mcp_lifecycle_preparation_already_exists');
   const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:budget,require_authority_grant:true});
   const reservation=ledger.reserve({idempotency_key:'chatgpt-browser:'+continuationId,
     expected_version:ledger.snapshot().version,demand:{max_steps:1}});
   if(!reservation.ok||reservation.duplicate)refuse('mcp_lifecycle_reservation_unavailable');
   const reservationId=reservation.reservation.reservation_id;
   const coordinator=new EventStorePacketClaimCoordinator({store});
   let claim;
   try{
     claim=await coordinator.tryClaim({packetRef:packet,handlerRef:agent,ttlMs:900000});
     if(!claim.ok)refuse('mcp_lifecycle_claim_unavailable');
     signal.throwIfAborted();
     const record=declaredContinuationRecord({continuation_id:continuationId,packet_ref:packet,
       version:1,attempt_id:attemptId,execution_binding_ref:bindingRef,lifecycle:'suspended',
       correlation:{challenge},budget_reservation_id:reservationId,
       claim:{claim_id:claim.claim.claim_id,epoch:claim.claim.epoch,
         expected_generation:coordinator.inspect(packet).generation},
       provider:'chatgpt',channel:'browser',resumeTo:'handler:chatgpt-browser-result-observer',
       expected_result:{schema:'cogentia.step_result/v1'},
       state:{dispatch_mode:'magistral:mcp-fifo/v1',request_ref:requestId,
         mandate_ref:admission.mandateRef,provider_permission_ref:admission.permissionRef}});
     const saved=store.append(record);
     if(!saved.ok||saved.duplicate)refuse('mcp_lifecycle_declaration_unconfirmed');
   }catch(error){
     // No browser call has happened. Keep an ambiguous append reserved rather
     // than withdrawing authority from a declaration which may have committed.
     if(!store.eventByIdempotency('continuation:'+continuationId+':declared')){
       try{
         if(claim?.ok)await coordinator.release({packetRef:packet,claimId:claim.claim.claim_id,
           handlerRef:agent,epoch:claim.claim.epoch});
       }finally{
         ledger.release({reservation_id:reservationId,expected_version:ledger.snapshot().version});
       }
     }
     throw error;
   }
   return {continuationId,attemptId,bindingRef,duplicate:false,prompt};
 }
 async function closeOwnedTab({ownership,signal}){
   const {tab,continuationId}=ownership;
   const closed=await invoke('close_owned_tab',continuationId,{action:'close_owned_tab',
     tab_id:tab.tabId,ownership_ref:tab.ownershipRef,expected_continuation_id:continuationId},0,{signal});
   if(closed?.ok!==true||closed.observation?.closed!==true||closed.observation.tab_id!==tab.tabId||
      typeof closed.receipt_ref!=='string'||!closed.receipt_ref.startsWith('cop:event:'))
     refuse('mcp_lifecycle_governed_close_unconfirmed');
   return {closedTabId:tab.tabId,receiptRef:closed.receipt_ref};
 }
 return createChatgptMcpLifecycle({browserInstanceId,admit,prepare,invoke,closeOwnedTab,pollMs,
   readTopic(topic,{signal}){
     signal.throwIfAborted();
     if(!/^continuation:ctn_chatgpt_browser_[a-f0-9]{32}$/.test(topic)||
        store.auditTopicCommitment(topic)?.ok!==true)refuse('mcp_lifecycle_cop_topic_unverified');
     return store.listTopic(topic);
   }});
}
