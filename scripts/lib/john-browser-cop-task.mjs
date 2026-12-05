/** Internal composition of the existing COP Tasks pilot for a single
 * already-admitted John browser act. No new public tool, provider or grant.
 * The host supplies exact CPS admission and the existing canonical executor.
 * ONA integration and HTTP composition are deliberately separate. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {createCopMcpTasksPilot,packetTopicForMcpTask,stableMcpWorkTaskId} from './mcp-tasks-cop-pilot.mjs';
import {createCopMcpTasksScheduledPilot} from './mcp-tasks-cop-scheduler.mjs';
import {inspectJohnCanonicalChatgptTurnReceipt} from './john-cop-chatgpt-turn-execution.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {validateChatgptTurnRequest} from './browser-chatgpt-turn.js';
const TOOL='cogentia_john_run';
const NAMESPACE='john.browser.cps.action/v1';
const actions=['ensure_tab','status','submit'];
const own=(x,k)=>Object.hasOwn(x||{},k);
function caller(auth){return isResolvedCallerAuth(auth)&&auth.auth==='jhn'&&auth.allowMutate===true&&auth.actor==='agent:jhn'&&auth.principal_ref==='principal:jhn'&&auth.mandate_ref==='mandate:chatgpt-corpus-coding';}
function candidate(args){
 const r=args?.request,a=r?.input?.arguments;
 const match=/^jhn-cps-(ensure_tab|status|submit)-(ctn_chatgpt_browser_[a-f0-9]{32})(?:--recovery-([12]))?$/.exec(r?.request_id||'');
 if(!match||match[1]!==a?.action||!actions.includes(a.action)||!validateChatgptTurnRequest(a).ok||r.capability!=='browser.chatgpt.turn'||r.exposure!=='bounded'||
    r.principal?.id!=='principal:jhn'||r.mandate?.id!=='mandate:chatgpt-corpus-coding'||r.budget?.id!=='budget:mandate:jhn:john-root'||
    r.handler?.kind!=='governed_reasoner'||r.handler?.allowed_capabilities?.length!==1||r.handler.allowed_capabilities[0]!==r.capability||
    Object.keys(args).length!==1||own(r.input,'continuity')||own(r.handler,'options')||Buffer.byteLength(JSON.stringify(r))>16000)return null;
 return {request:r,continuation_id:match[2],action:match[1],recovery_attempt:Number(match[3]||0),request_hash:hashPayload(r)};
}
function resultFor(receipt){
 const success=receipt.status==='completed'&&receipt.observation!==null;
 const data={ok:success,status:receipt.status,receipt_ref:receipt.receipt_ref,
   action:receipt.action,canonical_accounting:{settled_steps:receipt.settled_steps},
   observation:receipt.observation,failure_code:receipt.failure_code};
 return {content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,isError:!success};
}
export function createJohnBrowserCopTask({taskStore,receiptStore,primaryStoreId,ownerInstanceRef,admit,execute,authorizationForTask,listTaskIds,sourceBoundStage=false}={}){
 if(taskStore?.kind!=='sqlite'||receiptStore?.kind!=='sqlite'||typeof admit!=='function'||typeof execute!=='function'||typeof authorizationForTask!=='function'||typeof listTaskIds!=='function')throw TypeError('existing_stores_and_trusted_john_ports_required');
 async function admitted({args,auth}){
  const c=candidate(args);if(!caller(auth)||!c)return null;
  const a=await admit({...c,auth});
  // Assignment/provenance is independently resolved by the host. A bearer,
  // request ID or receipt lookup cannot commission a new browser action.
  if(a?.admitted!==true||a.request_hash!==c.request_hash||typeof a.source_ref!=='string'||!a.source_ref||!(a.assignment?.responsible_agent_ref===auth.actor||(sourceBoundStage&&a.assignment===null)))return null;
  return {candidate:c,assignment:a.assignment,source_ref:a.source_ref};
 }
 const owns=taskId=>taskStore.listTopic(packetTopicForMcpTask(taskId)).some(e=>e.payload?.phase==='created'&&e.payload.toolName===TOOL&&e.payload.access_context?.schema===NAMESPACE);
 const unknown=()=>Object.assign(Error('unknown_task'),{code:'unknown_task'});
 const assertOwned=taskId=>{if(!owns(taskId))throw unknown();};
 const verify=({created,auth})=>{
  const c=candidate(created.args);if(!c||!caller(auth)||created.access_context?.schema!==NAMESPACE||created.access_context?.request_hash!==c.request_hash)return null;
  const receipt=inspectJohnCanonicalChatgptTurnReceipt({store:receiptStore,auth,request:c.request});
  return receipt.verified===true?{verified:true,receipt_ref:receipt.receipt_ref,result:resultFor(receipt)}:null;
 };
 const pilot=createCopMcpTasksPilot({store:taskStore,toolName:TOOL,submissionNamespace:NAMESPACE,primaryStoreId,ownerInstanceRef,
  prepareCreation:async context=>{
   const a=await admitted(context);if(!a)return {admitted:false};
   return {admitted:true,submission_key:a.candidate.request.request_id,assignment:a.assignment,
     access_context:{schema:NAMESPACE,request_hash:a.candidate.request_hash,source_ref:a.source_ref}};
  },
  verifyClaimedResult:verify,allowSourceBoundStage:sourceBoundStage,
  handler:async(args,{taskId,auth})=>{
   const created=taskStore.listTopic(packetTopicForMcpTask(taskId)).find(e=>e.payload?.phase==='created')?.payload;
   if(!created||!pilot.auditPacket(taskId).ok)throw Error('john_browser_task_unverified');
   // Recover an already committed receipt BEFORE considering another act.
   const prior=verify({created,auth});if(prior)return prior.result;
   const a=await admitted({args,auth});
   if(!a||created.access_context?.source_ref!==a.source_ref||created.access_context?.request_hash!==a.candidate.request_hash)
    return {type:'cop.task.reconciliation/v1'};
   // The existing canonical executor rechecks signed scope and reserves
   // before any action. Transport is not part of this execution lifetime.
   try{await execute({request:a.candidate.request,auth});}catch{/* inspect source, not a transport exception */}
   const done=verify({created,auth});return done?.result||{type:'cop.task.reconciliation/v1'};
  },
 });
 const bridge=createCopMcpTasksScheduledPilot({pilot,store:taskStore,
  authorizationForTask:id=>owns(id)?authorizationForTask(id):null,
  listTaskIds:()=>listTaskIds().filter(owns)});
 const adapter={...bridge.adapter,
  async shouldCreate({name,args,auth}){return name===TOOL&&caller(auth)&&!!candidate(args);},
  async create(context){if(!await adapter.shouldCreate(context))throw Error('john_browser_task_scope_required');return bridge.adapter.create(context);},
  async get(context){assertOwned(context.taskId);return bridge.adapter.get(context);},
  async update(context){assertOwned(context.taskId);return bridge.adapter.update(context);},
  async cancel(context){assertOwned(context.taskId);return bridge.adapter.cancel(context);},
 };
 // Called after existing scheduler recovery marks interrupted claims. This
 // is a host read/reconciliation step, not a second invocation or timer.
 async function reconcile(taskId,auth){assertOwned(taskId);return pilot.reconcileClaimedResult(taskId,auth);}
 function taskIdFor({request,auth}){if(!caller(auth)||!candidate({request}))throw Error('john_browser_task_scope_required');return stableMcpWorkTaskId('jhn:'+auth.actor,NAMESPACE,request.request_id);}
 return {pilot,adapter,bridge,reconcile,taskIdFor};
}
