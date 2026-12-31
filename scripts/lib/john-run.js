import {projectSiteEditorRole} from './browser-site-adapters.js';
import {
  createCapabilityRegistry,
  createGovernedHarness,
} from "./agent-jhn-whatsapp/governed-harness.js";
import { createOpenAiStepReasoner } from "./agent-jhn-whatsapp/openai-step-reasoner.js";
import { runAgentJohnV2SurfaceTurn, reasoningLoopV2Enabled } from "./agent-jhn-reasoning-loop-v2.js";
import { createHash } from "node:crypto";

// Retain redaction for legacy or injected workspace requests even after pilot retirement.
function redactWorkspaceWriteInput(input = {}) {
  const content = typeof input.content === "string" ? input.content : "";
  return {
    path: typeof input.path === "string" ? input.path : null,
    expected_sha256: typeof input.expected_sha256 === "string" ? input.expected_sha256 : null,
    content_bytes: Buffer.byteLength(content, "utf8"),
    content_sha256: `sha256:${createHash("sha256").update(content).digest("hex")}`,
  };
}

const REQUEST_VERSION = "john.request.v1";
const TERMINAL_EVENTS = new Set([
  "john.run.completed",
  "john.run.failed",
  "john.run.cancelled",
]);

const ALLOWED_HANDLER_KINDS = new Set([
  "mock",
  "capability_once",
  "capability_once_bounded",
  "governed_reasoner",
  "step_reasoner",
  "model",
]);

function nowIso() {
  return new Date().toISOString();
}

function problem(path, message) {
  return { path, message };
}

export function validateJohnRequest(request) {
  const problems = [];
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return [problem("$", "must be an object")];
  }
  const allowed = new Set([
    "version",
    "request_id",
    "principal",
    "mandate",
    "budget",
    "execution_budget",
    "exposure",
    "capability",
    "input",
    "handler",
    "ithaca",
  ]);
  for (const key of Object.keys(request)) {
    if (!allowed.has(key)) problems.push(problem(`$.${key}`, "is not allowed"));
  }
  if (request.version !== REQUEST_VERSION) problems.push(problem("$.version", `must equal ${REQUEST_VERSION}`));
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(String(request.request_id || ""))) {
    problems.push(problem("$.request_id", "must be a non-empty portable identifier"));
  }
  for (const name of ["principal", "budget"]) {
    if (!request[name] || typeof request[name] !== "object" || !String(request[name].id || "").trim()) {
      problems.push(problem(`$.${name}.id`, "is required"));
    }
  }
  const limits = request.execution_budget;
  for (const name of ["max_steps", "max_tool_calls", "max_subagents", "max_elapsed_ms", "max_external_effects"]) {
    if (!Number.isInteger(limits?.[name]) || limits[name] < (name === "max_steps" || name === "max_elapsed_ms" ? 1 : 0)) {
      problems.push(problem(`$.execution_budget.${name}`, "must be a non-negative integer (positive for steps and elapsed time)"));
    }
  }
  if (limits?.max_internal_effects !== undefined
      && (!Number.isInteger(limits.max_internal_effects) || limits.max_internal_effects < 0)) {
    problems.push(problem("$.execution_budget.max_internal_effects", "must be a non-negative integer"));
  }
  if (!request.mandate || typeof request.mandate !== "object" || !String(request.mandate.id || "").trim()) {
    problems.push(problem("$.mandate.id", "is required"));
  }
  if (!request.mandate || !String(request.mandate.version || "").trim()) {
    problems.push(problem("$.mandate.version", "is required"));
  }
  if (!["none", "read_only", "bounded", "consequential"].includes(request.exposure)) {
    problems.push(problem("$.exposure", "must be none, read_only, bounded, or consequential"));
  }
  if (!String(request.capability || "").trim()) problems.push(problem("$.capability", "is required"));
  if (!request.input || typeof request.input !== "object" || !String(request.input.prompt || "").trim()) {
    problems.push(problem("$.input.prompt", "is required"));
  }
  if (!request.handler || typeof request.handler !== "object" || !String(request.handler.id || "").trim()) {
    problems.push(problem("$.handler.id", "is required"));
  } else if (!ALLOWED_HANDLER_KINDS.has(request.handler.kind)) {
    problems.push(problem("$.handler.kind", "must be one of mock, capability_once, capability_once_bounded, governed_reasoner, step_reasoner, model"));
  }
  if (request.ithaca !== undefined) {
    if (typeof request.ithaca !== "object" || request.ithaca === null || Array.isArray(request.ithaca)) {
      problems.push(problem("$.ithaca", "must be an object"));
    } else {
      if (request.ithaca.return_target !== undefined && typeof request.ithaca.return_target !== "string") {
        problems.push(problem("$.ithaca.return_target", "must be a string"));
      }
      if (request.ithaca.description !== undefined && typeof request.ithaca.description !== "string") {
        problems.push(problem("$.ithaca.description", "must be a string"));
      }
    }
  }
  return problems;
}

/**
 * Builds an authoritative COP Cognitive Packet representation from a validated John request.
 */
export function buildCognitivePacketFromJohnRequest(request) {
  const now = nowIso();
  const packetId = `urn:cop:packet:john:${request.request_id}`;
  const ithaca = request.ithaca
    ? {
        description: request.ithaca.description || "Caller standard response target",
        return_target: request.ithaca.return_target || request.principal.id,
        response_channel: request.ithaca.response_channel || "john-cli-stream",
        return_conditions: request.ithaca.return_conditions || ["run.completed"],
      }
    : {
        description: "Caller stream (Ithaca)",
        return_target: request.principal.id,
        response_channel: "john-cli-stream",
        return_conditions: ["run.completed"],
      };

  return {
    packetKind: "cognitive_packet",
    envelope: {
      protocol: "cognitive_packet.v0",
      id: packetId,
      packet_id: packetId,
      createdAt: now,
      status: "dispatched",
      principal_id: request.principal.id,
      mandate_id: request.mandate.id,
      budget_id: request.budget.id,
      exposure: request.exposure,
      capability: request.capability,
      requiredCapability: request.capability,
      intent: request.input.prompt,
      ithaca,
      hops: [
        {
          hop_index: 0,
          node_id: "node:workstation:john-cli",
          instance_id: "john:logical-agent",
          interface: "cli",
          timestamp: now,
          route_reason: "stimulus-admitted-to-cop",
        },
      ],
      residue: [],
    },
    payload: {
      request_id: request.request_id,
      input: request.input,
      capability: request.capability,
      handler: request.handler,
      request,
    },
  };
}

/**
 * Reconstructs the complete Odyssey journey trace from the Cognitive Packet.
 */
export function reconstructJohnOdyssey(packet) {
  if (!packet?.envelope) throw new Error("reconstructJohnOdyssey: invalid packet");
  const env = packet.envelope;
  const hops = env.hops || [];
  const status = env.status || "unknown";
  const departure = hops.length > 0 ? hops[0] : { timestamp: env.createdAt };
  const lastHop = hops.length > 0 ? hops[hops.length - 1] : null;

  return {
    packetId: env.id,
    intent: packet.payload?.input?.prompt || "unspecified",
    ithaca: env.ithaca,
    lifecycle: {
      status,
      isSolved: status === "solved" || status === "returned" || status === "assimilated",
      isReturned: status === "returned" || status === "assimilated",
      isAssimilated: status === "assimilated",
    },
    journey: {
      departureTimestamp: departure.timestamp,
      returnTimestamp: status === "returned" || status === "assimilated" ? lastHop?.timestamp : null,
      hopsCount: hops.length,
      hopsChain: hops.map((h) => ({
        hopIndex: h.hop_index,
        node: h.node_id,
        instance: h.instance_id,
        reason: h.route_reason,
        timestamp: h.timestamp,
      })),
    },
    yield: packet.yield || null,
    residue: env.residue || [],
  };
}

function event(request, sequence, type, data = {}) {
  return {
    version: "john.event.v1",
    event_id: `${request.request_id}:${sequence}`,
    sequence,
    run_id: request.request_id,
    type,
    principal_id: request.principal.id,
    mandate: request.mandate,
    budget_id: request.budget.id,
    exposure: request.exposure,
    data,
  };
}

/**
 * Executes the John request through the COP Cognitive Packet roundtrip and returns canonical events.
 */
export async function runJohnRequest(request, options = {}) {
  const problems = validateJohnRequest(request);
  if (problems.length) {
    return [
      {
        version: "john.event.v1",
        event_id: "invalid:1",
        sequence: 1,
        run_id: String(request?.request_id || "invalid"),
        type: "john.run.failed",
        data: { code: "invalid_request", problems, terminal: true },
      },
    ];
  }

  const packet = buildCognitivePacketFromJohnRequest(request);
  const reasoningLoopV2 = reasoningLoopV2Enabled(options.env || process.env, options);
  const ithaca = packet.envelope.ithaca;
  const startTime = Date.now();
  const events = [];
  let seq = 1;

  // Event 1: started
  events.push(
    event(request, seq++, "john.run.started", {
      mode: "headless",
      handler_mode: request.handler.kind,
      execution_budget: request.execution_budget,
      ithaca,
    })
  );
  if (reasoningLoopV2) {
    const preflight = await runAgentJohnV2SurfaceTurn({
      text: request.input.prompt,
      surface: "agent-john",
      enabled: true,
      env: options.env || process.env,
      mandate: request.mandate,
      // John continues with its native governed harness below. This no-op
      // legacy turn makes the shared required-event preflight observable here.
      legacyTurn: async () => ({ ok: true }),
    });
    events.push(event(request, seq++, "john.reasoning_loop.preflight", {
      protocol: preflight.reasoning?.protocol || null,
      fallback: preflight.fallback,
      dispatched: preflight.reasoning?.preflight?.dispatched || [],
    }));
  }

  // Event 2: packet admitted under COP rules
  events.push(
    event(request, seq++, "john.packet.admitted", {
      admission_mode: "cop_admitted",
      packet_id: packet.envelope.id,
      consequential_effects: request.exposure === "consequential",
      reserved_limits: {
        max_steps: request.execution_budget.max_steps,
        max_tool_calls: request.execution_budget.max_tool_calls,
        max_subagents: request.execution_budget.max_subagents,
        max_external_effects: request.execution_budget.max_external_effects,
        max_internal_effects: request.execution_budget.max_internal_effects || 0,
      },
      ithaca,
      note: "Admitted under COP boundary rules as an authoritative Cognitive Packet.",
    })
  );

  // Event 3: capability resolved
  events.push(
    event(request, seq++, "john.capability.resolved", {
      capability: request.capability,
      provider: request.handler.id,
    })
  );

  // Event 4: handler started
  events.push(
    event(request, seq++, "john.handler.started", {
      handler: request.handler,
      hop_index: 1,
    })
  );

  // Hop 1: Execution at the handler
  const handlerStartTime = nowIso();
  packet.envelope.hops.push({
    hop_index: 1,
    node_id: `node:handler:${request.handler.kind}`,
    instance_id: request.handler.id,
    interface: "in-process",
    timestamp: handlerStartTime,
    route_reason: "capability-execution",
  });

  let outputText = "";
  let observedSteps = 1;
  let capabilityCallsCount = 0;
  let costUnits = 0;
  let executionSuccess = true;
  let failureReason = null;
  let harnessResult = null;

  if (request.handler.kind === "mock") {
    outputText = `Mock handler received: ${request.input.prompt}`;
    events.push(event(request, seq++, "john.assistant.delta", { delta: outputText }));
  } else if (
    request.handler.kind === "capability_once" ||
    request.handler.kind === "capability_once_bounded" ||
    request.handler.kind === "governed_reasoner" ||
    request.handler.kind === "step_reasoner" ||
    request.handler.kind === "model"
  ) {
    const registry = options.registry || createCapabilityRegistry(options.capabilities || []);
    let reasoner = options.reasoner;
    let admittedDeterministicAct = false;

    if (!reasoner) {
      if (request.handler.kind === "capability_once" || request.handler.kind === "capability_once_bounded") {
        const selected = registry.get(request.capability);
        // A deterministic bounded call consumes an admission already granted
        // by the trusted server-side COP route, not a permission from the
        // request or the registry. The selected capability's contract defines
        // the effect class; its name is not an authority policy.
        const bounded = request.handler.kind === "capability_once_bounded";
        const approved = bounded && selected?.risk === "internal_recoverable"
          && options.approvedBoundedOnceCapability === selected.name
          && options.allowedCapabilities?.includes(selected.name)
          && request.handler.allowed_capabilities?.length === 1
          && request.handler.allowed_capabilities[0] === selected.name
          && request.exposure === "bounded"
          && request.execution_budget.max_tool_calls === 1
          && request.execution_budget.max_internal_effects === 1
          && request.execution_budget.max_external_effects === 0
          && request.execution_budget.max_subagents === 0
          && options.maxInternalEffects >= 1;
        if (!selected || (bounded ? !approved : selected.risk !== "read_only")) {
          // An absent capability means the *server-side* registry did not
          // expose it to this caller (often due to missing authentication).
          // Do not confuse that with a known capability whose risk forbids
          // execution by the deterministic read-only handler.
          const reason = !selected
            ? "read_only_capability_unavailable"
            : bounded ? "canonical_bounded_capability_required" : "read_only_capability_required";
          reasoner = { nextStep: async () => ({ kind: "stop", reason }) };
        } else {
          admittedDeterministicAct = approved;
          reasoner = { nextStep: async (state) => {
            const prior = state.observations.find(item => item.type === "capability_result" && item.capability === selected.name);
            const denied = state.observations.find(item => item.type === "capability_denied" && item.capability === selected.name);
            if (denied) return { kind: "stop", reason: "capability_denied" };
            if (prior) return prior.ok
              ? { kind: "answer", answer: JSON.stringify(prior.value ?? {}) }
              : { kind: "stop", reason: "capability_failed" };
            return { kind: "capability_call", capability: selected.name, input: request.input.arguments || {} };
          } };
        }
      } else if (request.handler.id === "openai.step_reasoner" || request.handler.kind === "model") {
        const apiKey = options.apiKey || options.env?.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
        if (!apiKey) {
          throw new Error("API key is required for OpenAI step reasoner handler");
        }
        reasoner = createOpenAiStepReasoner({
          apiKey,
          model: request.handler.model || request.handler.options?.model || "gpt-5.6-terra",
          fetch: options.fetch,
          timeoutMs: request.execution_budget.max_elapsed_ms,
        });
      } else {
        reasoner = {
          nextStep: async () => ({
            kind: "stop",
            reason: "reasoner_not_configured",
          }),
        };
      }
    }

    const harness = createGovernedHarness({
      registry,
      reasoner,
      reviewer: options.reviewer,
      requiredEventHandlers: options.requiredEventHandlers,
      // For a trusted, already-admitted exact Act, the descriptive prompt
      // labels the operation; it is not a new cognitive task. The lexical
      // reasoning policy must not interpret that label as an orientation
      // request. Explicit required-event policies still apply. Admission,
      // argument validation, effect limits and accounting are unchanged.
      requiredEvents: options.requiredEvents ?? (admittedDeterministicAct ? false : undefined),
      clock: options.clock || Date.now,
    });

    const serverAllowedCaps = Array.isArray(options.allowedCapabilities) ? new Set(options.allowedCapabilities) : null;
    const requestedCaps = request.handler.allowed_capabilities || options.allowedCapabilities || [];
    const allowedCaps = serverAllowedCaps
      ? requestedCaps.filter((name) => serverAllowedCaps.has(name))
      : requestedCaps;
    const confirmedCaps = request.handler.confirmed_capabilities || options.confirmedCapabilities || [];

    const authorization = {
      allowedCapabilities: allowedCaps,
      confirmedCapabilities: confirmedCaps,
    };

    const limits = {
      maxSteps: request.execution_budget.max_steps,
      maxCapabilityCalls: request.execution_budget.max_tool_calls,
      maxExternalEffects: request.execution_budget.max_external_effects,
      maxElapsedMs: request.execution_budget.max_elapsed_ms,
      maxInternalEffects: Math.min(
        request.execution_budget.max_internal_effects ?? 0,
        options.maxInternalEffects ?? 0,
      ),
    };

    try {
      harnessResult = await harness.run(
        { text: request.input.prompt, input: request.input },
        authorization,
        limits
      );

      observedSteps = harnessResult.stepCount || 1;
      capabilityCallsCount = harnessResult.capabilityCalls || 0;
      costUnits = harnessResult.costUnits || 0;

      if (Array.isArray(harnessResult.steps)) {
        for (const stepEntry of harnessResult.steps) {
          const step = stepEntry.step;
          const result = stepEntry.result;
          // A read-only probe selected at the pre-answer gate executes via
          // exactly the same governedInvokeCapability path as an explicit
          // capability_call. Preserve its real tool request + receipt in the
          // canonical John trace; never silently count a side-channel call.
          if(step?.kind==="answer"&&step.next_action){
            const capability=step.next_action.capability;
            if(result?.status==="deferred"||result?.status==="failed"){
              events.push(event(request,seq++,"john.tool.requested",{
                step_id:step.step_id,capability,input:step.next_action.input,
                source:"pre_answer_gate",
              }));
              events.push(event(request,seq++,
                result.status==="deferred"?"john.tool.receipt":"john.tool.rejected",{
                  step_id:step.step_id,capability,
                  source:"pre_answer_gate",
                  status:result.status==="deferred"?"completed":"failed",
                  elapsed_ms:result.elapsed_ms,
                  reason:result.observation?.reason||null,
              }));
            }
          }
          if (step?.kind === "capability_call") {
            events.push(
              event(request, seq++, "john.tool.requested", {
                step_id: step.step_id,
                capability: step.capability,
                input: step.capability === "workspace.write" ? redactWorkspaceWriteInput(step.input)
                  : step.capability === "browser.form.fill"
                    ? {tab_id:step.input?.tab_id,
                       ...(step.input?.element_target?{element_target:step.input.element_target}:{field_index:step.input?.field_index}),
                       ...projectSiteEditorRole(step.input?.element_target?.frame_id==='top'?step.input?.expected_url:step.input?.expected_frame_origin,step.input?.semantic_role),
                       expected_origin:"[redacted]",text:"[redacted]",text_length:String(step.input?.text||"").length}
                    : step.capability === "browser.form.upload"
                      ? {tab_id:step.input?.tab_id,file_index:step.input?.file_index,
                         expected_origin:"[redacted]",file_path:"[redacted]"}
                      : step.input,
              })
            );
            if (result?.status === "completed") {
              events.push(
                event(request, seq++, "john.tool.receipt", {
                  step_id: step.step_id,
                  capability: step.capability,
                  status: step.capability === "workspace.write"
                    && result.observation?.accounting_complete !== true
                    ? "effect_unaccounted"
                    : "completed",
                  elapsed_ms: result.elapsed_ms,
                  authorization_id: result.observation?.authorization_id || null,
                  accounting_complete: result.observation?.accounting_complete ?? null,
                  effect_receipt: result.observation?.effect_receipt || null,
                  cop_spend: result.observation?.cop_spend || null,
                })
              );
            } else if (result?.status === "denied") {
              events.push(
                event(request, seq++, "john.tool.rejected", {
                  step_id: step.step_id,
                  capability: step.capability,
                  status: "denied",
                  reason: result.observation?.reason,
                })
              );
            }
          }
        }
      }

      const unaccountedWorkspaceEffect = (harnessResult.steps || []).some((entry) =>
        entry.step?.capability === "workspace.write"
          && entry.result?.status === "completed"
          && entry.result?.observation?.accounting_complete !== true);
      if (unaccountedWorkspaceEffect) {
        executionSuccess = false;
        failureReason = "cop_accounting_incomplete";
        outputText = "Workspace effect executed but its COP accounting receipt is incomplete.";
      } else if (harnessResult.ok) {
        outputText = harnessResult.answer || "";
        events.push(event(request, seq++, "john.assistant.delta", { delta: outputText }));
      } else if (harnessResult.stopReason === "clarification_required") {
        outputText = `Clarification requested: ${harnessResult.question}`;
        events.push(event(request, seq++, "john.assistant.delta", { delta: outputText }));
      } else {
        executionSuccess = false;
        failureReason = harnessResult.stopReason || "harness_stopped";
        outputText = `Harness stopped: ${failureReason}`;
      }
    } catch (err) {
      executionSuccess = false;
      failureReason = err.message;
      outputText = `Execution error: ${err.message}`;
    }
  }

  const packetYield = {
    semantic_yield: outputText,
    operational_yield: {
      observed_steps: observedSteps,
      capability_calls: capabilityCallsCount,
      external_effects: harnessResult?.externalEffects || 0,
      cost_units: costUnits,
      elapsed_ms: Math.max(1, Date.now() - startTime),
      handler_id: request.handler.id,
      stop_reason: harnessResult?.stopReason || (executionSuccess ? "completed" : failureReason),
    },
    produced_at: nowIso(),
    produced_by: request.handler.id,
  };
  packet.yield = packetYield;
  packet.envelope.status = executionSuccess ? "solved" : "failed";
  const handlerFailure = Array.isArray(harnessResult?.steps)
    ? [...harnessResult.steps].reverse().find((entry) => entry?.result?.status === "failed" && (entry.result.error_name || entry.result.error_code))?.result
    : null;

  // Hop 2: Return to Ithaca
  const returnTime = nowIso();
  packet.envelope.hops.push({
    hop_index: 2,
    node_id: "ithaca-node",
    instance_id: ithaca.return_target || "caller",
    interface: "cli-return",
    timestamp: returnTime,
    route_reason: "yield-returned-to-ithaca",
  });
  if (executionSuccess) {
    packet.envelope.status = "returned";
  }

  const odyssey = reconstructJohnOdyssey(packet);

  // Event 6: Accounting settled
  events.push(
    event(request, seq++, "john.accounting.settled", {
      settlement_mode: "exact",
      provider_cost: costUnits,
      external_effects: harnessResult?.externalEffects || 0,
      internal_effects: harnessResult?.internalEffects || 0,
      observed_steps: observedSteps,
      tool_calls_count: capabilityCallsCount,
      hops_count: packet.envelope.hops.length,
      ithaca_returned: executionSuccess,
    })
  );

  // Event 7: Terminal completion or failure
  if (executionSuccess) {
    events.push(
      event(request, seq++, "john.run.completed", {
        terminal: true,
        result: {
          text: outputText,
          handler: request.handler.id,
          packet_id: packet.envelope.id,
          status: packet.envelope.status,
          yield: packetYield,
          odyssey,
        },
      })
    );
  } else {
    events.push(
      event(request, seq++, "john.run.failed", {
        terminal: true,
        data: {
          code: failureReason || "execution_failed",
          text: outputText,
          packet_id: packet.envelope.id,
          status: packet.envelope.status,
          yield: packetYield,
          handler_error: handlerFailure
            ? { name: handlerFailure.error_name || null, code: handlerFailure.error_code || null }
            : null,
          odyssey,
        },
      })
    );
  }

  return events;
}

export function isTerminalEvent(item) {
  return Boolean(item?.data?.terminal || item?.result) && TERMINAL_EVENTS.has(item.type);
}

export function renderJohnEventHuman(item) {
  if (item.type === "john.assistant.delta") return item.data?.delta || "";
  if (item.type === "john.run.started") {
    const budget = item.data?.execution_budget;
    return `🚀 [Run Started]: req=${item.run_id} | budget=${budget?.max_steps || "?"} steps | exposure=${item.exposure} | ithaca=${item.data?.ithaca?.return_target || "caller"}`;
  }
  if (item.type === "john.packet.admitted") {
    return `📦 [Packet Admitted]: id=${item.data?.packet_id} (COP authoritative)`;
  }
  if (item.type === "john.capability.resolved") {
    return `🎯 [Capability Resolved]: ${item.data?.capability} -> provider=${item.data?.provider}`;
  }
  if (item.type === "john.handler.started") {
    return `⚙️  [Handler Started]: ${item.data?.handler?.id} (hop #${item.data?.hop_index})`;
  }
  if (item.type === "john.tool.requested") {
    return `🔧 [Tool Requested]: ${item.data?.capability} input=${JSON.stringify(item.data?.input)}`;
  }
  if (item.type === "john.tool.receipt") {
    return `📥 [Tool Receipt]: ${item.data?.capability} status=${item.data?.status} cost=${item.data?.costUnits || 0} units`;
  }
  if (item.type === "john.accounting.settled") {
    return `📊 [Accounting Settled]: ${item.data?.observed_steps} steps | ${item.data?.tool_calls_count || 0} tools | cost=${item.data?.provider_cost || 0} units | ithaca_returned=${item.data?.ithaca_returned}`;
  }
  if (item.type === "john.run.completed") {
    return `✨ [Run Completed]: status=${item.data?.result?.status || "returned"}`;
  }
  if (item.type === "john.run.failed") {
    return `❌ [Run Failed]: code=${item.data?.data?.code || item.data?.code || "execution_failed"}`;
  }
  if (isTerminalEvent(item)) return `[${item.type}]`;
  return `[${item.type}] ${JSON.stringify(item.data)}`;
}

export { REQUEST_VERSION, TERMINAL_EVENTS };

