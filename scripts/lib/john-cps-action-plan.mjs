/** Read-only projection of the next action of an explicitly admitted CPS
 * dispatch. The source journal, not a client request, selects the prompt,
 * tab and operation. Historical synchronous intents are not adopted. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {projectPacketTemperature} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {buildAssignedChatgptCpsPrompt,reservationAndClaimCurrent,CPS_TASK_TRANSPORT} from './chatgpt-cps-assigned-dispatch.js';
import {buildCpsJohnBrowserRequest} from './chatgpt-cps-john-dispatch.js';
import {inspectJohnCanonicalChatgptTurnReceipt} from './john-cop-chatgpt-turn-execution.js';
const REF='mandate:jhn:john-root',BUDGET='budget:'+REF;
const PROFILE='cop.continuation-browser-dispatch/v1';
export {CPS_TASK_TRANSPORT};
const refuse=status=>({ok:false,status});
export function inspectCpsActionPlan({store,auth,continuation_id,verifyIssuer,providerPermissionRef,now=new Date()}={}){
 if(store?.kind!=='sqlite'||!/^ctn_chatgpt_browser_[a-f0-9]{32}$/.test(continuation_id||'')||typeof verifyIssuer!=='function'||typeof providerPermissionRef!=='string'||!providerPermissionRef)return refuse('source_unconfigured');
 const topic='continuation:'+continuation_id,key='chatgpt-browser:'+continuation_id+':first-dispatch-intent';
 const events=store.listTopic(topic),intent=store.eventByIdempotency(key),p=intent?.payload;
 const c=events.find(e=>e.payload?.profile==='cop/continuation')?.payload?.continuation;
 if(!c||c.continuation_id!==continuation_id||c.provider!=='chatgpt'||c.channel!=='browser'||c.lifecycle!=='suspended'||c.resumeTo!=='handler:chatgpt-browser-result-observer'||c.state?.dispatch_mode!=='cps:assigned-browser-turn/v1'||intent?.actor_ref!=='cop:cps-assigned-dispatch'||p?.profile!==PROFILE||p.phase!=='intent_committed'||p.continuation_id!==continuation_id||p.dispatch_transport!==CPS_TASK_TRANSPORT||intent.topic?.id!==topic||p.provider_permission_receipt_ref!==providerPermissionRef||store.auditTopicCommitment(topic)?.ok!==true)return refuse('durable_intent_not_verified');
 if(events.some(e=>e.payload?.profile===PROFILE&&['delivery_unconfirmed','ui_click_dispatched_not_model_result'].includes(e.payload.phase)||e.payload?.profile==='cop.continuation-abandonment/v1'))return refuse('dispatch_already_terminal');
 if(store.auditTopicCommitment('execution-budget:'+BUDGET)?.ok!==true||store.auditTopicCommitment('packet-coordination:'+c.packet_ref)?.ok!==true)return refuse('source_commitment_unverified');
 const grant=typeof p.budget_authorization_ref==='string'&&store.listTopic('execution-budget:'+BUDGET).find(e=>e.event_type==='ExecutionBudgetGrant'&&e.payload?.mandate_ref===REF&&(e.idempotency_key||'cop:event:'+e.event_id)===p.budget_authorization_ref);
 if(!grant)return refuse('budget_source_unverified');
 const returned=events.some(e=>e.payload?.profile==='cop.continuation-result/v1'&&e.payload.phase==='returned');
 const prompt=buildAssignedChatgptCpsPrompt(c);if(!prompt.ok)return refuse('invalid_prompt_projection');
 const fixedTab=p.initial_tab_id;
 if(fixedTab!==null&&(!Number.isSafeInteger(fixedTab)||fixedTab<1))return refuse('invalid_initial_tab_binding');
 const steps=[];
 const check=(action,args)=>{
  const request=buildCpsJohnBrowserRequest(action,continuation_id,args,0,{maxElapsedMs:120000});
  const receipt=inspectJohnCanonicalChatgptTurnReceipt({store,auth,request});
  if(receipt.verified===true){steps.push({action,receipt_ref:receipt.receipt_ref});return {request,receipt};}
  if(receipt.status!=='receipt_not_available')return {error:'receipt_unverified'};
  const reserved=store.eventByIdempotency('execution-budget:reserve:'+BUDGET+':chatgpt-turn:'+request.request_id);
  return {request,waiting:!!reserved};
 };
 // A previously executed act can be observed independently of current
 // permission to perform another. Only a NEW action needs live admission.
 function next(stage){
  if(stage.error)return refuse(stage.error);
  if(returned)return refuse('returned_without_verified_click');
  if(stage.waiting)return {ok:true,status:'awaiting_receipt',steps,request:stage.request};
  const m=resolveMandate(store,REF),policy=m?.scope?.chatgpt_turn_policy;
  const issuer=m&&verifyIssuer({mandate:m,mandate_ref:REF,store});
  if(!m||issuer?.verified!==true||issuer.principal_ref!=='principal:jhn'||issuer.mandate_ref!==REF||p.mandate_authorization_ref!==REF+'@'+m.version||!evaluateMandate(store,{mandate_ref:REF,version_pin:m.version,expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn',capability:'browser.chatgpt.turn',at_time:now}).granted||policy?.origin!=='https://chatgpt.com'||policy.browser_instance_id!=='fracta2-hosted'||policy.require_cop_result_receipt!==true||!policy.operations?.includes('submit_prompt')||!projectPacketTemperature(store,{packet_ref:topic}).runnable||!reservationAndClaimCurrent(store,c,now))return refuse('current_action_not_admitted');
  return {ok:true,status:'ready',steps,request:stage.request,request_hash:hashPayload(stage.request),source_ref:'cop:event:'+intent.event_id,mandate_version:m.version};
 }
 function observation(stage){return stage.receipt?.status==='completed'?stage.receipt.observation:null;}
 let tab=fixedTab;
 if(tab===null){const stage=check('ensure_tab',{action:'ensure_tab'});if(!stage.receipt)return next(stage);tab=observation(stage)?.tab_id;if(!Number.isSafeInteger(tab)||tab<1)return refuse('ensure_tab_outcome_unconfirmed');}
 const status=check('status',{action:'status',tab_id:tab});if(!status.receipt)return next(status);
 const v=observation(status);if(!v)return refuse('status_outcome_unconfirmed');if(v.stable_composer!==true||v.composer_blank!==true||v.generating!==false)return {ok:false,status:'composer_not_ready',steps};
 const submit=check('submit',{action:'submit',tab_id:tab,prompt:prompt.prompt});if(!submit.receipt)return next(submit);
 const sent=observation(submit);if(sent?.submitted!==true||sent.delivery_state!=='ui_click_dispatched_not_model_result')return refuse('submit_outcome_unconfirmed');
 return {ok:true,status:'dispatched',steps,execution_receipt_ref:submit.receipt.receipt_ref};
}
