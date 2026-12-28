/**
 * #299/#285 — One independently signed JHN root mandate, many bounded
 * technical effects. This is an ADMISSION adapter, not a Principal issuer.
 *
 * A valid MCP bearer is only transport authentication. The signed mandate
 * itself must allow host.process.run AND a specific standing operation profile.
 * No caller-supplied permission, natural-language instruction or environment
 * flag can enlarge that signed scope.
 *
 * The historical v4 signed standing profile admitted diagnostics only.
 * Later signed scopes may admit general normal host execution; resolve the
 * actual active version and route instead of inferring a current limitation.
 * Do not replace general execution with task-specific effect tools.
 */
import { randomUUID } from "node:crypto";
import { hashPayload } from "../../../inseme/packages/cop-core/src/cop-event-envelope.js";
import { createGovernedDispatchJournal } from "../../../inseme/packages/cop-core/src/governed-dispatch.js";
import {reserveStandingStep,finishStandingStep} from './john-standing-step-accounting.js';
import { createEventSourcedExecutionBudgetLedger } from
  "../../../inseme/packages/cop-core/src/execution-budget.js";
import { resolveMandate } from "../../../inseme/packages/cop-core/src/governed-act.js";
import { assessJohnCopAuthority } from "./john-cop-authority-preflight.js";
import { isResolvedCallerAuth } from "./cogentia-mcp-auth.js";
import {inspectCommissionedPacketAllocation} from "./commissioned-packet-allocation.js";
import {BROWSER_INSTANCES,routeInSignedScope} from "./commissioned-work-routes.js";

import {STANDING_DIAGNOSTIC_PROFILE,STANDING_GENERAL_HOST_PROFILE,STANDING_MANDATE_REF,
  STANDING_TRANSPORT_LABEL,STANDING_BUDGET_ID,matchesStandingOperation,isNormalHostPair} from './john-standing-host-policy.js';
export {STANDING_DIAGNOSTIC_PROFILE,STANDING_GENERAL_HOST_PROFILE,STANDING_MANDATE_REF,
  STANDING_TRANSPORT_LABEL,STANDING_BUDGET_ID} from './john-standing-host-policy.js';

// Exact strings only: no shell separators, command interpolation, paths,
// agent-selected command-line arguments or side-effecting command chains.
const DIAGNOSTIC_COMMANDS = new Set([
  "hostname", "id -un", "pwd", "uname -s", "uptime",
  "$env:COMPUTERNAME", "$PSVersionTable.PSVersion.ToString()",
]);
const denied = (reason) => ({ allowed:false, verified:false, reason });

function activeStandingOperation(scope, request) {
  if (request.execution_mode!=="normal") return false;
  // Inventory is a signed, read-only semantic capability, not a shell
  // command. Only a commissioned packet may use this adapter.
  if(request.capability===BROWSER_INSTANCES)
    return typeof request.packet_ref==="string"&&request.command==null&&
      routeInSignedScope(scope,{capability:request.capability,target:request.target,
        provider:request.provider,execution_mode:request.execution_mode});
  const operations = scope?.standing_operations;
  if (!Array.isArray(operations)) return false;
  if (request.capability !== "host.process.run" ||
      request.execution_mode !== "normal") return false;
  if (!isNormalHostPair(request.target,request.provider)) return false;
  // A separately authenticated, signed v5 mandate can authorize generic
  // command execution. The actual command is an effect payload, not a new
  // capability or a hardcoded recipe. No v4 diagnostic permit is widened.
  if (typeof request.command==="string" && request.command.trim() &&
      request.command.length<=32768 &&
      matchesStandingOperation(scope,STANDING_GENERAL_HOST_PROFILE,request))return true;
  return DIAGNOSTIC_COMMANDS.has(request.command)&&
    matchesStandingOperation(scope,STANDING_DIAGNOSTIC_PROFILE,request);
}

export function createCanonicalStandingMissionResolver({
  store, verifyIssuer, mandate_ref=STANDING_MANDATE_REF,
  budget_id=STANDING_BUDGET_ID,
  transport_mandate_label=STANDING_TRANSPORT_LABEL,
  now=()=>new Date(), resolvePacketContext=null,
}={}) {
  if (store?.kind!=="sqlite" || typeof store.listTopic!=="function" ||
      typeof store.append!=="function" ||
      typeof verifyIssuer!=="function" ||
      mandate_ref!==STANDING_MANDATE_REF ||
      budget_id!==STANDING_BUDGET_ID ||
      (resolvePacketContext!==null && typeof resolvePacketContext!=="function"))
    throw new TypeError("canonical_standing_authority_configuration_required");
  return async function standingMission(request={}) {
    const auth=request.caller_auth;
    if (!isResolvedCallerAuth(auth) || auth.auth!=="jhn" ||
        auth.allowMutate!==true || auth.principal_ref!=="principal:jhn" ||
        typeof auth.actor!=="string" || !auth.actor.startsWith("agent:jhn") ||
        auth.mandate_ref!==transport_mandate_label ||
        request.actor!==auth.actor ||
        request.principal!==auth.principal_ref ||
        request.mandate!==transport_mandate_label)
      return denied("standing_authenticated_caller_required");
    if (!request.payload_hash || typeof request.payload_hash!=="string")
      return denied("standing_payload_hash_required");
    if (request.execution_mode==="super")
      return denied("standing_privileged_execution_not_permitted");
    let mandate;
    try {mandate=resolveMandate(store,mandate_ref);}
    catch {return denied("standing_mandate_unavailable");}
    if (!mandate || !activeStandingOperation(mandate.scope,request))
      return denied("standing_operation_outside_signed_scope");

    // Direct calls retain their root budget. A packet-bound call must use
    // its real primary store and an existing active parent allocation.
    // A failed packet resolution never falls back to root.
    const parentLedger=createEventSourcedExecutionBudgetLedger({
      store,budget_id,require_authority_grant:true,
    });
    let ledger=parentLedger,local=null;
    function resolveLocal(){
      try{
        const c=resolvePacketContext?.({packet_ref:request.packet_ref,
          actor_ref:auth.actor,principal_ref:auth.principal_ref,
          mandate_ref,mandate_version:mandate.version,capability:request.capability,
          target:request.target,provider:request.provider,execution_mode:request.execution_mode});
        return inspectCommissionedPacketAllocation({rootStore:store,context:c,
          packet_ref:request.packet_ref,actor_ref:auth.actor,principal_ref:auth.principal_ref,
          mandate_ref,mandate_version:mandate.version,capability:request.capability,
          target:request.target,provider:request.provider,execution_mode:request.execution_mode,budget_id});
      }catch{return null}
    }
    const submissionKey=request.submission_key;
    if(submissionKey!==undefined&&(typeof submissionKey!=="string"||
       !/^[A-Za-z0-9_.:-]{1,128}$/.test(submissionKey)||request.packet_ref!=null||
       request.capability!=="host.process.run"||
       !/^sha256:[a-f0-9]{64}$/.test(request.argument_hash||"")))
      return denied("standing_act_invalid_submission");
    if(request.packet_ref!=null){
      if(typeof request.packet_ref!=="string"||!request.packet_ref||request.packet_ref.length>255)
        return denied("standing_packet_context_unverified");
      local=resolveLocal();
      if(!local)return denied("standing_packet_context_unverified");
      ledger=local.ledger;
    }
    const accountingContext={budget_id:local?.context.budget_id??budget_id,
      accounting_locality:local?"packet":"principal",
      packet_ref:local?request.packet_ref:null,
      ...(local?{primary_store_id:local.context.primary_store_id,allocation_ref:local.context.allocation_ref,
        assignment_ref:local.assignment_ref,...(local.mission_evidence?{mission_evidence:local.mission_evidence}:{})}:{})};
    const preflight=assessJohnCopAuthority({
      store,auth,mandate_ref,version_pin:mandate.version,
      transport_mandate_label,capability:request.capability,
      ledger,verifyIssuer,at_time:now(),
    });
    if (!preflight.preflight_ok)
      return denied(preflight.error || "standing_canonical_authority_denied");
    // Recheck current revision after the expensive issuer preflight. If the
    // mandate was amended while it ran, don't admit under an obsolete scope.
    const latest=resolveMandate(store,mandate_ref);
    if (latest?.version!==mandate.version ||
        !activeStandingOperation(latest.scope,request))
      return denied("standing_mandate_changed");

    // One hard-budget unit per actual technical invocation. A new event
    // reservation is required for *every* effect, not a new human mandate.
    const reservationKey=submissionKey===undefined?"standing:"+randomUUID():
      "standing-act:"+hashPayload({principal:auth.principal_ref,actor:auth.actor,
        capability:request.capability,submissionKey});
    let journal=null,intent=null;
    if(submissionKey!==undefined){
      const topic_id="governed:"+reservationKey;
      journal=createGovernedDispatchJournal({store,topic_id,idempotency_key:reservationKey,
        binding:{budget_id,reservation_key:reservationKey,principal_ref:auth.principal_ref,
          mandate_ref,mandate_version:mandate.version,logical_agent_ref:auth.actor,
          handler_id:"handler:standing-host-process/v1",capability:request.capability,
          input_hash:hashPayload({payload_hash:request.payload_hash,argument_hash:request.argument_hash}),
          demand_hash:hashPayload({max_steps:1})}});
      const prior=journal.inspect();
      if(!prior.ok)return denied(prior.error);
      const state=prior.status==="new"?journal.prepare():prior;
      if(!state.ok)return denied(state.error);
      if(state.status==="outcome_unknown")return denied("governed_dispatch_outcome_unknown");
      if(state.status==="provider_observed"){
        if(store.auditTopicCommitment(topic_id)?.ok!==true||
           store.auditTopicCommitment("execution-budget:"+budget_id)?.ok!==true)
          return denied("governed_dispatch_commitment_invalid");
        // Historical result, never an executable authority.
        return {allowed:false,verified:true,replay_only:true,
          principal:auth.principal_ref,actor:auth.actor,mandate:request.mandate,
          capability:request.capability,target:request.target,payload_hash:request.payload_hash,
          argument_hash:request.argument_hash,submission_key:submissionKey,
          result:state.result.payload.observation.effect};
      }
    }
    const reserved=reserveStandingStep(ledger,{idempotency_key:reservationKey});
    if (!reserved?.ok) return denied(reserved?.error || "standing_budget_denied");
    const reservationId=reserved.reservation.reservation_id;
    if(journal){
      // Serialized intent is the fence. A contender must never release the
      // winner's reservation. A crash before intent is safe to resume.
      const claimed=journal.begin(reservationId);
      if(!claimed.ok)return denied(claimed.error);
      intent=claimed.intent;
    }
    let finished=false;
    return {
      allowed:true,verified:true,authority_id:reservationId,
      principal:auth.principal_ref,
      actor:auth.actor,mandate:request.mandate,
      capability:request.capability,target:request.target,
      payload_hash:request.payload_hash,
      allowed_operations:[request.capability],
      allowed_execution_modes:["normal"],
      issuer_ref:mandate_ref,mandate_version:mandate.version,
      expires_at:mandate.valid_until,
      ...accountingContext,
      ...(journal?{recordResult(result){
        if(!finished)return {ok:false,error:"standing_act_accounting_not_finalized"};
        return journal.observe(intent.event_id,{outcome:result.ok===true?"ok":"failed",
          effect:result,error:null});
      }}:{}),
      async beforeDispatch() {
        // A previous reservation is NOT authority to execute after the
        // Principal revokes or amends the standing mandate. Revalidate
        // issuer, signed scope, version and current budget before dispatch.
        if (finished) return false;
        const current=resolveMandate(store,mandate_ref);
        if (current?.version!==mandate.version ||
            !activeStandingOperation(current.scope,request)) return false;
        if(local){
          const currentLocal=resolveLocal();
          if(!currentLocal||currentLocal.context.store!==local.context.store||
             currentLocal.context.primary_store_id!==local.context.primary_store_id||
             currentLocal.context.allocation_ref!==local.context.allocation_ref||
             currentLocal.assignment_revision!==local.assignment_revision||
             currentLocal.assignment_ref!==local.assignment_ref)return false;
        }
        const fresh=assessJohnCopAuthority({
          store,auth,mandate_ref,version_pin:mandate.version,
          transport_mandate_label,capability:request.capability,
          ledger,verifyIssuer,at_time:now(),
        });
        return fresh.preflight_ok===true;
      },
      async finalize({attempted=false,ok=false,receipt=null}={}) {
        if (finished) return {ok:true,duplicate:true,reservation_id:reservationId};
        // A dispatch that was started consumes its step even if the provider
        // fails/its ACK is lost. Pre-dispatch failures release the reservation.
        const method=attempted ? "settle" : "release";
        const outcome=finishStandingStep(ledger,{reservation_id:reservationId,attempted,
          evidence:attempted ? {outcome:ok ? "success" : "failed_or_uncertain",
            payload_hash:request.payload_hash,
            ...accountingContext,
            ...(receipt?.status ? {status:receipt.status} : {}),
            ...(/^(?:hct|sct)_[0-9a-f-]{36}$/.test(receipt?.trace_id||"")?{trace_id:receipt.trace_id}:{}),
            ...(/^sha256:[a-f0-9]{64}$/.test(receipt?.receipt_hash||"")?{provider_receipt_hash:receipt.receipt_hash,
              output_truncated:receipt.output_truncated===true}:{})} : null});
        if(!outcome?.ok)throw Object.assign(new Error(outcome?.error||"standing_budget_finalize_failed"),
          {error_class:outcome?.error||"standing_budget_finalize_failed"});
        finished=true;
        return {ok:outcome.ok,canonical_cop:true,
          budget_action:method,reservation_id:reservationId,
          mandate_ref,mandate_version:mandate.version,
          ...accountingContext,
          accounting_complete:outcome.ok===true};
      },
    };
  };
}
