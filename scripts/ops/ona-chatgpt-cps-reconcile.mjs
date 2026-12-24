#!/usr/bin/env node
/**
 * Opt-in, NO BROWSER EFFECT, existing Operium Node Agent script-job adapter.
 * Replays committed result wakes after MCP host crash, not ChatGPT outputs.
 * The resident ONA schedule is the only timer; no second scheduler created.
 */
import {existsSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {reconcilePacketParentContinuations} from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {createChatgptCpsLocalWakeReconciler} from '../lib/chatgpt-cps-return-evaluator.js';
import {listAssignedChatgptCpsContinuations,runAssignedChatgptCpsBatch} from '../lib/chatgpt-cps-assigned-dispatch.js';
import {listChatgptCpsNextSteps,runChatgptCpsNextStepBatch} from '../lib/chatgpt-cps-next-step.js';
import {createCpsDefaultAssignedWorker,createCpsDefaultNextWorker} from '../lib/chatgpt-cps-default-worker.js';
import {inspectHostProductionWorkFrontier} from '../lib/production-work-frontier.js';
import {runResidentPublicLegacyJudgmentSettlement}
  from '../lib/legacy-public-judgment-resident.js';
import {autoAssignPublicLegacyJudgment}
  from '../lib/legacy-public-judgment-auto-assign.js';
import {createContinuationSqliteRepository,continuationDatabasePath} from '../lib/continuation-sqlite-repository.mjs';
import {createCommissionedWorkCalendarRuntime} from '../lib/commissioned-work-calendar-runtime.js';
import {createResidentEventContinuationPull} from '../lib/resident-event-continuation-pull.js';
import {requestLocalMultiMcpRecovery} from '../lib/multimcp-resident-recovery-http.mjs';

const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const MANDATE='mandate:jhn:john-root';
const BUDGET='budget:'+MANDATE;
/** The SQLite statement owner must outlive awaited COPScheduler handlers. */
export async function withOwnedCpsStore(store,work){
  try{return await work(store)}finally{store.close()}
}
export async function runScheduledHeartbeat({env=process.env,assignedWorker=null,nextWorker=null,eventWorker=null}={}){
  if(env.COGENTIA_CPS_WAKE_RECOVERY_ENABLED!=='1')
    return {ok:true,skipped:'not_enabled',external_effects:0};
  const publicKeyFile=env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS;
  if(!publicKeyFile||typeof publicKeyFile!=='string')
    return {ok:false,error:'trusted_issuer_not_configured'};
  let key;
  try{
    if(realpathSync(DB)!==DB||!statSync(DB).isFile())
      return {ok:false,error:'canonical_store_untrusted'};
    key=readFileSync(publicKeyFile,'utf8').split('\n').find(x=>{
      try{return sshFingerprint(x)===FP}catch{return false}
    });
  }catch{return {ok:false,error:'canonical_store_or_issuer_unavailable'}}
  if(!key)return {ok:false,error:'trusted_issuer_key_missing'};
  return withOwnedCpsStore(createSqliteCopEventStore(DB),async(store)=>{
    const verifyIssuer=createOfflineJohnIssuerVerifier({trustedSshPublicKey:key,
      expectedSshFingerprint:FP});
    const reconcile=createChatgptCpsLocalWakeReconciler({store,
      mandate_ref:MANDATE,budget_id:BUDGET,verifyIssuer});
    const configuredWorker=assignedWorker||createCpsDefaultAssignedWorker({store,
      env,verifyIssuer});
    const configuredNext=nextWorker||createCpsDefaultNextWorker({store,
      assignedWorker:configuredWorker});
    // Await while the canonical SQLite store is still open; otherwise the
    // enclosing finally closes prepared statements during async COP replay.
    const result=await runChatgptCpsResidentCycle({store,
      reconcile,env,assignedWorker:configuredWorker,nextWorker:configuredNext});
    // The resident ONA job now inspects BOTH real continuation stores on
    // every cycle.  This is a read-only production discovery bridge, not a
    // second dispatcher: the specialized CPS queue keeps sole ownership of
    // its existing browser/MCP continuations and generic pull stays fenced
    // until concrete handler and mandate/budget adapters are configured.
    // Explicit opt-in for automated LOCAL CAS of a previously accepted,
    // PUBLIC CPS document-role judgment. This never creates new assignments,
    // sends an LLM request or changes mandates. The existing CPS worker owns
    // all external provider calls and their budget/permission receipts.
    let resultWithLegacy=result;
    if(env.COGENTIA_CPS_PUBLIC_LEGACY_SETTLEMENT_ENABLED==='1'){
      try{
        const legacy=await runResidentPublicLegacyJudgmentSettlement({store,
          max_steps:1});
        resultWithLegacy={...result,public_legacy_settlement:legacy};
      }catch{
        resultWithLegacy={...result,public_legacy_settlement:{ok:false,
          status:'local_settlement_reconciliation_required'}};
      }
    }
    // Limited cohort rollout only: an opt-in public legacy assignment
    // AFTER the settlement stage. No parallel timer or generic queue; the
    // existing signed CPS browser worker remains the only provider route.
    if(env.COGENTIA_CPS_PUBLIC_LEGACY_AUTO_ASSIGN_ENABLED==='1'){
      let assigned;
      if(env.COGENTIA_CPS_PUBLIC_LEGACY_SETTLEMENT_ENABLED!=='1'||
         !resultWithLegacy.ok||resultWithLegacy.public_legacy_settlement?.ok===false)
        assigned={ok:true,status:'prior_stage_not_healthy',assigned:0};
      else{
        try{assigned=await autoAssignPublicLegacyJudgment({store,
          enabled:true,admit:configuredWorker?.admit});}
        catch{assigned={ok:false,status:'auto_assignment_needs_reconciliation',
          assigned:0}}
      }
      resultWithLegacy={...resultWithLegacy,public_legacy_auto_assignment:assigned};
    }
    // A separate, finite, reviewed PUBLIC disclosure cohort. The new
    // repository is not inferred from the GitHub repo's public flag: three
    // exact paths were inspected and pinned in the cohort policy. Existing
    // global single-flight, signed mandate, provider and budget gates apply.
    if(env.COGENTIA_CPS_BARONS_REVIEWED_AUTO_ASSIGN_ENABLED==='1'){
      let reviewed;
      if(env.COGENTIA_CPS_PUBLIC_LEGACY_SETTLEMENT_ENABLED!=='1'||
         !resultWithLegacy.ok||resultWithLegacy.public_legacy_settlement?.ok===false||
         resultWithLegacy.public_legacy_settlement?.needs_review>0||
         resultWithLegacy.public_legacy_auto_assignment?.assigned>0)
        reviewed={ok:true,status:'prior_stage_not_healthy_or_busy',assigned:0};
      else{
        try{reviewed=await autoAssignPublicLegacyJudgment({store,enabled:true,
          cohort:'baronsReviewed',admit:configuredWorker?.admit});}
        catch{reviewed={ok:false,status:'reviewed_assignment_needs_reconciliation',
          assigned:0}}
      }
      resultWithLegacy={...resultWithLegacy,barons_reviewed_auto_assignment:reviewed};
    }
    // Compose on the existing clock and canonical root journal. Until a
    // real worker/admission binding is supplied by the host, report the
    // missing binding explicitly; never manufacture one from env flags.
    if(env.COGENTIA_EVENT_CONTINUATION_PULL_ENABLED==='1'){
      let eventPull;
      if(!eventWorker)eventPull={ok:false,status:'event_pull_runtime_not_configured',work_executed:0};
      else{
        const registryRoot=env.COGENTIA_WORK_FRONTIER_REGISTRY_ROOT||'/srv/cogentia/repos/JeanHuguesRobert';
        let repository;
        try{
          if(!existsSync(continuationDatabasePath(registryRoot)))
            eventPull={ok:false,status:'event_pull_snapshot_unavailable',work_executed:0};
          else{
            repository=createContinuationSqliteRepository({registryRoot});
            const pull=createResidentEventContinuationPull({store,repository,
              node:eventWorker.node,worker:eventWorker});
            eventPull=await pull({max_steps:3});
          }
        }catch{eventPull={ok:false,status:'event_pull_needs_reconciliation',work_executed:0}}
        finally{repository?.close()}
      }
      resultWithLegacy={...resultWithLegacy,event_pull:eventPull,
        detail:[resultWithLegacy.detail,'event_pull='+String(eventPull.status||eventPull.protocol||'observed')+'; event_executed='+String(eventPull.work_executed||0)].filter(Boolean).join('; ')};
    }
    // Existing ONA clock, same commissioned-work runtime as calendar wake.
    if(env.COGENTIA_COMMISSIONED_EVENT_WAKE_ENABLED==='1'){
      let runtime,eventWake;
      try{
        runtime=createCommissionedWorkCalendarRuntime({env,node_id:'resource://fracta2'});
        eventWake=runtime.enabled?await runtime.drainEventWakes({limit:3}):{ok:false,status:'event_wake_runtime_unavailable',executed:0};
      }catch{eventWake={ok:false,status:'event_wake_needs_reconciliation',executed:0}}
      finally{await runtime?.close()}
      resultWithLegacy={...resultWithLegacy,commissioned_event_wake:eventWake,
        detail:[resultWithLegacy.detail,'commissioned_event_wake='+String(eventWake.status||eventWake.ok)+'; executed='+String(eventWake.executed||0)].filter(Boolean).join('; ')};
    }
    resultWithLegacy=await reconcileResidentMultiMcp({result:resultWithLegacy,env});
    if(env.COGENTIA_COP_WORK_FRONTIER_ENABLED==='0')return resultWithLegacy;
    try{
      const frontier=inspectHostProductionWorkFrontier({store,
        registryRoot:env.COGENTIA_WORK_FRONTIER_REGISTRY_ROOT||
          '/srv/cogentia/repos/JeanHuguesRobert'});
      const metrics=frontier.ok
        ?`COP frontier: local_active=${frontier.local.active}; `+
          `missing_handler_contract=${frontier.local.requiring_contract}; `+
          `generic_candidate=${frontier.local.candidates_needing_admission}; `+
          `cps_pending=${frontier.cop.specialized_cps_ready}; `+
          `reconciliation=${frontier.cop.needs_reconciliation}; `+
          `parked_cps=${frontier.cop.parked_uncertain_deliveries}`
        :`COP frontier observer: ${frontier.status}`;
      const legacy=resultWithLegacy.public_legacy_settlement;
      const auto=resultWithLegacy.public_legacy_auto_assignment;
      const reviewed=resultWithLegacy.barons_reviewed_auto_assignment;
      const detail=metrics+(legacy?'; legacy_settled='+legacy.settled+
        '; legacy_review='+legacy.needs_review:'')+
        (auto?'; auto_assignment='+auto.status+'; auto_assigned='+auto.assigned:'')+
        (reviewed?'; barons_assignment='+reviewed.status+
          '; barons_assigned='+reviewed.assigned:'');
      return {...resultWithLegacy,work_frontier:frontier,
        detail:resultWithLegacy.detail?resultWithLegacy.detail+'; '+detail:detail};
    }catch{
      // Observability must not invalidate valid CPS effect receipts.  The
      // failure is explicit and cannot be mistaken for an empty queue.
      return {...resultWithLegacy,work_frontier:{ok:false,status:'frontier_projection_failed',
        external_effects:0}};
    }
  });
}

/** Preserve previous CPS results; surface the separate local recovery outcome. */
export async function reconcileResidentMultiMcp({result,env,fetchImpl}={}){
  if(env.COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED!=='1')return result;
  const recovery=await requestLocalMultiMcpRecovery({env,fetchImpl});
  return {...result,ok:result.ok&&recovery.ok,multimcp_cps_recovery:recovery,
    detail:[result.detail,'multimcp_cps_recovery='+recovery.status+'; scheduled='+String(recovery.scheduled||0),...(recovery.john_actions?['john_cps_actions='+recovery.john_actions.status+'; scheduled='+recovery.john_actions.scheduled+'; waiting='+recovery.john_actions.waiting+'; completed='+recovery.john_actions.completed]:[])].filter(Boolean).join('; ')};
}

/** Existing ONA scheduler is the sole clock. Test this entire decision
 * cycle against a disposable COP store without production tokens or effects.
 */
export async function runChatgptCpsResidentCycle({store,reconcile,env={},
  assignedWorker=null,nextWorker=null,parentJoinExecutor=null}={}){
  if(!store||typeof reconcile!=='function')return {ok:false,status:'invalid_cycle'};
  const result=await reconcile({max_steps:6});
  // Distributed Promise bridge: existing ONA poll reconciles child state
  // transitions into the linked parent's durable COP topic. No second
  // scheduler and no invented LLM completion. A registered join can resume
  // through an explicitly configured existing COPScheduler handler.
  const parentResults=await reconcilePacketParentContinuations(store,{
    execute:parentJoinExecutor,max_parents:50,max_child_events:100});
  const assigned=listAssignedChatgptCpsContinuations(store,{limit:100});
  const next=listChatgptCpsNextSteps(store,{limit:100});
  const overview={pending_assigned:assigned.filter(x=>
    x.status==='ready'||x.status==='pre_submit_recovery_ready').length,
    assigned_durable_pending:assigned.filter(x=>x.status==='durable_action_pending').length,
    assigned_needs_reconciliation:assigned.filter(x=>x.status==='needs_reconciliation').length,
    assigned_parked:assigned.filter(x=>x.status==='parked').length,
    pending_next_actions:next.filter(x=>x.status==='pending_admission').length,
    next_needs_reconciliation:next.filter(x=>x.status==='needs_reconciliation').length};
  // ONA's existing script-job journal retains result.detail, not arbitrary
  // top-level fields. Keep only the bounded aggregate counters there, on
  // success as well as deferral/refusal. No result content or packet IDs.
  const recovery=result.observation_recovery;
  const recoveryDetail=recovery&&['processed','returned','not_returned','needs_reconciliation','pending']
    .every(key=>Number.isSafeInteger(recovery[key])&&recovery[key]>=0)
    ? 'CPS receipt recovery: '+['processed','returned','not_returned','needs_reconciliation','pending']
      .map(key=>'observation_'+key+'='+recovery[key]).join('; '):null;
  const common={...(recoveryDetail?{detail:recoveryDetail}:{}),steps_completed:result.steps_completed,
    parent_notifications:parentResults.notified,
    parent_join_resumptions:parentResults.resumed,
    parent_join_waiting:parentResults.waiting,
    pending_count:result.pending_count,
    needs_reconciliation:result.needs_reconciliation,
    ...(result.observation_recovery?{observation_recovery:result.observation_recovery}:{}),
    external_effects:0,parent_packet_completed:false,...overview};
  if(!parentResults.ok)return {ok:false,status:'parent_join_reconciliation_failed',...common,
    parent_reconciliation_status:parentResults.status,
    autonomous_browser_worker:false};
  if(!result.ok)return {ok:false,status:result.status,...common,
    autonomous_browser_worker:false};
  if(env.COGENTIA_CPS_BROWSER_DISPATCH_ENABLED!=='1')
    return {ok:true,status:result.status,...common,
      autonomous_browser_worker:false};
  if(overview.assigned_needs_reconciliation||overview.next_needs_reconciliation)
    return {ok:false,status:'dispatch_needs_reconciliation',...common,
      autonomous_browser_worker:false};
  let steps=result.steps_completed;
  if(overview.pending_assigned){
    if(typeof assignedWorker?.admit!=='function'||
       typeof assignedWorker?.dispatch!=='function')
      return {ok:false,status:'governed_browser_dispatcher_not_configured',
        ...common,autonomous_browser_worker:false};
    const dispatched=await runAssignedChatgptCpsBatch({store,
      admit:assignedWorker.admit,dispatch:assignedWorker.dispatch,max_steps:3});
    steps+=dispatched.steps_completed;
    if(!dispatched.ok)return {ok:false,status:dispatched.status,
      ...common,steps_completed:steps,autonomous_browser_worker:true};
  }
  if(overview.pending_next_actions){
    if(typeof nextWorker?.admit!=='function'||typeof nextWorker?.dispatch!=='function')
      return {ok:false,status:'governed_next_step_dispatcher_not_configured',
        ...common,steps_completed:steps,autonomous_browser_worker:false};
    const continued=await runChatgptCpsNextStepBatch({store,
      admit:nextWorker.admit,dispatch:nextWorker.dispatch,
      verifyDispatchReceipt:nextWorker.verifyDispatchReceipt,max_steps:3});
    steps+=continued.steps_completed;
    if(!continued.ok)return {ok:false,status:continued.status,
      ...common,steps_completed:steps,autonomous_browser_worker:true};
  }
  const assignedAfter=listAssignedChatgptCpsContinuations(store,{limit:100});
  const nextAfter=listChatgptCpsNextSteps(store,{limit:100});
  return {ok:true,status:assignedAfter.some(x=>x.status==='durable_action_pending')?'durable_action_pending':steps>result.steps_completed?'dispatched_awaiting_return':result.status,
    ...common,steps_completed:steps,
    pending_assigned:assignedAfter.filter(x=>
      x.status==='ready'||x.status==='pre_submit_recovery_ready').length,
    assigned_durable_pending:assignedAfter.filter(x=>x.status==='durable_action_pending').length,
    assigned_needs_reconciliation:assignedAfter.filter(x=>x.status==='needs_reconciliation').length,
    assigned_parked:assignedAfter.filter(x=>x.status==='parked').length,
    pending_next_actions:nextAfter.filter(x=>x.status==='pending_admission').length,
    next_needs_reconciliation:nextAfter.filter(x=>x.status==='needs_reconciliation').length,
    autonomous_browser_worker:Boolean(overview.pending_assigned||overview.pending_next_actions)};
}

if(process.argv[1]&&import.meta.url===new URL('file:'+process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--frontier'){
    // Read-only local control-plane inspection, with no issuer replay or
    // background dispatch. Only aggregate counts are emitted.
    const store=createSqliteCopEventStore(DB);
    try{console.log(JSON.stringify(inspectHostProductionWorkFrontier({store,
      registryRoot:process.env.COGENTIA_WORK_FRONTIER_REGISTRY_ROOT||
        '/srv/cogentia/repos/JeanHuguesRobert'})));}
    finally{store.close()}
  }else if(args.length===1&&args[0]==='--status'){
    const {listChatgptCpsWakes}=await import('../lib/chatgpt-cps-wake-consumer.js');
    const store=createSqliteCopEventStore(DB);
    try{console.log(JSON.stringify({mode:'read_only',
      pending:listChatgptCpsWakes(store,{limit:25}),
      assigned:listAssignedChatgptCpsContinuations(store,{limit:25}),
      next_actions:listChatgptCpsNextSteps(store,{limit:25})}));}
    finally{store.close()}
  }else if(args.length===1&&args[0]==='--run-once'){
    const result=await runScheduledHeartbeat();
    console.log(JSON.stringify(result));
    if(!result.ok)process.exitCode=1;
  }else{
    console.error('Use --frontier, --status or --run-once (opt-in only; no browser actions)');
    process.exitCode=2;
  }
}
