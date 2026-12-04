import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createMcpCore} from "./cogentia-mcp-core.js";
import {createMultiMcpServiceRuntime} from "./multimcp-service-runtime.mjs";
import {resolveCallerAuth} from "./cogentia-mcp-auth.js";

import {createSqliteCopEventStore} from "../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js";
import {issueVerifiedJohnRoot} from "./john-root-issuance.js";
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,
  proposalHash,publicKeyFingerprint} from "./john-root-mandate.js";
import {prepareAssignedChatgptCpsContinuation} from "./chatgpt-cps-assignment.js";
import {createEventSourcedExecutionBudgetLedger} from "../../../inseme/packages/cop-core/src/execution-budget.js";
import {assignedCpsReference,createCanonicalChatgptCpsReturnVerifier} from "./multimcp-cps-return.js";

const REF="mandate:jhn:john-root";
function signedCpsStore(path=":memory:"){
  const s=createSqliteCopEventStore(path);
  const kp=generateKeyPairSync("ed25519");
  const pem=kp.publicKey.export({type:"spki",format:"pem"});
  const proposal={kind:ROOT_MANDATE_KIND,mandate_id:REF,version:"v1",
    principal_ref:"principal:jhn",logical_agent_ref:"agent:jhn",
    valid_from:"2026-01-01T00:00:00Z",valid_until:"2027-01-01T00:00:00Z",
    scope:{allowed_actions:["browser.chatgpt.turn"],
      forbidden_actions:[...RESERVED_ACTIONS],
      chatgpt_turn_policy:{origin:"https://chatgpt.com",
        browser_instance_id:"fracta2-hosted",
        max_consecutive_turns:8,require_cop_result_receipt:true}},
    max_delegation_depth:1,budget_limits:{max_steps:40}};
  const approval={kind:"cogentia.principal-signature/v1",
    principal_ref:"principal:jhn",payload_hash:proposalHash(proposal),
    key_fingerprint:publicKeyFingerprint(pem),
    signature_base64:sign(null,canonicalProposalBytes(proposal),kp.privateKey)
      .toString("base64")};
  const issued=issueVerifiedJohnRoot({store:s,proposal,approval,
    trustedPublicKeyPem:pem,now:new Date("2026-11-15T12:00:00Z")});
  assert.equal(issued.ok,true);
  return s;
}
test("CPS verifier accepts only an assigned, accepted, budget-settled return (synthetic receipts)",async()=>{
  const s=signedCpsStore();
  try{
    const packetRef="pkt-mcp-12345678-1234-1234-1234-123456789abc";
    const pending={capability:"chatgpt.delegate",
      slot_ordinal:1,
      input:{prompt:"Produce a source-grounded answer"},
      policy:{level:"P3",effect:"private_data_access"}};
    const suspension={type:"alan.suspension",
      pending_call:{capability:"chatgpt.delegate",
        slot_ordinal:1,input:{...pending.input}}};
    const {task_ref,continuation_id}=assignedCpsReference({packetRef,pending});
    const verifier=createCanonicalChatgptCpsReturnVerifier({cpsStore:s});
    const candidate={continuation_id,answer:"FORGED CLIENT ANSWER"};
    assert.equal((await verifier({packetRef,pending,suspension,candidate})).verified,false);
    const declared=await prepareAssignedChatgptCpsContinuation({
      store:s,task_ref,question:pending.input.prompt,
    });
    assert.equal(declared.ok,true,JSON.stringify(declared));
    assert.equal(declared.continuation_id,continuation_id);
    assert.equal((await verifier({packetRef,pending,suspension,candidate})).verified,false);
    const c=s.listTopic("continuation:"+continuation_id).find(e=>
      e.payload?.profile==="cop/continuation").payload.continuation;
    function append(phase,profile,extra={},key=phase){
      const r=s.append({
        topic_id:"continuation:"+continuation_id,
        event_type:"cop.event/v1",
        actor_id:"cop:synthetic-test",subject_ref:"continuation:"+continuation_id,
        visibility:"restricted",epistemic_status:"observed",
        idempotency_key:"fixture:"+continuation_id+":"+key,
        payload:{profile,phase,continuation_id,...extra},
      });
      assert.equal(r.ok,true,JSON.stringify(r));
      return r.event;
    }
    const click=s.append({
      topic_id:"continuation:"+continuation_id,
      event_type:"cop.event/v1",
      actor_id:"cop:synthetic-test",subject_ref:"continuation:"+continuation_id,
      visibility:"restricted",epistemic_status:"observed",
      idempotency_key:"chatgpt-browser:"+continuation_id+":first-dispatch-receipt",
      payload:{profile:"cop.continuation-browser-dispatch/v1",
        phase:"ui_click_dispatched_not_model_result",continuation_id},
    });
    assert.equal(click.ok,true);
    const validity={observation_key:"fixture-observation-1",
      correlation_valid:true,schema_valid:true};
    append("accepted","cop.continuation-result/v1",validity);
    const returned=append("returned","cop.continuation-result/v1",{
      ...validity,
      candidate_result:{status:"answered",result:{
        answer:"Verified source answer",packet_status:"completed",
      }},
    });
    assert.equal((await verifier({packetRef,pending,suspension,candidate})).verified,false);
    append("handler_completed","cop.continuation-dispatch/v1");
    append("pending_scheduler_review","cop.continuation-scheduler-wake/v1",
      {returned_receipt_ref:returned.idempotency_key});
    assert.equal((await verifier({packetRef,pending,suspension,candidate})).verified,false);
    const ledger=createEventSourcedExecutionBudgetLedger({
      store:s,budget_id:"budget:"+REF,require_authority_grant:true});
    const settle=ledger.settle({
      reservation_id:c.budget_reservation_id,
      expected_version:ledger.snapshot().version,
      idempotency_key:"fixture-settlement:"+continuation_id,
      usage:{max_steps:1},
    });
    assert.equal(settle.ok,true,JSON.stringify(settle));
    const verified=await verifier({packetRef,pending,suspension,candidate});
    assert.equal(verified.verified,true,JSON.stringify(verified));
    assert.equal(verified.receipt_ref,returned.idempotency_key);
    assert.equal(verified.value.value.answer,"Verified source answer");
    assert.equal(verified.value.value.packet_status,"completed");
    const altered=await verifier({packetRef,pending:{
      ...pending,input:{prompt:"Different effect"},
    },suspension,candidate});
    assert.equal(altered.verified,false);
    assert.equal(s.auditCommitments().ok,true);
  }finally{s.close()}
});


for(const mode of ['callback','restart-before-return','lost-callback-startup','lost-callback-pull','lost-schedule-pull'])test(mode==='callback'?"two independent COP localities: MCP Alan suspension -> signed CPS assignment -> verified return -> resumed Task":"Alan Inox CPS recovery: "+mode,async()=>{
  const withInox=mode!=='callback';
  const root=mkdtempSync(join(tmpdir(),"multimcp-cross-locality-"));
  const taskPath=join(root,"task.sqlite");
  const cpsPath=join(root,"cps.sqlite");
  createSqliteCopEventStore(taskPath).close();
  let cps=signedCpsStore(cpsPath);
  let live,core;
  const token="test-only-cross-locality-token";
  const env={
    COGENTIA_MCP_VIEW:"public",
    COGENTIA_MCP_MULTIMCP_ENABLED:"1",
    ...(mode==="lost-callback-startup"?{COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED:"1"}:{}),
    COGENTIA_MCP_TASKS_COP_DATABASE:taskPath,
    COGENTIA_MCP_LOCAL_INSTANCE_REF:"instance:program-locality",
    COGENTIA_MCP_LOCAL_STORE_ID:"sqlite:program-locality",
    COGENTIA_MCP_JHN_MUTATE:"1",COGENTIA_MCP_JHN_TOKEN:token,
  };
  const meta={
    "io.modelcontextprotocol/protocolVersion":"2026-07-28",
    "io.modelcontextprotocol/clientCapabilities":{
      extensions:{"io.modelcontextprotocol/tasks":{}}},
    "cogentia.actor":"agent:jhn",
    "cogentia.principal_ref":"principal:jhn",
    "cogentia.jhn_token":token,
  };
  const auth=resolveCallerAuth(env,{meta,view:"public"});
  const request=(method,params={})=>({
    jsonrpc:"2.0",id:1,method,params:{...params,_meta:meta},
  });
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function until(fn){
    for(let i=0;i<90;i++){const x=await fn();if(x)return x;await wait(20)}
    throw Error("cross_locality_task_not_reached");
  }
  const delegate={
    async handleJsonRpc(req){
      if(req.method==="tools/list")return {result:{tools:[{
        name:"delegate",inputSchema:{type:"object"},
        annotations:{readOnlyHint:false},
      }]}};
      throw Error("browser_was_not_authorized_by_this_test");
    },
  };
  // Test-only pure provider: no real AI, no new production route or grant.
  let starts=0,resumes=0,providerCalls=0,inox=null;
  if(withInox){
    const {spawnSync}=await import('node:child_process');
    const {fileURLToPath}=await import('node:url');
    const {ContinuationVM,freezeContinuation}=await import('../../../Inox/experiments/javascript-inox/graph-continuation.js');
    const {composeGraph,planGraph,putArtifact}=await import('../../../Inox/experiments/javascript-inox/graph-cache.js');
    const vm=new ContinuationVM({maxSteps:100});
    vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));
    assert.equal(vm.run(1),'paused');const {artifacts:initialCode,...initialSnapshot}=freezeContinuation(vm);
    const worker=fileURLToPath(new URL('../../../Inox/experiments/javascript-inox/graph-handler-worker.mjs',import.meta.url));
    const compute=request=>{
      const child=spawnSync(process.execPath,[worker],{input:JSON.stringify({request,policy:{maxSteps:100,maxSlice:100}}),encoding:'utf8',timeout:5000});
      assert.ifError(child.error);assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout);
    };
    inox={async handleJsonRpc(req){
      if(req.method==='tools/list')return {result:{tools:['start','resume'].map(name=>({name,inputSchema:{type:'object'},annotations:{readOnlyHint:true}}))}};
      assert.equal(req.method,'tools/call');providerCalls++;
      if(req.params.name==='start'){
        starts++;const value=compute({snapshot:initialSnapshot,artifacts:[...initialCode]});assert.equal(value.status,'waiting');
        return {result:{structuredContent:{graph:value,code:[...initialCode]}}};
      }
      assert.equal(req.params.name,'resume');resumes++;
      const {previous,answer}=req.params.arguments;
      assert.match(answer,/^(?:0|[1-9][0-9]{0,2})$/);const first=previous.graph,cache=new Map(previous.code);
      for(const [d,b] of first.artifacts)putArtifact(cache,d,b);
      const needed=planGraph(first.output.manifest,first.output.digest,new Map());
      const value=compute({snapshot:first.output,artifacts:needed.map(d=>[d,cache.get(d)]),event:{id:first.wait.id,inputDigest:first.output.stateDigest,failed:false,kind:'literal',value:Number(answer)}});
      assert.equal(value.status,'complete');for(const [d,b] of value.artifacts)putArtifact(cache,d,b);
      return {result:{structuredContent:{result:composeGraph(value.output.manifest,value.output.digest,cache).roots[0].value}}};
    }};
  }
  const code=[
    "alan 0.2","use std.mcp",
    ...(withInox?[
      "extern inox.start","  kind tool","  effect read_only","  data public","  policy P1","  input { }","  output { value: any }","end",
      "extern inox.resume","  kind tool","  effect read_only","  data public","  policy P1","  input { previous: any, answer: string }","  output { value: any }","end",
    ]:[]),
    "extern chatgpt.delegate",
    "  kind tool","  effect private_data_access","  data private",
    "  policy P3","  input { prompt: string }",
    "  output { value: any }","end",
    "fn main",
    ...(withInox?["  before = mcp inox.start"]:[]),
    '  step = mcp chatgpt.delegate prompt="Compute a bounded answer"',
    ...(withInox?["  after = mcp inox.resume previous=$before.value answer=$step.value.answer","  return answer=$step.value result=$after.value.result"]:["  return answer=$step.value"]),
    "end",
  ].join("\n");
  function appendReceipt(phase,profile,id,extra={},suffix=phase){
    const a=cps.append({
      topic_id:"continuation:"+id,event_type:"cop.event/v1",
      actor_id:"cop:synthetic-delivery",subject_ref:"continuation:"+id,
      visibility:"restricted",epistemic_status:"observed",
      idempotency_key:"fixture:"+id+":"+suffix,
      payload:{profile,phase,continuation_id:id,...extra},
    });
    assert.equal(a.ok,true,JSON.stringify(a));
    return a.event;
  }
  try{
    async function open(){
      live=createMultiMcpServiceRuntime(env,{
        coreAccessor:()=>core,
        additionalProviders:{chatgpt:delegate,...(withInox?{inox}:{})},
        cpsStore:cps,
      });
      core=createMcpCore(env,live.extras);return live.start();
    }
    await open();
    const created=await core.handleJsonRpc(request("tools/call",{
      name:"multimcp_program_execute",arguments:{
        language:"alan",code,maxCalls:withInox?3:1,
      },
    }));
    assert.equal(created.result?.resultType,"task",JSON.stringify(created).slice(0,400));
    const taskId=created.result.taskId;
    const pending=await until(async()=>{
      const x=await live.pendingCps({taskId,auth});
      return x||null;
    });
    assert.equal(pending.question,"Compute a bounded answer");
    if(withInox){
      assert.equal(starts,1);assert.equal(resumes,0);assert.equal(providerCalls,1);
      live.close();cps.close();cps=createSqliteCopEventStore(cpsPath);await open();
      assert.deepEqual(await live.pendingCps({taskId,auth}),pending);assert.equal(starts,1);
    }

    const preparation=await prepareAssignedChatgptCpsContinuation({
      store:cps,task_ref:pending.task_ref,question:pending.question,
    });
    assert.equal(preparation.ok,true,JSON.stringify(preparation));
    assert.equal(preparation.continuation_id,pending.continuation_id);
    const incomplete=await live.reconcileAcceptedCpsReturns({max_tasks:1,max_resumes:1});
    assert.equal(incomplete.not_ready,1);assert.equal(incomplete.accepted,0);assert.equal(incomplete.scheduled,0);

    await assert.rejects(live.acceptCanonicalCpsReturn({
      taskId,auth,continuation_id:pending.continuation_id,
    }),/verified_cps_result_required/);
    // No real browser dispatch is performed in this fixture. Only the CPS
    // acceptance receipts are synthesized in the separate source locality.
    const id=pending.continuation_id;
    const click=cps.append({
      topic_id:"continuation:"+id,event_type:"cop.event/v1",
      actor_id:"cop:synthetic-delivery",subject_ref:"continuation:"+id,
      visibility:"restricted",epistemic_status:"observed",
      idempotency_key:"chatgpt-browser:"+id+":first-dispatch-receipt",
      payload:{profile:"cop.continuation-browser-dispatch/v1",
        phase:"ui_click_dispatched_not_model_result",continuation_id:id},
    });
    assert.equal(click.ok,true);
    const validity={observation_key:"fixture-observation-2",
      correlation_valid:true,schema_valid:true};
    appendReceipt("accepted","cop.continuation-result/v1",id,validity);
    const returned=appendReceipt("returned","cop.continuation-result/v1",id,{
      ...validity,
      candidate_result:{status:"answered",result:{
        answer:withInox?"42":"Answer from synthetic accepted CPS turn",
        packet_status:"completed",
      }},
    });
    appendReceipt("handler_completed","cop.continuation-dispatch/v1",id);
    appendReceipt("pending_scheduler_review",
      "cop.continuation-scheduler-wake/v1",id,{
        returned_receipt_ref:returned.idempotency_key,
      });
    const unsettled=await live.reconcileAcceptedCpsReturns({max_tasks:1,max_resumes:1});
    assert.equal(unsettled.not_ready,1);assert.equal(unsettled.accepted,0);assert.equal(unsettled.scheduled,0);
    const c=cps.listTopic("continuation:"+id).find(e=>
      e.payload?.profile==="cop/continuation").payload.continuation;
    const ledger=createEventSourcedExecutionBudgetLedger({
      store:cps,budget_id:"budget:"+REF,require_authority_grant:true,
    });
    const settled=ledger.settle({
      reservation_id:c.budget_reservation_id,
      expected_version:ledger.snapshot().version,
      idempotency_key:"fixture-settlement:"+id,
      usage:{max_steps:1},
    });
    assert.equal(settled.ok,true);
    if(mode==='lost-callback-startup'){
      live.close();cps.close();cps=createSqliteCopEventStore(cpsPath);
      const recovered=await open();assert.equal(recovered.cps_recovery.accepted,1);assert.equal(recovered.cps_recovery.scheduled,1);
    }else if(mode==='lost-callback-pull'||mode==='lost-schedule-pull'){
      if(mode==='lost-callback-pull'){
        live.close();const recovered=await open();assert.equal(recovered.cps_recovery,undefined);
        assert.deepEqual(await live.pendingCps({taskId,auth}),pending);
      }

      if(mode==='lost-schedule-pull'){
        // Simulate the durable input commit, followed by loss of the
        // in-process scheduling signal. No alternate worker is started.
        const {createCopMcpTasksPilot}=await import('./mcp-tasks-cop-pilot.mjs');
        const taskStore=createSqliteCopEventStore(taskPath);
        try{
          const pilot=createCopMcpTasksPilot({store:taskStore,toolName:'multimcp_program_execute',
            ownerInstanceRef:'instance:program-locality',primaryStoreId:'sqlite:program-locality',
            handler:async()=>{throw Error('fixture_no_dispatch');},
            verifyExternalResult:createCanonicalChatgptCpsReturnVerifier({cpsStore:cps})});
          const input=await pilot.acceptVerifiedExternalResult(taskId,auth,{continuation_id:id});assert(input.ok&&!input.duplicate);
        }finally{taskStore.close();}
      }
      const recovered=await live.reconcileAcceptedCpsReturns({max_tasks:1,max_resumes:1});
      assert.equal(recovered.ok,true,JSON.stringify(recovered));assert.equal(recovered.scanned,1);
      assert.equal(recovered.accepted,mode==='lost-callback-pull'?1:0);assert.equal(recovered.scheduled,1);
    }else{
    const accepted=await live.acceptAssignedCpsReturn({
      assignment_ref:pending.task_ref,continuation_id:id,
    });
    assert.equal(accepted.status,"resume_scheduled");
    }
    const finished=await until(async()=>{
      const x=await core.handleJsonRpc(request("tasks/get",{taskId}));
      return x.result?.status==="completed"?x:null;
    });
    assert.equal(finished.result.result.structuredContent.value.answer.answer,
      withInox?"42":"Answer from synthetic accepted CPS turn");
    if(withInox){
      assert.equal(finished.result.result.structuredContent.value.result,52);
      assert.equal(finished.result.result.structuredContent.calls,3);
      assert.equal(starts,1);assert.equal(resumes,1);assert.equal(providerCalls,2);
      await live.acceptAssignedCpsReturn({assignment_ref:pending.task_ref,continuation_id:id});
      assert.equal(providerCalls,2);
      assert.equal(createEventSourcedExecutionBudgetLedger({store:cps,budget_id:"budget:"+REF,require_authority_grant:true}).snapshot().settled.max_steps,1);
    }
    const idle=await live.reconcileAcceptedCpsReturns({max_tasks:1,max_resumes:1});
    assert.equal(idle.scheduled,0);assert.equal(idle.accepted,0);assert.equal(idle.needs_reconciliation,0);
    assert.equal(await live.pendingCps({taskId,auth}),null);
    assert.equal(cps.auditCommitments().ok,true);
    const taskStore=createSqliteCopEventStore(taskPath);
    assert.equal(taskStore.auditCommitments().ok,true);
    taskStore.close();
  }finally{live?.close();cps.close();rmSync(root,{recursive:true,force:true})}
});
