/**
 * Pilot MCP 2026-07-28 Tasks -> existing COP event store.
 * No independent task database, scheduler, or production activation.
 * The canonical work remains the Cognitive Packet; taskId is an opaque handle.
 * This adapter deliberately requires an explicitly selected tool; the
 * COP scheduler may invoke its worker. Production activation remains opt-in.
 */
import { randomUUID } from "node:crypto";
import { hashPayload } from "../../../inseme/packages/cop-core/src/cop-event-envelope.js";
import { assignPacketWorkWithinTransaction } from "../../../inseme/packages/cop-core/src/packet-work-assignment.js";
import { createPacketWithInitialContinuation } from "../../../inseme/packages/cop-kernel/src/Cop-kerneltasks.js";
import {
  createFractalogActRecord, validateFractalogActRecord,
} from "../../../inseme/packages/cop-core/src/fractalog.js";

const profile = "cogentia.mcp-tasks-cop-pilot/v1";
const valid = x => x !== null && typeof x === "object" && !Array.isArray(x);
// One canonical work history, addressed by the packet. MCP taskId is only a
// reversible external handle, not a second mutable source ledger.
export function packetRefForMcpTask(id) {
  if (typeof id !== "string" || !/^task:[0-9a-f-]{36}$/.test(id))
    throw new TypeError("invalid_mcp_task_id");
  return "pkt-mcp-" + id.slice(5);
}
export function packetTopicForMcpTask(id) {
  return "packet:" + packetRefForMcpTask(id);
}
export function mcpTaskIdFromPacketTopic(value) {
  if (typeof value !== "string" || !/^packet:pkt-mcp-[0-9a-f-]{36}$/.test(value))
    throw new TypeError("invalid_mcp_packet_topic");
  return "task:" + value.slice("packet:pkt-mcp-".length);
}
const topic = packetTopicForMcpTask;
// Optional trusted creation metadata, not a caller-supplied timer or grant.
// Crossing review_at parks new dispatches for a relevance decision; it
// does not terminate an already claimed act or release its budget blindly.
export function normalizeTemporalWindow(value) {
  if (value == null) return null;
  const iso = v => typeof v === "string" && Number.isFinite(Date.parse(v))
    && new Date(v).toISOString() === v;
  if (!valid(value) || Object.keys(value).length !== 2 ||
      !iso(value.not_before) || !iso(value.review_at) ||
      Date.parse(value.review_at) <= Date.parse(value.not_before))
    throw new Error("invalid_work_temporal_window");
  return {not_before:value.not_before,review_at:value.review_at};
}
export function temporalWorkEligibility(window, now = Date.now()) {
  if (window == null) return "ready";
  const w=normalizeTemporalWindow(window);
  if (now >= Date.parse(w.review_at)) return "temporal_review_required";
  if (now < Date.parse(w.not_before)) return "not_due";
  return "ready";
}
const unknown = () => Object.assign(new Error("unknown_task"), { code: "unknown_task" });

export function stableMcpWorkTaskId(owner,toolName,submissionKey){
  const h=hashPayload({owner,toolName,submissionKey}).slice(7,39);
  return "task:"+h.slice(0,8)+"-"+h.slice(8,12)+"-5"+h.slice(13,16)
    +"-8"+h.slice(17,20)+"-"+h.slice(20,32);
}

export function createCopMcpTasksPilot({
  store, toolName, handler, allowAnonymous = false,
  ownerInstanceRef = "instance:mcp-tasks-cop-pilot",
  primaryStoreId = null, verifyExternalResult = null, prepareCreation = null,
  verifyHostInput = null, submissionNamespace = toolName,
  now = Date.now, allowTemporalReconciliation = null, verifyClaimInput = null,
  verifyClaimedResult = null, allowSourceBoundStage = false, allowStableSubmission = false,
} = {}) {
  if (!store || typeof store.append !== "function" ||
      typeof store.transaction !== "function" || typeof store.listTopic !== "function")
    throw new TypeError("COP event store required");
  if (typeof toolName !== "string" || !toolName || typeof handler !== "function")
    throw new TypeError("explicit pilot tool and handler required");
  if (typeof submissionNamespace !== "string" || !submissionNamespace)
    throw new TypeError("explicit stable submission namespace required");
  if (typeof primaryStoreId !== "string" || !/^sqlite:[a-zA-Z0-9:._-]+$/.test(primaryStoreId))
    throw new TypeError("explicit local primaryStoreId required");
  if (verifyExternalResult !== null && typeof verifyExternalResult !== "function")
    throw new TypeError("trusted external result verifier required");

  if (verifyHostInput !== null && typeof verifyHostInput !== "function")
    throw new TypeError("trusted host input verifier required");

  if (typeof now !== "function" || (allowTemporalReconciliation !== null &&
      (typeof allowTemporalReconciliation !== "function" || !verifyHostInput)))
    throw new TypeError("trusted temporal reconciliation requires host input verifier");
  if (verifyClaimInput !== null && typeof verifyClaimInput !== "function")
    throw new TypeError("trusted claim input verifier required");
  if (allowSourceBoundStage && (!prepareCreation || !verifyClaimedResult))
    throw new TypeError("source-bound stage requires trusted admission and receipt verifier");
  if (verifyClaimedResult !== null && typeof verifyClaimedResult !== "function")
    throw new TypeError("trusted claimed result verifier required");
  if (prepareCreation !== null && typeof prepareCreation !== "function")
    throw new TypeError("trusted creation admission required");

  if (allowStableSubmission && prepareCreation)
    throw new TypeError("stable ordinary submission cannot replace host admission");

  // Opt-in only. A host-side admission may supply a stable submission key
  // and an explicit work assignment. Neither is inferred from an MCP
  // actor label, a handler name, or caller-controlled metadata.

  function identity(auth) {
    if (auth?.auth === "jhn" && auth.actor) return "jhn:" + auth.actor;
    if (auth?.auth === "admin") return "admin:" + (auth.actor || "local");
    if (allowAnonymous && (!auth || auth.auth === "none")) return "anonymous:pilot";
    return null;
  }

  function history(taskId, auth) {
    if (typeof taskId !== "string" || !/^task:[0-9a-f-]{36}$/.test(taskId)) throw unknown();
    const events = store.listTopic(topic(taskId));
    const created = events.find(x => x.payload?.profile === profile && x.payload.phase === "created");
    if (!created || created.payload.owner !== identity(auth) ||
      created.payload.toolName !== toolName) throw unknown();
    return { events, created: created.payload };
  }

  function commit(taskId, phase, payload, idempotencyKey, writer = null) {
    // Resolve the causal predecessor *under the same per-locality write lock*.
    // Otherwise concurrent Task updates could persist stale parent references.
    if (!writer) {
      const outcome = store.transaction(tx =>
        commit(taskId, phase, payload, idempotencyKey, tx));
      if (!outcome.ok) throw new Error(outcome.error || "cop_event_commit_failed");
      return outcome.value;
    }
    const packetRef = packetRefForMcpTask(taskId);
    const current = writer.listTopic(topic(taskId));
    const previous = current.at(-1);
    // FractaLog source act remains packet-local, with causal links and a
    // document hash; the COP store hashes the local event chain per topic.
    const log = createFractalogActRecord({
      record_id: "fractalog:" + idempotencyKey,
      act_id: idempotencyKey,
      act_kind: "mcp.task." + phase,
      act_phase: phase === "failed" ? "failed" :
        phase === "cancel_requested" ? "attempt" : "observed",
      owner_instance_ref: ownerInstanceRef,
      trace: { packet_ref: packetRef, mcp_task_id: taskId,
        parent_event_ids: previous ? [previous.event_id] : [] },
      links: previous ? [{ ref: previous.event_id, relation: "caused_by" }] : [],
      effect: { phase },
    });
    const event = writer.append({
      topic_id: topic(taskId),
      event_type: "cop.event/v1",
      actor_id: "cop:mcp-tasks-pilot",
      subject_ref: packetRef,
      epistemic_status: "observed",
      idempotency_key: idempotencyKey,
      ...(previous ? { parent_event_ids: [previous.event_id] } : {}),
      payload: { profile, phase, packet_ref: packetRef,
        fractalog: log, ...payload },
    });
    if (!event.ok) throw new Error("cop_event_commit_failed");
    return event;
  }

  function project(taskId, auth) {
    return projectHistory(taskId, history(taskId, auth));
  }

  function projectHistory(taskId, {events, created}) {
    const last = events.at(-1);
    const completed = events.find(x => x.payload?.phase === "completed");
    const failed = events.find(x => x.payload?.phase === "failed");
    const cancelled = events.find(x => x.payload?.phase === "cancelled");
    const input = events.findLast(x => x.payload?.phase === "input_required");
    const answered = events.findLast(x => x.payload?.phase === "input_received");
    const cancel = events.find(x => x.payload?.phase === "cancel_requested");
    const unresolved = events.find(x => x.payload?.phase === "reconciliation_required");
    const status = completed ? "completed" : failed ? "failed" : cancelled ? "cancelled" :
      input && (!answered || answered.topic.seq < input.topic.seq)
        ? "input_required" : "working";
    const temporal = temporalWorkEligibility(created.temporal_window, now());
    const currentClaim = events.some(e => e.payload?.phase === "claimed" &&
      (e.payload.resume_from_event ?? null) === (answered?.event_id ?? null));
    const result = {
      taskId, status, createdAt: created.createdAt,
      lastUpdatedAt: last?.time?.recorded_at || created.createdAt,
      ttlMs: 86_400_000, pollIntervalMs: 200,
      ...(unresolved && status === "working"
        ? { statusMessage: "outcome_unknown_reconciliation_required" }
        : cancel && status === "working"
          ? { statusMessage: "cancellation_requested" } : {}),
      ...(completed ? { result: completed.payload.result } : {}),
      ...(failed ? { error: failed.payload.error } : {}),
      ...(status === "input_required" ? { inputRequests: input.payload.inputRequests } : {}),
      ...(created.temporal_window ? {temporal_window:created.temporal_window,
        ...(status === "working" && !currentClaim && !unresolved && !cancel && temporal !== "ready"
          ? {statusMessage:temporal} : {})} : {}),
    };
    return result;
  }

  // Read-only host operation. No change to legacy ownership checks and
  // no synthetic owner credential. The injected verifier must bind the
  // currently authenticated recipient to the immutable delivery contract.
  // Only completed results are exposed by this path.
  async function readCompletedDelivery(taskId, evidence, authorizeDelivery) {
    if(typeof authorizeDelivery!=="function")throw unknown();
    const events=store.listTopic(topic(taskId));
    const created=events.find(x=>x.payload?.profile===profile&&
      x.payload.phase==="created"&&x.payload.toolName===toolName)?.payload;
    if(!created?.access_context||!auditPacket(taskId).ok||
       !events.some(e=>e.payload?.profile===profile&&e.payload.phase==="completed"))
      throw unknown();
    if(await authorizeDelivery({taskId,evidence,created})!==true)throw unknown();
    const result=projectHistory(taskId,{events,created});
    if(result.status!=="completed")throw unknown();
    return result;
  }

  function auditPacket(taskId) {
    const events = store.listTopic(topic(taskId));
    const hasPacket = events.some(e =>
      e.payload?.profile === profile && e.payload?.phase === "created" &&
      e.payload?.toolName === toolName &&
      e.payload?.packet?.packet_id === packetRefForMcpTask(taskId) &&
      e.payload?.continuation?.packetRef === packetRefForMcpTask(taskId) &&
      e.payload?.packet?.placements?.length === 1 &&
      e.payload.packet.placements[0].is_primary === true &&
      e.payload.packet.placements[0].store_id === primaryStoreId &&
      e.payload.continuation.packetPlacementWitness?.[0]?.store_id === primaryStoreId);
    const failedFractaLog = events.filter(e =>
      e.payload?.profile === profile &&
      (!e.payload.fractalog ||
        !validateFractalogActRecord(e.payload.fractalog).ok ||
        e.payload.fractalog.trace?.packet_ref !== packetRefForMcpTask(taskId)));
    const commitment = typeof store.auditTopicCommitment === "function"
      ? store.auditTopicCommitment(topic(taskId)) : null;
    return {
      ok: hasPacket && failedFractaLog.length === 0 && commitment?.ok === true,
      packetRef: packetRefForMcpTask(taskId),
      events: events.length, source_packet_present: hasPacket,
      fractalog_verified: failedFractaLog.length === 0,
      topic_commitment_verified: commitment?.ok === true,
    };
  }

  // Internal maintenance only: close an expired owner commission at a
  // proven idle boundary without invoking its handler or fabricating auth.
  // Caller must verify the exact commission and its accounting separately.
  function retireExpiredCommission(taskId,expectedHead) {
    if(!/^task:[0-9a-f-]{36}$/.test(taskId)||!auditPacket(taskId).ok)
      throw Error("expired_work_history_unverified");
    const result=store.transaction(tx=>{
      const rows=tx.listTopic(topic(taskId)),c=rows[0]?.payload,last=rows.at(-1);
      const expiry=Date.parse(c?.args?.request?.turn_policy?.valid_until);
      if(c?.owner!=="jhn:agent:jhn"||c.toolName!==toolName||
         c.access_context?.commissioning_evidence?.scheme!=="supabase_authenticated_owner_work_intent/v1"||
         !Number.isFinite(expiry)||expiry>now())throw Error("expired_work_not_eligible");
      if(last?.payload?.phase==="cancelled"&&last.payload.reason==="expired_commission_retired")
        return last;
      if(last?.event_id!==expectedHead||!["assigned","input_required"].includes(last.payload?.phase)||
         rows.some(e=>["completed","failed","cancelled","cancel_requested","reconciliation_required"].includes(e.payload?.phase))||
         (last.payload.phase==="input_required"&&last.payload.verified_host_input_required!==true))
        throw Error("expired_work_not_at_idle_boundary");
      return commit(taskId,"cancelled",{reason:"expired_commission_retired",work_complete:false,
        effect_dispatched:false},"mcp-expired-retirement:"+taskId,tx).event;
    });
    if(!result.ok)throw Error(result.error);
    return result.value;
  }

  function recordReconciliationRequired(taskId) {
    const exists = store.listTopic(topic(taskId))
      .some(e => e.payload?.profile === profile && e.payload?.phase === "created");
    if (!exists) throw unknown();
    return commit(taskId, "reconciliation_required", {},
      "mcp-reconciliation-required:" + taskId);
  }

  // Shared canonical creation. An authenticated Principal can commission
  // work for an agent; this must not fabricate that agent's transport auth.
  async function createForOwner({name,args,owner,admission,requireAdmission,submissionKey}){
      if(submissionKey!==undefined&&(!allowStableSubmission||typeof submissionKey!=="string"||!/^[A-Za-z0-9_.:-]{1,128}$/.test(submissionKey)))
        throw new Error("invalid_task_submission_key");
      const stableKey=admission?.submission_key??submissionKey;
      if (requireAdmission && (admission?.admitted !== true ||
          typeof admission.submission_key !== "string" ||
          !/^[A-Za-z0-9_.:-]{1,128}$/.test(admission.submission_key) ||
          !(valid(admission.assignment) || (allowSourceBoundStage && admission.assignment === null &&
            valid(admission.access_context) && typeof admission.access_context.source_ref === "string" &&
            admission.access_context.source_ref)))) throw new Error("work_creation_not_admitted");
      const assignment = admission?.assignment ? {
        responsible_agent_ref: admission.assignment.responsible_agent_ref,
        commissioned_by_agent_ref: admission.assignment.commissioned_by_agent_ref ?? null,
        commissioned_by_principal_ref: admission.assignment.commissioned_by_principal_ref ?? null,
        source_ref: admission.assignment.source_ref ?? null,
      } : null;
      // Optional host-resolved access context is bound to the stable
      // submission and persisted with the source work, never client metadata.
      const accessContext = admission?.access_context ?? null;
      if (accessContext !== null && !valid(accessContext)) throw new Error("invalid_work_access_context");
      const temporalWindow=normalizeTemporalWindow(admission?.temporal_window);
      const digest = stableKey!==undefined ? hashPayload({ name, args, assignment,
        ...(accessContext ? {access_context:accessContext} : {}),
        ...(temporalWindow ? {temporal_window:temporalWindow} : {}) }) : null;
      const taskId = stableKey!==undefined ? stableMcpWorkTaskId(owner,submissionNamespace,stableKey) : "task:" + randomUUID();
      const createdAt = new Date().toISOString();
      const packetRef = packetRefForMcpTask(taskId);
      const { packet, continuation } = await createPacketWithInitialContinuation({
        packetId: packetRef,
        packetKind: "work",
        packetEnvelope: { createdAt, status: "pending",
          trace: { correlationId: taskId } },
        placements: [{
          store_id: primaryStoreId,
          store_kind: "sqlite",
          locator: primaryStoreId + "#" + packetRef,
          is_primary: true,
        }],
        resumeTo: "handler:mcp-tasks-cop-pilot",
        resumeIntent: "Deliver MCP Task result via COP",
        taskId, state: { toolName: name, args }, emit: false,
      });
      // Persist packet, continuation and (when explicitly admitted) logical
      // assignment in the same transaction. The first event is still the
      // source creation, so existing task discovery and recovery stay valid.
      const saved = store.transaction(tx => {
        const prior = tx.listTopic(topic(taskId)).find(e =>
          e.payload?.profile === profile && e.payload.phase === "created");
        if (prior) {
          if (stableKey===undefined || prior.payload.owner !== owner ||
              prior.payload.toolName !== name || prior.payload.submission_digest !== digest)
            throw new Error("task_submission_conflict");
          return { taskId, duplicate: true };
        }
        const creation = commit(taskId, "created", { owner, toolName: name, args,
          createdAt, packetRef, packet, continuation,
          ...(stableKey!==undefined ? { submission_digest: digest } : {}),
          ...(accessContext ? { access_context: accessContext } : {}),
          ...(temporalWindow ? {temporal_window:temporalWindow} : {}) },
          "mcp-created:" + taskId, tx);
        if (assignment) {
          const assigned = assignPacketWorkWithinTransaction(tx, {
            packet_ref: topic(taskId), assignment_id: "mcp-initial-assignment",
            expected_revision: 0, ...assignment,
            source_ref: assignment.source_ref ?? ("cop:event:" + creation.event.event_id),
          });
          if (!assigned.ok) throw new Error(assigned.status || "work_assignment_failed");
        }
        return { taskId };
      });
      if (!saved.ok) throw new Error(saved.error || "work_creation_commit_failed");
      return saved.value;
  }

  // Host-internal only; NOT a method of the public MCP Tasks adapter.
  // The host must already have independently verified the Principal and
  // admitted this exact work. The owner string is a future retrieval/claim
  // binding, never a credential or an execution grant.
  async function createCommissioned({args,admission}={}){
    const assignment=admission?.assignment,work=admission?.access_context;
    const responsible=assignment?.responsible_agent_ref;
    if(!prepareCreation||admission?.admitted!==true||
       typeof responsible!=="string"||!/^agent:jhn(?::[A-Za-z0-9_.-]+)*$/.test(responsible)||
       assignment?.commissioned_by_principal_ref!=="principal:jhn"||
       assignment?.commissioned_by_agent_ref!=null||
       work?.schema!=="cogentia.work-commissioning/v1"||
       work?.principal_ref!=="principal:jhn"||
       work?.assignment?.responsible_agent_ref!==responsible||
       work?.assignment?.commissioned_by_principal_ref!=="principal:jhn")
      throw Error("principal_commissioned_work_required");
    const created=await createForOwner({name:toolName,args,owner:"jhn:"+responsible,
      admission,requireAdmission:true});
    const events=store.listTopic(topic(created.taskId));
    const first=events.find(e=>e.payload?.profile===profile&&e.payload?.phase==="created");
    return {...created,status:projectHistory(created.taskId,{events,created:first.payload}).status};
  }

  // Host-internal counterpart for agent-commissioned work. Admission must
  // be supplied by the trusted delegation host, never a public Task update.
  async function createDelegatedCommissioned({args,admission}={}){
    const assignment=admission?.assignment,work=admission?.access_context;
    const responsible=assignment?.responsible_agent_ref;
    const commissioner=assignment?.commissioned_by_agent_ref;
    const parent=work?.parent_work_ref;
    if(!prepareCreation||admission?.admitted!==true||
       typeof responsible!=="string"||!/^agent:[A-Za-z0-9_.:/-]+$/.test(responsible)||
       typeof commissioner!=="string"||commissioner===responsible||
       assignment.commissioned_by_principal_ref!=null||
       work?.schema!=="cogentia.work-commissioning/v1"||work.principal_ref!=="principal:jhn"||
       !/^packet:pkt-mcp-[0-9a-f-]{36}$/.test(parent||"")||
       work.assignment?.responsible_agent_ref!==responsible||
       work.assignment?.commissioned_by_agent_ref!==commissioner||
       work.assignment?.commissioned_by_principal_ref!=null||
       work.funding?.parent_budget_ref!=="budget:"+parent.slice(7)||
       work.delivery?.recipient_ref!==commissioner)
      throw Error("agent_commissioned_work_required");
    const created=await createForOwner({name:toolName,args,owner:"jhn:"+responsible,
      admission,requireAdmission:true});
    const events=store.listTopic(topic(created.taskId));
    const first=events.find(e=>e.payload?.profile===profile&&e.payload.phase==="created");
    return {...created,status:projectHistory(created.taskId,{events,created:first.payload}).status};
  }

  const adapter = {
    durable: true,
    supportsStableSubmission:allowStableSubmission,
    async shouldCreate({ name, auth }) {
      return name === toolName && identity(auth) !== null;
    },
    async create({ name, args = {}, auth, correlation, submissionKey }) {
      const owner = identity(auth);
      if (name !== toolName || owner === null) throw new Error("not_authorized");
      const admission = prepareCreation ? await prepareCreation({ name, args, auth, correlation }) : null;
      return createForOwner({name,args,owner,admission,requireAdmission:!!prepareCreation,submissionKey});
    },
    async get({ taskId, auth }) { return project(taskId, auth); },
    async update({ taskId, auth, inputResponses }) {
      const { events } = history(taskId, auth);
      if (!valid(inputResponses)) throw new TypeError("inputResponses required");
      if (events.some(x => ["completed", "failed"].includes(x.payload?.phase)))
        return { ok: true };
      const open = events.findLast(x => x.payload?.phase === "input_required");
      if (!open) throw new Error("no_pending_input_request");
      if (events.some(x => x.payload?.phase === "input_received" &&
        x.payload?.suspension_event_ref === open.event_id))
        return {ok:true};
      // MCP tasks/update from a client is not evidence that a governed
      // external effect occurred. Only a host-side verifier may release it.
      if (open.payload?.verified_external_result_required)
        throw new Error("trusted_cps_return_required");
      if (open.payload?.verified_host_input_required)
        throw new Error("trusted_host_input_required");
      commit(taskId, "input_received", { inputResponses,
        suspension_event_ref: open.event_id },
      "mcp-input:" + taskId + ":" + open.event_id);
      return { ok: true };
    },
    async cancel({ taskId, auth }) {
      history(taskId, auth);
      commit(taskId, "cancel_requested", {}, "mcp-cancel:" + taskId);
      return { ok: true };
    },
  };

  // A verified external return is ingested ONLY through the host, after
  // checking the original CPS source. It must not be injected by MCP
  // tasks/update or by the program. The idempotency fence is packet-local.
  async function acceptVerifiedExternalResult(taskId, auth, candidate) {
    if (!verifyExternalResult) throw new Error("external_result_verifier_unconfigured");
    history(taskId, auth);
    const events = store.listTopic(topic(taskId));
    const open = events.findLast(x => x.payload?.phase === "input_required" &&
      x.payload?.verified_external_result_required === true);
    if (!open) throw new Error("verified_external_suspension_missing");
    if (events.some(x => x.payload?.phase === "input_received" &&
      x.payload?.suspension_event_ref === open.event_id))
      return {ok:true,duplicate:true};
    // The injected verifier must derive the result and receipt from the
    // canonical CPS source. Never trust candidate.result as a receipt.
    const verified = await verifyExternalResult({
      taskId, packetRef:packetRefForMcpTask(taskId), candidate,
      suspension:open.payload.checkpoint, pending:open.payload.pending,
    });
    if (verified?.verified !== true ||
      typeof verified.receipt_ref !== "string" || !verified.receipt_ref ||
      !valid(verified.value))
      throw new Error("verified_cps_result_required");
    const saved = store.transaction(tx => {
      const rows = tx.listTopic(topic(taskId));
      if (rows.some(x => x.payload?.phase === "input_received" &&
        x.payload?.suspension_event_ref === open.event_id))
        return "duplicate";
      if (rows.some(x => ["cancelled","failed","completed"].includes(x.payload?.phase)))
        throw new Error("task_already_terminal");
      const latest = rows.findLast(x => x.payload?.phase === "input_required");
      if (latest?.event_id !== open.event_id)
        throw new Error("suspension_changed");
      return commit(taskId,"input_received",{
        inputResponses:verified.value,
        suspension_event_ref:open.event_id,
        external_receipt_ref:verified.receipt_ref,
        verified_external_result:true,
      },"mcp-verified-input:"+taskId+":"+open.event_id,tx);
    });
    if (!saved.ok)throw new Error("verified_external_result_commit_failed");
    return {ok:true,duplicate:saved.value==="duplicate"};
  }

  // Start a host-input work without requiring a preselected first command.
  // No execution is possible until a specific input is admitted and claimed.
  async function requireInitialHostInput(taskId,auth) {
    if(!verifyHostInput)throw Error("host_input_verifier_unconfigured");
    history(taskId,auth);
    const saved=store.transaction(tx=>{
      const rows=tx.listTopic(topic(taskId));
      if(rows.some(e=>["input_required","claimed","completed","failed","cancelled","cancel_requested"].includes(e.payload?.phase)))
        return "already_started";
      return commit(taskId,"input_required",{inputRequests:{host_turn:{type:"text",prompt:"Await admitted agent work turn"}},
        verified_host_input_required:true,checkpoint:{kind:"work_start"},pending:{kind:"agent_work_turn"}},
        "mcp-initial-host-input:"+taskId,tx);
    });
    if(!saved.ok)throw Error(saved.error||"host_input_start_failed");
    return project(taskId,auth);
  }

  // Host-only continuation input. Distinct from an external effect receipt:
  // this admits the next agent-selected turn, not proof of execution.
  async function acceptHostInput(taskId, auth, candidate, suspensionRef) {
    if (!verifyHostInput) throw new Error("host_input_verifier_unconfigured");
    const {events,created}=history(taskId,auth);
    const open=events.findLast(e=>e.payload?.phase==="input_required");
    if(open?.event_id!==suspensionRef||open.payload.verified_host_input_required!==true)
      throw new Error("host_input_suspension_changed");
    const verified=await verifyHostInput({taskId,auth,created,candidate,
      checkpoint:open.payload.checkpoint,pending:open.payload.pending});
    if(verified?.verified!==true||!valid(verified.value))throw new Error("host_input_not_admitted");
    const digest=hashPayload(verified.value);
    const saved=store.transaction(tx=>{
      const rows=tx.listTopic(topic(taskId));
      const previous=rows.find(e=>e.payload?.phase==="input_received"&&
        e.payload.suspension_event_ref===suspensionRef);
      if(previous){
        if(previous.payload.host_input_hash!==digest)throw new Error("host_input_conflict");
        return "duplicate";
      }
      if(rows.some(e=>["completed","failed","cancelled","cancel_requested"].includes(e.payload?.phase)))
        throw new Error("task_already_terminal");
      if(rows.findLast(e=>e.payload?.phase==="input_required")?.event_id!==suspensionRef)
        throw new Error("host_input_suspension_changed");
      return commit(taskId,"input_received",{inputResponses:verified.value,
        suspension_event_ref:suspensionRef,host_input_hash:digest},
        "mcp-host-input:"+taskId+":"+suspensionRef,tx);
    });
    if(!saved.ok)throw new Error(saved.error||"host_input_commit_failed");
    return {ok:true,duplicate:saved.value==="duplicate"};
  }

  // Host-only reconciliation of a one-stage claimed act after process loss.
  // The verifier reads an independently retained terminal receipt; neither
  // the Task owner nor a supplied result is evidence. No handler is invoked.
  async function reconcileClaimedResult(taskId, auth) {
    if (!verifyClaimedResult) throw Error("claimed_result_verifier_unconfigured");
    const {events,created}=history(taskId,auth);
    if(!auditPacket(taskId).ok)throw Error("task_commitment_unverified");
    if(events.some(e=>["completed","failed","cancelled"].includes(e.payload?.phase)))
      return {ok:true,status:"terminal"};
    const claims=events.filter(e=>e.payload?.phase==="claimed");
    if(claims.length!==1||events.some(e=>e.payload?.phase==="input_required")||
       !events.some(e=>e.payload?.phase==="reconciliation_required"))
      return {ok:false,status:"claimed_stage_not_reconcilable"};
    const claim=claims[0];
    const verified=await verifyClaimedResult({taskId,auth,created,claim});
    if(verified?.verified!==true||typeof verified.receipt_ref!=="string"||
       !verified.receipt_ref||!valid(verified.result))
      return {ok:false,status:"terminal_receipt_not_verified"};
    const outcome=store.transaction(tx=>{
      const rows=tx.listTopic(topic(taskId));
      if(rows.some(e=>["completed","failed","cancelled"].includes(e.payload?.phase)))return "terminal";
      if(rows.some(e=>e.payload?.phase==="input_required")||
         rows.filter(e=>e.payload?.phase==="claimed").length!==1||
         !rows.some(e=>e.event_id===claim.event_id&&e.payload?.phase==="claimed")||
         !rows.some(e=>e.payload?.phase==="reconciliation_required"))throw Error("claimed_stage_changed");
      commit(taskId,"completed",{result:verified.result,
        reconciled_from_receipt:verified.receipt_ref},"mcp-completed:"+taskId,tx);
      return "reconciled";
    });
    if(!outcome.ok)throw Error(outcome.error||"claimed_result_reconciliation_failed");
    return {ok:true,status:outcome.value};
  }

  // Pilot worker: claims each continuation stage once. Never blindly
  // rerun a stage whose effect result is uncertain after a crash.
  async function run(taskId, auth, {hostInput=null}={}) {
    const { created, events } = history(taskId, auth);
    if (events.some(x => ["completed", "failed", "cancelled"].includes(x.payload?.phase)))
      return project(taskId, auth);
    const suspended = events.findLast(x => x.payload?.phase === "input_required");
    const answered = suspended && events.find(x =>
      x.payload?.phase === "input_received" &&
      x.payload?.suspension_event_ref === suspended.event_id);
    if (suspended && !answered) return project(taskId, auth);
    const claim = store.transaction(tx => {
      const rows = tx.listTopic(topic(taskId));
      const currentSuspension=rows.findLast(x=>x.payload?.phase==="input_required");
      const currentAnswer=currentSuspension && rows.find(x=>
        x.payload?.phase==="input_received" &&
        x.payload?.suspension_event_ref===currentSuspension.event_id);
      if (rows.some(x => ["completed","failed","cancelled"].includes(x.payload?.phase)))
        return "already_claimed";
      if (currentSuspension && !currentAnswer) return "waiting_input";
      // A stale invocation cannot claim a later continuation stage. The
      // input used by the handler must be the input claimed under this lock.
      if((currentSuspension?.event_id??null)!==(suspended?.event_id??null)||
         (currentAnswer?.event_id??null)!==(answered?.event_id??null))return "stage_changed";
      if(currentSuspension?.payload?.verified_host_input_required===true&&
         (hostInput?.suspension_ref!==currentSuspension.event_id||
          hostInput?.input_hash!==currentAnswer?.payload?.host_input_hash))return "host_input_not_bound";
      const claimKey=currentAnswer
        ? "mcp-claimed-resume:"+taskId+":"+currentAnswer.event_id
        : "mcp-claimed:"+taskId;
      if (rows.some(x=>x.idempotency_key===claimKey)) return "already_claimed";
      if (!currentAnswer && rows.some(x=>x.payload?.phase==="claimed"))
        return "already_claimed";
      // A cancellation received before dispatch can be honored without
      // executing the handler. For a claimed job it stays an intent.
      if (rows.some(x => x.payload?.phase === "cancel_requested")) {
        const stopped = commit(taskId, "cancelled", {},
          "mcp-cancelled:" + taskId, tx);
        if (!stopped.ok) throw new Error("cannot_cancel");
        return "cancelled";
      }
      // Recheck inside the same transaction as the claim, including direct
      // runner calls that did not pass through the scheduler.
      const temporal=temporalWorkEligibility(created.temporal_window, now());
      if (temporal !== "ready") {
        // Only a host-verified, hash-bound input may reach a trusted
        // reconciliation handler. It must not dispatch the deferred act.
        const reconcile=currentSuspension?.payload?.verified_host_input_required===true &&
          currentAnswer && allowTemporalReconciliation?.({
            temporal, input:currentAnswer.payload.inputResponses
          })===true;
        if(!reconcile)return "temporal_boundary";
      }
      // Source event and work claim share the same journal transaction.
      if (verifyClaimInput && verifyClaimInput({store:tx,created,
          input:currentAnswer?.payload?.inputResponses})!==true)
        return "claim_input_not_available";
      const ev = commit(taskId, "claimed", {
        ...(currentAnswer ? {resume_from_event:currentAnswer.event_id} : {}),
        ...(temporal!=="ready"?{temporal_reconciliation:true}:{}),
      }, claimKey, tx);
      if (!ev.ok) throw new Error("cannot_claim");
      return temporal==="ready"?"claimed":"claimed_for_temporal_reconciliation";
    });
    if (!claim.ok) throw new Error(claim.error);
    if (!["claimed","claimed_for_temporal_reconciliation"].includes(claim.value))
      return project(taskId, auth);
    try {
      // The effective caller was revalidated by the COP dispatcher before
      // this invocation. Pass its identity to adapters that enforce
      // program-level and per-capability permissions; old handlers can
      // ignore the additional contextual argument.
      const result = await handler(created.args, {taskId,auth,
        ...(claim.value==="claimed_for_temporal_reconciliation"?{temporal_reconciliation:true}:{}),
        ...(answered ? {resume:{
          checkpoint:suspended.payload.checkpoint,
          pending:suspended.payload.pending,
          inputResponses:answered.payload.inputResponses,
          receipt_ref:answered.payload.external_receipt_ref||null,
          verified:answered.payload.verified_external_result===true,
        }} : {}),
      });
      if (result?.type === "cop.task.reconciliation/v1" && verifyClaimedResult) {
        // A missing durable result is not a terminal failure. Recovery must
        // inspect the claimed act's receipt, never invoke its handler again.
        recordReconciliationRequired(taskId);
      } else if (result?.type === "cop.task.suspension/v1") {
        if (!valid(result.checkpoint)||!valid(result.pending))
          throw new Error("invalid_program_suspension");
        const stage=events.filter(x=>x.payload?.phase==="input_required").length;
        commit(taskId,"input_required",{
          inputRequests:{external_cps_result:{
            type:"text",prompt:"Await verified external CPS result",
          }},
          verified_external_result_required:true,
          checkpoint:result.checkpoint,
          pending:result.pending,
        },"mcp-input-required:"+taskId+":"+stage);
      } else if (result?.type === "cop.task.host-input/v1") {
        if(!verifyHostInput||!valid(result.checkpoint)||!valid(result.pending))
          throw new Error("invalid_host_input_suspension");
        const stage=events.filter(x=>x.payload?.phase==="input_required").length;
        commit(taskId,"input_required",{inputRequests:{host_turn:{type:"text",prompt:"Await admitted agent work turn"}},
          verified_host_input_required:true,checkpoint:result.checkpoint,pending:result.pending},
          "mcp-input-required:"+taskId+":"+stage);
      } else {
        // A tool-level isError is a completed Task, not failed transport.
        commit(taskId, "completed", { result }, "mcp-completed:" + taskId);
      }
    } catch (error) {
      commit(taskId, "failed",
        { error: { code: -32603, message: error?.message || "worker_failed" } },
        "mcp-failed:" + taskId);
    }
    return project(taskId, auth);
  }

  // Testable native COP continuation: publish input_required without
  // granting any new capabilities or returning raw internal identifiers.
  async function requireInput(taskId, auth, inputRequests) {
    history(taskId, auth);
    if (!valid(inputRequests)) throw new TypeError("inputRequests required");
    commit(taskId, "input_required", { inputRequests }, "mcp-input-required:" + taskId);
    return project(taskId, auth);
  }

  return { toolName, adapter, run, requireInput, createCommissioned, createDelegatedCommissioned,
    acceptVerifiedExternalResult, requireInitialHostInput, acceptHostInput, auditPacket, recordReconciliationRequired, readCompletedDelivery, reconcileClaimedResult, retireExpiredCommission };
}
