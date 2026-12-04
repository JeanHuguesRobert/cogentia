/**
 * Opt-in MultiMCP composition for the existing Cogentia HTTP MCP process.
 * A pre-existing local COP journal is the only authority for Task history.
 * Disabled path does not access Inseme or create any database.
 */
import {existsSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createSqliteCopEventStore} from "../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js";
import {
  resolveCallerAuth,isResolvedCallerAuth,ACTOR_META_KEY,PRINCIPAL_META_KEY,MANDATE_META_KEY,
} from "./cogentia-mcp-auth.js";
import {createMultiMcpProgramRuntime} from "./multimcp-program.mjs";
import {createMultiMcpCopBridge} from "./multimcp-cop-bridge.mjs";
import {createMultiMcpMcpSurface} from "./multimcp-mcp-surface.mjs";
import {packetTopicForMcpTask,mcpTaskIdFromPacketTopic,
  packetRefForMcpTask} from "./mcp-tasks-cop-pilot.mjs";
import {assignedCpsReference,createCanonicalChatgptCpsReturnVerifier}
  from "./multimcp-cps-return.js";

import {STANDING_TRANSPORT_LABEL} from "./john-standing-mission-authority.js";
import {createMultiMcpCommissionedDispatch} from "./multimcp-commissioned-dispatch.mjs";

function verifiedJhn(auth) {
  return isResolvedCallerAuth(auth) && auth.auth==="jhn" &&
    auth.allowMutate===true && auth.reason==="jhn_attested" &&
    auth.principal_ref==="principal:jhn" && typeof auth.actor==="string";
}

export function createMultiMcpServiceRuntime(env=process.env,{
  coreAccessor,additionalProviders={},cpsStore=null,commissionedWork=null,inoxProvider=null,
}={}) {
  if (String(env.COGENTIA_MCP_MULTIMCP_ENABLED||"")!=="1")
    return {enabled:false,extras:{},async start(){},close(){}};
  if (typeof coreAccessor!=="function")
    throw new Error("multimcp_host_core_required");
  const filename=String(env.COGENTIA_MCP_TASKS_COP_DATABASE||"").trim();
  const ownerInstanceRef=String(env.COGENTIA_MCP_LOCAL_INSTANCE_REF||"").trim();
  const primaryStoreId=String(env.COGENTIA_MCP_LOCAL_STORE_ID||"").trim();
  if (!filename||!existsSync(filename))
    throw new Error("multimcp_existing_local_cop_store_required");
  if (!/^instance:[a-zA-Z0-9][a-zA-Z0-9:._-]{1,127}$/.test(ownerInstanceRef) ||
    !/^sqlite:[a-zA-Z0-9:._-]+$/.test(primaryStoreId))
    throw new Error("multimcp_explicit_local_placement_required");
  if (String(env.COGENTIA_MCP_JHN_MUTATE||"")!=="1"||
    !String(env.COGENTIA_MCP_JHN_TOKEN||"").trim())
    throw new Error("multimcp_existing_jhn_attestation_required");
  const reader=new DatabaseSync(filename,{readOnly:true});
  try {
    for (const [table,columns] of Object.entries({
      cop_events:["topic","event_id","seq","envelope"],
      cop_topic_commitments:["topic","seq","head"],
    })) {
      const actual=new Set(reader.prepare("PRAGMA table_info("+table+")")
        .all().map(x=>x.name));
      if (!columns.every(c=>actual.has(c)))
        throw new Error("multimcp_local_committed_cop_schema_required");
    }
  } finally {reader.close();}

  function taskIds() {
    const db=new DatabaseSync(filename,{readOnly:true});
    try {
      return db.prepare("SELECT DISTINCT topic FROM cop_events "+
        "WHERE topic LIKE 'packet:pkt-mcp-%' ORDER BY topic")
        .all().map(x=>mcpTaskIdFromPacketTopic(x.topic));
    } finally {db.close();}
  }

  const store=createSqliteCopEventStore(filename);
  try {
    const coreProvider={
      async handleJsonRpc(message) {
        const core=coreAccessor();
        if (!core) throw new Error("multimcp_host_core_unavailable");
        const response=await core.handleJsonRpc(message);
        if (message.method==="tools/list"&&response?.result?.tools)
          return {...response,result:{...response.result,
            tools:[...response.result.tools.filter(x=>!x.name.startsWith("multimcp_")),
              ...(commissionedWork&&!response.result.tools.some(x=>x.name==="cogentia_host_process_run")
                ?core.allTools.filter(x=>x.name==="cogentia_host_process_run"):[])]}};
        return response;
      },
    };
    // Built-in, bounded supplier descriptors, only on the configured host.
    // Tests and alternative host compositions can still inject providers.
    const builtIn={};let prepareInoxAct=null;
    if(env.COGENTIA_MULTIMCP_INOX_ENABLED==="1"&&commissionedWork){
      const inox=inoxProvider;
      if(!inox)throw Error("multimcp_inox_provider_required");
      builtIn.inox=inox.createInoxProgramProvider();prepareInoxAct=inox.prepareInoxProgramAct;
    }
    if(env.COGENTIA_MULTIMCP_CPS_DELEGATE_ENABLED==="1"&&cpsStore)
      builtIn.chatgpt={async handleJsonRpc(req){
        if(req.method!=="tools/list")throw Error("judgment_requires_existing_cps_assignment");
        return {result:{tools:[{name:"delegate",description:"Suspend Alan for separately admitted and assigned CPS Judgment; never submits directly.",inputSchema:{type:"object",additionalProperties:false,required:["prompt"],properties:{prompt:{type:"string",minLength:1,maxLength:4500}}},annotations:{readOnlyHint:false,openWorldHint:false}}]}};
      }};
    const providers={cogentia:coreProvider,...builtIn,...additionalProviders};
    const governedDispatch=commissionedWork?createMultiMcpCommissionedDispatch({
      dispatcher:commissionedWork,prepareInoxAct:additionalProviders.inox?null:prepareInoxAct,
      resolveWork:context=>{
        if(!verifiedJhn(context?.auth)||!/^pkt-mcp-[0-9a-f-]{36}$/.test(context.work_ref||""))return null;
        const topic=packetTopicForMcpTask(context.taskId);
        if(store.auditTopicCommitment(topic)?.ok!==true)return null;
        const created=store.listTopic(topic).find(e=>e.payload?.phase==="created")?.payload;
        if(created?.toolName!=="multimcp_program_execute"||created.owner!=="jhn:"+context.auth.actor||
           created.args?.work_ref!==context.work_ref)return null;
        const shape=commissionedWork.programSurface(context.work_ref);
        if(!shape)return null;
        return {packet_ref:context.work_ref,program_ref:context.taskId,auth:context.auth,...shape};
      },
      invoke:(act,ctx,claim,auth)=>{
        if(!claim?.verify(claim.binding))throw Error("commissioned_claim_unverified");
        return coreAccessor().invokeCommissionedHost(act,ctx,auth);
      },
    }):undefined;
    const runtime=createMultiMcpProgramRuntime({
      governedDispatch,
      providers,
      authorizeCall:async({context,tool})=>
        verifiedJhn(context?.auth)&&tool?.name!==undefined,
    });
    const surface=createMultiMcpMcpSurface({runtime});
    async function authorizationForTask(taskId) {
      const created=store.listTopic(packetTopicForMcpTask(taskId))
        .find(e=>e.payload?.phase==="created"&&
          e.payload?.toolName==="multimcp_program_execute");
      const owner=created?.payload?.owner;
      if (typeof owner!=="string"||!owner.startsWith("jhn:"))return null;
      const actor=owner.slice(4);
      const auth=resolveCallerAuth(env,{view:"public",
        headers:{"x-cogentia-jhn-token":env.COGENTIA_MCP_JHN_TOKEN},
        meta:{[ACTOR_META_KEY]:actor,[PRINCIPAL_META_KEY]:"principal:jhn",
          ...(created.payload.args?.work_ref?{[MANDATE_META_KEY]:STANDING_TRANSPORT_LABEL}:{})},
      });
      return verifiedJhn(auth)&&auth.actor===actor?auth:null;
    }
    const verifyCpsReturn=cpsStore?createCanonicalChatgptCpsReturnVerifier({cpsStore}):null;
    const bridge=createMultiMcpCopBridge({
      runtime,store,primaryStoreId,ownerInstanceRef,
      authorizationForTask,listTaskIds:taskIds,
      // The canonical CPS source can be in another locality. Its reader is
      // supplied by the host; never copy it into a second central ledger.
      verifyExternalResult:verifyCpsReturn,
    });
    // Preserve the authority boundary for Task creation even if used from
    // another host composition; the Core also checks this exact identity.
    const adapter={
      ...bridge.adapter,
      async shouldCreate(context) {
        return verifiedJhn(context.auth)&&
          bridge.adapter.shouldCreate(context);
      },
      async create(context) {
        if (!verifiedJhn(context.auth))
          throw new Error("multimcp_attested_caller_required");
        if(context.args?.work_ref&&(context.auth.mandate_ref!==STANDING_TRANSPORT_LABEL||
          !commissionedWork?.programSurface(context.args.work_ref)))
          throw new Error("multimcp_commissioned_work_binding_required");
        return bridge.adapter.create(context);
      },
    };
    let closed=false,started=false;
    // Source-local projection for the existing signed CPS assignment API.
    // This does not dispatch a browser turn or create a new continuation.
    async function pendingCps({taskId,auth}={}) {
      const task=await bridge.adapter.get({taskId,auth});
      if(task.status!=="input_required")
        return null;
      const events=store.listTopic(packetTopicForMcpTask(taskId));
      const open=events.findLast(x=>x.payload?.phase==="input_required");
      const pending=open?.payload?.pending;
      if(open?.payload?.verified_external_result_required!==true ||
        pending?.capability!=="chatgpt.delegate" ||
        typeof pending.input?.prompt!=="string" ||
        !pending.input.prompt.trim())
        return null;
      const ref=assignedCpsReference({
        packetRef:packetRefForMcpTask(taskId),pending,
      });
      return {...ref,question:pending.input.prompt,
        task_id:taskId,source_event_ref:open.idempotency_key};
    }
    async function acceptCanonicalCpsReturn({taskId,auth,continuation_id}={}) {
      const receipt=await acceptCanonicalCpsInput({taskId,auth,continuation_id});
      if(receipt.ok)await bridge.schedule(taskId,auth);
      return receipt;
    }
    async function acceptCanonicalCpsInput({taskId,auth,continuation_id}) {
      if(!cpsStore)throw new Error("canonical_cps_source_not_connected");
      const expected=await pendingCps({taskId,auth});
      if(!expected||expected.continuation_id!==continuation_id)
        throw new Error("cps_task_correlation_mismatch");
      return bridge.pilot.acceptVerifiedExternalResult(taskId,auth,{continuation_id});
    }
    async function acceptAssignedCpsReturn({
      assignment_ref,continuation_id,
    }={}) {
      if(!cpsStore)return {status:"not_connected"};
      const match=/^packet:pkt-mcp-([0-9a-f-]{36}):slot:([0-9]+)$/
        .exec(assignment_ref||"");
      if(!match)return {status:"not_applicable"};
      const taskId="task:"+match[1];
      const auth=await authorizationForTask(taskId);
      if(!auth)return {status:"not_authorized"};
      try {
        const receipt=await acceptCanonicalCpsReturn({
          taskId,auth,continuation_id,
        });
        return {status:receipt.duplicate
          ? "already_resumed" : receipt.ok?"resume_scheduled":"not_confirmed"};
      }catch{return {status:"needs_reconciliation"}}
    }
    // Host-owned recovery seam. The source journal, not a notification,
    // supplies the answer. No new assignment, provider call or polling timer.
    let recoveryCursor="",recovering=false;
    function recoveryPage(limit){
      const reader=new DatabaseSync(filename,{readOnly:true});
      try{return reader.prepare("SELECT DISTINCT topic FROM cop_events "+
        "WHERE topic LIKE 'packet:pkt-mcp-%' AND topic > ? ORDER BY topic LIMIT ?")
        .all(recoveryCursor,limit).map(x=>x.topic);}
      finally{reader.close();}
    }
    async function reconcileAcceptedCpsReturns({max_tasks=100,max_resumes=3}={}){
      if(!Number.isSafeInteger(max_tasks)||max_tasks<1||max_tasks>100||
         !Number.isSafeInteger(max_resumes)||max_resumes<1||max_resumes>20)
        throw Error("invalid_multimcp_cps_recovery_limits");
      if(!verifyCpsReturn)return {ok:true,status:"not_connected",scanned:0,scheduled:0};
      if(closed||!started)throw Error("multimcp_runtime_not_started");
      if(recovering)return {ok:true,status:"busy",scanned:0,scheduled:0};
      recovering=true;
      const result={ok:true,status:"observed",scanned:0,scheduled:0,accepted:0,resume_attempts:0,not_ready:0,needs_reconciliation:0};
      try{
        let page=recoveryPage(max_tasks);
        if(!page.length&&recoveryCursor){recoveryCursor="";page=recoveryPage(max_tasks);}
        for(const topic of page){
          if(result.resume_attempts>=max_resumes)break;
          recoveryCursor=topic;result.scanned++;
          try{
            const taskId=mcpTaskIdFromPacketTopic(topic);
            if(!taskId)continue;
            const rows=store.listTopic(topic);
            const created=rows.find(e=>e.payload?.profile==="cogentia.mcp-tasks-cop-pilot/v1"&&e.payload.phase==="created");
            if(created?.payload?.toolName!=="multimcp_program_execute")continue;
            if(rows.some(e=>["completed","failed","cancelled","cancel_requested"].includes(e.payload?.phase)))continue;
            const open=rows.findLast(e=>e.payload?.phase==="input_required");
            const pending=open?.payload?.pending;
            if(open?.payload?.verified_external_result_required!==true||pending?.capability!=="chatgpt.delegate")continue;
            if(!bridge.pilot.auditPacket(taskId).ok)throw Error("multimcp_local_packet_audit_failed");
            const auth=await authorizationForTask(taskId);
            if(!auth)throw Error("multimcp_cps_recovery_not_authorized");
            const answer=rows.find(e=>e.payload?.phase==="input_received"&&e.payload.suspension_event_ref===open.event_id);
            if(answer){
              // A committed delivery may have lost its scheduler notification.
              // Never replay a claimed stage; existing schedule() fences it.
              if(answer.payload.verified_external_result!==true||!answer.payload.external_receipt_ref)throw Error("multimcp_cps_input_unverified");
              if(rows.some(e=>e.payload?.phase==="claimed"&&e.payload.resume_from_event===answer.event_id))continue;
              result.resume_attempts++;
              const scheduled=await bridge.schedule(taskId,auth);
              if(scheduled.scheduled)result.scheduled++;
              continue;
            }
            const ref=assignedCpsReference({packetRef:packetRefForMcpTask(taskId),pending});
            if(!cpsStore.listTopic("continuation:"+ref.continuation_id).length){result.not_ready++;continue;}
            const proof=await verifyCpsReturn({packetRef:packetRefForMcpTask(taskId),pending,
              suspension:open.payload.checkpoint,candidate:{continuation_id:ref.continuation_id}});
            if(!proof.verified){
              if(["assigned_cps_declaration_missing","accepted_cps_return_missing","cps_budget_settlement_missing"].includes(proof.reason))result.not_ready++;
              else result.needs_reconciliation++;
              continue;
            }
            // Reverify via the ordinary acceptance path; no authority or
            // result supplied by this discovery loop is treated as proof.
            result.resume_attempts++;
            const receipt=await acceptCanonicalCpsInput({taskId,auth,continuation_id:ref.continuation_id});
            if(receipt.ok&&!receipt.duplicate)result.accepted++;
            const scheduled=await bridge.schedule(taskId,auth);
            if(scheduled.scheduled)result.scheduled++;
          }catch{result.needs_reconciliation++;}
        }
        if(result.needs_reconciliation){result.ok=false;result.status="needs_reconciliation";}
        return result;
      }finally{recovering=false;}
    }
    return {
      enabled:true,extras:{

        mcpProgramSurface:surface,
        mcpTasksAdapter:adapter,
      },
      pendingCps,acceptCanonicalCpsReturn,acceptAssignedCpsReturn,reconcileAcceptedCpsReturns,
      async start() {
        if (closed)throw new Error("multimcp_runtime_closed");
        if (started)return;
        for (const taskId of taskIds()) {
          const events=store.listTopic(packetTopicForMcpTask(taskId));
          if (events.some(e=>e.payload?.phase==="created"&&
            e.payload?.toolName==="multimcp_program_execute")&&
            !bridge.pilot.auditPacket(taskId).ok)
            throw new Error("multimcp_local_packet_audit_failed");
        }
        bridge.start();
        started=true;
        try{const recovered=await bridge.recover();
          return verifyCpsReturn&&env.COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED==="1"
            ?{...recovered,cps_recovery:await reconcileAcceptedCpsReturns()}:recovered;}
        catch(error){bridge.stop();started=false;throw error;}
      },
      close() {
        if (closed)return;
        bridge.stop();store.close();closed=true;
      },
    };
  }catch(error){store.close();throw error;}
}
