/** Resident integration of canonical CPS intents and the existing Tasks worker.
 * No caller-supplied action or prompt enters this maintenance port. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {projectPacketTemperature} from '../../../inseme/packages/cop-core/src/packet-temperature.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {realpathSync,statSync} from 'node:fs';
import {createConfiguredStandingIssuerVerifier} from './cogentia-mcp-standing-mission-runtime.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createJohnBrowserCopTask} from './john-browser-cop-task.mjs';
import {inspectCpsActionPlan,CPS_TASK_TRANSPORT} from './john-cps-action-plan.mjs';
import {packetTopicForMcpTask,mcpTaskIdFromPacketTopic,temporalWorkEligibility} from './mcp-tasks-cop-pilot.mjs';
const PROFILE='cop.continuation-browser-dispatch/v1',NS='john.browser.cps.action/v1';
const TOOL='cogentia_john_run';
const ID=/^ctn_chatgpt_browser_[a-f0-9]{32}$/;
const intentKey=id=>'chatgpt-browser:'+id+':first-dispatch-intent';
const clickKey=id=>'chatgpt-browser:'+id+':first-dispatch-receipt';
const failureKey=id=>'chatgpt-browser:'+id+':first-dispatch-unconfirmed';
const declaration=(s,id)=>s.listTopic('continuation:'+id).find(e=>e.payload?.profile==='cop/continuation')?.payload?.continuation;
const owned=e=>e.payload?.phase==='created'&&e.payload.toolName===TOOL&&e.payload.access_context?.schema===NS;
const terminal=e=>['completed','failed','cancelled','cancel_requested'].includes(e.payload?.phase);
export function createCpsTaskResident({store,taskStore,auth,verifyIssuer,providerPermissionRef,primaryStoreId,ownerInstanceRef,pendingCps,commissionedWork,execute}={}){
 if(store?.kind!=='sqlite'||taskStore?.kind!=='sqlite'||typeof pendingCps!=='function'||typeof commissionedWork?.programSurface!=='function'||typeof execute!=='function')throw Error('existing_cps_task_sources_required');
 const plan=id=>inspectCpsActionPlan({store,auth,continuation_id:id,verifyIssuer,providerPermissionRef});
 async function source(id){
  const c=declaration(store,id),match=/^packet:pkt-mcp-([a-f0-9-]{36}):slot:[0-9]+$/.exec(c?.state?.assignment_ref||'');if(!match)return null;
  const taskId='task:'+match[1],topic=packetTopicForMcpTask(taskId),rows=taskStore.listTopic(topic);
  const created=rows.find(e=>e.payload?.phase==='created')?.payload,work=created?.args?.work_ref;
  if(created?.toolName!=='multimcp_program_execute'||created.owner!=='jhn:'+auth.actor||rows.some(terminal)||!/^pkt-mcp-[a-f0-9-]{36}$/.test(work||'')||taskStore.auditTopicCommitment(topic)?.ok!==true||!commissionedWork.programSurface(work))return null;
  const workTopic='packet:'+work,workRows=taskStore.listTopic(workTopic);
  const first=workRows.find(e=>e.payload?.phase==='created')?.payload,reviewed=first?.args?.request,assigned=projectPacketWorkAssignment(taskStore,{packet_ref:workTopic});
  if(!first||!Number.isFinite(Date.parse(reviewed?.turn_policy?.valid_until))||Date.parse(reviewed.turn_policy.valid_until)<=Date.now()||temporalWorkEligibility(reviewed.temporal_window)!=='ready'||assigned.status!=='assigned'||assigned.responsible_agent_ref!==auth.actor||workRows.some(terminal)||!projectPacketTemperature(taskStore,{packet_ref:workTopic}).runnable)return null;
  const p=await pendingCps({taskId,auth});
  if(p?.continuation_id!==id||p.task_ref!==c.state.assignment_ref||p.question!==c.state.question)return null;
  return p;
 }
 // New execution stages inherit the exact admitted source; they are not new
 // assignments from the Principal. The Task is just a transport of that act.
 const admit=async({continuation_id,request_hash,recovery_attempt})=>{
  if(recovery_attempt!==0||!await source(continuation_id))return null;
  const p=plan(continuation_id);
  return p.ok&&p.status==='ready'&&p.request_hash===request_hash?{admitted:true,request_hash,source_ref:p.source_ref,assignment:null}:null;
 };
 function listTasks(){return taskStore.replay().filter(owned).map(e=>mcpTaskIdFromPacketTopic(e.topic.id));}
 function record(id,p){
  const topic='continuation:'+id,key=intentKey(id),success=p.status==='dispatched';
  const outcome=store.transaction(tx=>{
   const intent=tx.eventByIdempotency(key);
   if(intent?.payload?.dispatch_transport!==CPS_TASK_TRANSPORT)throw Error('intent_changed');
   if(tx.eventByIdempotency(clickKey(id))||tx.eventByIdempotency(failureKey(id)))return false;
   if(tx.listTopic(topic).some(e=>e.payload?.profile==='cop.continuation-abandonment/v1'))return false;
   const saved=tx.append({topic_id:topic,event_type:'cop.event/v1',actor_id:'cop:cps-assigned-dispatch',subject_ref:topic,visibility:'restricted',epistemic_status:'observed',idempotency_key:success?clickKey(id):failureKey(id),causal_refs:[key,...(success?[p.execution_receipt_ref]:[])],payload:success?{profile:PROFILE,phase:'ui_click_dispatched_not_model_result',continuation_id:id,recovery_attempt:0,execution_receipt_ref:p.execution_receipt_ref,result_returned:false,receipt_basis:'mandated_john_dispatcher'}:{profile:PROFILE,phase:'delivery_unconfirmed',continuation_id:id,recovery_attempt:0,diagnostic_code:'durable_action_'+p.status,click_delivery_proven:false,outcome_ambiguous:true,retry_authorized:false}});
   if(!saved.ok)throw Error('dispatch_receipt_commit_failed');return true;
  });
  if(!outcome.ok)throw Error(outcome.error);return outcome.value;
 }
 const tasks=createJohnBrowserCopTask({taskStore,receiptStore:store,primaryStoreId,ownerInstanceRef,admit,sourceBoundStage:true,
  authorizationForTask:async()=>auth,listTaskIds:listTasks,
  execute:async({request,auth})=>{
   const id=/ctn_chatgpt_browser_[a-f0-9]{32}/.exec(request.request_id)?.[0];
   await execute({request,auth});
   if(id){const p=plan(id);if(p.ok&&p.status==='dispatched')record(id,p);}
  }});
 let running=false,started=false,cursor='';
 async function step({max_actions=3}={}){
  if(!started||running)return {ok:false,status:running?'busy':'not_started',scanned:0,scheduled:0,waiting:0,completed:0,needs_reconciliation:0};
  if(!Number.isSafeInteger(max_actions)||max_actions<1||max_actions>3)throw Error('invalid_action_bound');
  running=true;const out={ok:true,status:'observed',scanned:0,scheduled:0,waiting:0,completed:0,needs_reconciliation:0};
  try{
   const ids=store.replay().filter(e=>e.payload?.profile===PROFILE&&e.payload.phase==='intent_committed'&&e.payload.dispatch_transport===CPS_TASK_TRANSPORT&&ID.test(e.payload.continuation_id||''))
    .map(e=>e.payload.continuation_id).filter(id=>!store.eventByIdempotency(clickKey(id))&&!store.eventByIdempotency(failureKey(id))&&!store.listTopic('continuation:'+id).some(e=>e.payload?.profile==='cop.continuation-abandonment/v1')).sort();
   const selected=[...ids.filter(x=>x>cursor),...ids.filter(x=>x<=cursor)].slice(0,max_actions);
   for(const id of selected){out.scanned++;cursor=id;
    try{
     const p=plan(id);
     if(p.status==='dispatched'){if(record(id,p))out.completed++;continue;}
     if(!p.ok){if(['ensure_tab_outcome_unconfirmed','status_outcome_unconfirmed','submit_outcome_unconfirmed','composer_not_ready'].includes(p.status))record(id,p);out.needs_reconciliation++;continue;}
     const request=p.request,taskId=tasks.taskIdFor({request,auth});
     let current;try{current=await tasks.adapter.get({taskId,auth});}catch(e){if(e.code!=='unknown_task')throw e;}
     if(current){
      if(!tasks.pilot.auditPacket(taskId).ok)throw Error('action_task_audit_failed');
      const created=taskStore.listTopic(packetTopicForMcpTask(taskId)).find(owned)?.payload;
      if(created?.access_context?.request_hash!==hashPayload(request))throw Error('action_task_hash_changed');
      if(current.statusMessage==='outcome_unknown_reconciliation_required'){
       const observed=await tasks.reconcile(taskId,auth);if(!observed.ok)out.needs_reconciliation++;else out.waiting++;
      }else if(current.status==='working'){
       if(p.status==='ready'&&await source(id)){const scheduled=await tasks.bridge.schedule(taskId,auth);if(scheduled.scheduled)out.scheduled++;else out.waiting++;}else out.waiting++;
      }else out.needs_reconciliation++;
      continue;
     }
     if(p.status!=='ready'||!await source(id)){out.needs_reconciliation++;continue;}
     const created=await tasks.adapter.create({name:TOOL,args:{request},auth});
     if(created.taskId!==taskId)throw Error('action_task_identity_changed');out.scheduled++;
    }catch{out.needs_reconciliation++;}
   }
   if(out.needs_reconciliation){out.ok=false;out.status='needs_reconciliation';}return out;
  }finally{running=false;}
 }
 return {enabled:true,step,tasks,async start(){if(started)return;tasks.bridge.start();started=true;const recovery=await tasks.bridge.recover();for(const id of listTasks()){const t=await tasks.adapter.get({taskId:id,auth});if(t.statusMessage==='outcome_unknown_reconciliation_required')await tasks.reconcile(id,auth);}return recovery;},close(){tasks.bridge.stop();started=false;}};
}
export function createMcpCpsTaskRuntime(env,{store,multiMcpRuntime,commissionedWork,coreAccessor}={}){
 if(env.COGENTIA_CPS_DURABLE_ACTIONS_ENABLED!=='1')return {enabled:false,async start(){},close(){}};
 const permission=String(env.COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF||'').trim();
 if(!permission||env.COGENTIA_CPS_BROWSER_DISPATCH_ENABLED!=='1'||!String(env.COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS||'').split(',').map(x=>x.trim()).includes('chatgpt:browser')||!multiMcpRuntime?.enabled||!store)throw Error('durable_cps_existing_authority_required');
 const filename=env.COGENTIA_MCP_TASKS_COP_DATABASE;
 if(!filename||realpathSync(filename)!==filename||!statSync(filename).isFile())throw Error('durable_cps_existing_task_store_required');
 const auth=resolveCallerAuth(env,{headers:{authorization:'Bearer '+env.COGENTIA_MCP_JHN_TOKEN,'x-cogentia-actor':'agent:jhn','x-cogentia-principal':'principal:jhn','x-cogentia-mandate':'mandate:chatgpt-corpus-coding'}});
 if(auth.reason!=='jhn_attested'||!auth.allowMutate)throw Error('durable_cps_existing_transport_required');
 const verifyIssuer=createConfiguredStandingIssuerVerifier(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS),taskStore=createSqliteCopEventStore(filename);
 try{
  const live=createCpsTaskResident({store,taskStore,auth,verifyIssuer,providerPermissionRef:permission,primaryStoreId:env.COGENTIA_MCP_LOCAL_STORE_ID,ownerInstanceRef:env.COGENTIA_MCP_LOCAL_INSTANCE_REF,pendingCps:args=>multiMcpRuntime.pendingCps(args),commissionedWork,
   execute:({request,auth})=>coreAccessor().callTool(TOOL,{request:structuredClone(request)},{auth,canonicalCpsActionTask:true})});
  return {...live,close(){live.close();taskStore.close();}};
 }catch(e){taskStore.close();throw e;}
}
