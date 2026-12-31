#!/usr/bin/env node
/**
 * Minimal continuation-backed ACP server (inseme#107, part of the
 * "Super ACP" umbrella, inseme#112).
 *
 * Speaks ACP (initialize / session/new / session/prompt) over stdio
 * JSON-RPC, exactly like codex-acp / claude-agent-acp / opencode acp --
 * but instead of calling a vendor LLM SDK, resolves session/prompt by
 * emitting a cogentia.continuation.v2 object and polling until any
 * eligible resolver (human or AI) returns the result through the
 * applicable Cogentia continuation contract. The original CLI experiment
 * does not establish authority to resolve modern governed work; see the
 * current integration checkpoints in inseme#111 and cogentia#305.
 *
 * inseme#108: emits session/update progress notifications while waiting
 * on a continuation. CONTINUATION_ACP_STREAM=0 or session/new or
 * session/load _meta.noStreaming suppresses optional progress only.
 * The work identity and final answer notifications remain mandatory for the ACP client
 * (inseme#107, September 26–27 correction). Progress does not itself
 * provide durable client resumption (inseme#112, cogentia#336).
 *
 * inseme#109: structured, named error taxonomy (CONTINUATION_ERROR_INFO)
 * instead of generic messages -- paired with router.js's classifyAcpError
 * on the Magistral side (inseme#105).
 *
 * inseme#110: capability surface honestly declared as the union of what
 * Codex/Claude/OpenCode's ACP surfaces were empirically observed to
 * support, implementing session/load (resume-by-continuation-id),
 * session/list, session/close, and embedded-context/image passthrough
 * into the continuation. Declines (omits) capabilities it cannot honor
 * (fork, delete, additionalDirectories, any MCP serving) rather than
 * falsely advertising them.
 *
 * Current residual multi-resolver qualification: inseme#111, #112 and
 * cogentia#305. The September static declaration is not evidence that
 * every actual resolver can process every declared modality.
 * Documentary reconciliation: cogentia#400.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cogentiaScript = path.join(root, "scripts", "cogentia.js");

const POLL_INTERVAL_MS = boundedNumber(process.env.CONTINUATION_ACP_POLL_MS, 3_000, 500, 60_000);
const WAIT_TIMEOUT_MS = boundedNumber(process.env.CONTINUATION_ACP_TIMEOUT_MS, 15 * 60_000, 5_000, 24 * 60 * 60_000);
const CONTINUATION_KIND = process.env.CONTINUATION_ACP_KIND || "guide_answer_judgment";

const sessions = new Map(); // sessionId -> { cwd, streaming }
const STREAM_DEFAULT = String(process.env.CONTINUATION_ACP_STREAM || "1") !== "0";

// inseme#109: named, exhaustive failure modes for this node, each paired
// with a human-readable template. Every thrown acpError() below uses one
// of these -- never a bare "acp_request_failed"/"Internal error" with no
// discriminant, which is exactly the failure mode that cost an entire
// investigation session (operium#45) to decode by hand.
export const CONTINUATION_ERROR_INFO = Object.freeze({
  SUBSYSTEM_ERROR: "subsystem_error", // cogentia.js's own continuation store errored/returned nothing
  CANCELLED: "cancelled", // a resolver explicitly cancelled the continuation
  RESOLUTION_TIMEOUT: "resolution_timeout", // nobody resolved it within WAIT_TIMEOUT_MS
  MALFORMED_RESOLUTION: "malformed_resolution", // resolved, but no usable answer/decision/reason
  EMISSION_FAILED: "emission_failed", // cogentia continuation emit itself did not return an id
  INVALID_SESSION: "invalid_session", // session/prompt referenced an unknown sessionId
  EMPTY_PROMPT: "empty_prompt", // session/prompt carried no text content block
});

function runCogentia(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cogentiaScript, ...args, "--json"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`cogentia ${args[0]} exited ${code}: ${stderr.trim()}`));
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`cogentia ${args[0]} produced non-JSON output: ${stdout.slice(0, 500)}`));
      }
    });
    child.on("error", reject);
  });
}

function extractPromptText(prompt) {
  if (!Array.isArray(prompt)) return "";
  return prompt
    .filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n")
    .trim();
}

// inseme#110: honor promptCapabilities.embeddedContext/image by actually
// carrying non-text blocks through to the continuation's context field,
// rather than silently dropping them the way a capability that's
// declared-but-unimplemented would. Whether the *resolver* can act on an
// image is the resolver's own capability, not this node's -- see
// inseme#111 for matching resolvers to what a continuation actually needs.
function extractEmbeddedContext(prompt) {
  if (!Array.isArray(prompt)) return null;
  const resources = prompt.filter((block) => block?.type === "resource" || block?.type === "resource_link");
  const images = prompt.filter((block) => block?.type === "image");
  if (resources.length === 0 && images.length === 0) return null;
  return { resources, images };
}

async function waitForResolution(sessionId, continuationId, streaming) {
  const startedAt = Date.now();
  const deadline = startedAt + WAIT_TIMEOUT_MS;
  // The committed work identity is a correlation receipt, not optional progress.
  // A client losing this transport can reattach via session/load, even in
  // noStreaming mode. This does not claim delivery or grant resolver authority.
  notifyStatus(sessionId, { continuationId, elapsedS: 0, status: "waiting" });
  if (streaming) {
    notifyProgress(sessionId, `Waiting on continuation ${continuationId} -- resolve it with:\n` +
      `  cogentia continuation resolve ${continuationId} <result.json>`);
  }
  while (Date.now() < deadline) {
    const inspected = await runCogentia(["continuation", "inspect", continuationId]);
    const continuation = inspected.continuation;
    if (!continuation) {
      throw acpError(-32603, "Internal error: continuation lookup failed", {
        continuationErrorInfo: CONTINUATION_ERROR_INFO.SUBSYSTEM_ERROR,
        continuationId,
      });
    }
    if (continuation.status === "resolved") {
      if (streaming) notifyProgress(sessionId, `Continuation ${continuationId} resolved.`);
      return continuation;
    }
    if (continuation.status === "cancelled") {
      if (streaming) notifyProgress(sessionId, `Continuation ${continuationId} was cancelled.`);
      throw acpError(-32603, "Continuation was cancelled before resolution", {
        continuationErrorInfo: CONTINUATION_ERROR_INFO.CANCELLED,
        continuationId,
        reason: continuation.resolution?.reason || "(no reason given)",
      });
    }
    if (streaming) {
      const elapsedS = Math.round((Date.now() - startedAt) / 1000);
      notifyStatus(sessionId, { continuationId, elapsedS, status: "waiting" });
    }
    await sleep(POLL_INTERVAL_MS);
  }
  if (streaming) notifyProgress(sessionId, `Continuation ${continuationId} timed out unresolved.`);
  // Observe the same registry through the existing CLI context. The
  // diagnostic is additive: a local declaration is not proof of availability,
  // and a failed observation must never be reported as absence of a resolver.
  let resolverDiagnostic = {status:"registry_observation_unavailable"};
  try {
    const observed = await runCogentia(["continuation", "inspect", continuationId, "--resolver-diagnostic"]);
    if (observed.continuation?.status === "resolved") return observed.continuation;
    if (observed.continuation?.status === "cancelled") throw acpError(-32603, "Continuation was cancelled before resolution", {
      continuationErrorInfo: CONTINUATION_ERROR_INFO.CANCELLED, continuationId,
      reason: observed.continuation.resolution?.reason || "(no reason given)" });
    if (observed.resolver_diagnostic) resolverDiagnostic = observed.resolver_diagnostic;
  } catch (error) {
    if (error.acpCode) throw error;
  }
  throw acpError(-32603, "Timed out waiting for a resolver to answer the continuation", {
    continuationErrorInfo: CONTINUATION_ERROR_INFO.RESOLUTION_TIMEOUT,
    resolverDiagnostic,
    continuationId,
    waitedMs: WAIT_TIMEOUT_MS,
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function acpError(code, message, data) {
  const err = new Error(message);
  err.acpCode = code;
  err.acpData = data;
  return err;
}

function boundedNumber(value, fallback, min, max) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(min, Math.min(max, numeric)) : fallback;
}

// --- JSON-RPC stdio transport ---

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (!line) continue;
    handleLine(line);
  }
});

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

// Notifications carry no id, per JSON-RPC 2.0 -- a client that doesn't
// consume session/update simply ignores lines it doesn't expect, so these
// are safe to always send; the "basic Q&A fallback" is controlled by the
// streaming flag itself (session-level, decided at session/new time), not
// by clients silently dropping them.
function notify(method, params) {
  send({ jsonrpc: "2.0", method, params });
}

// The actual answer -- accumulated verbatim by callers like
// acp-executor.js (`text += extractText(update)` for every non-reasoning
// agent_message_chunk). Use ONLY for the final resolved answer, never for
// progress notes -- see notifyProgress for those.
function notifyMessage(sessionId, text) {
  notify("session/update", {
    sessionId,
    update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
  });
}

// Progress/status notes (inseme#108). Uses the "thought" sessionUpdate
// kind specifically because acp-executor.js's isReasoningUpdate()
// excludes anything matching /reasoning|thought/i from its accumulated
// answer text -- found live on fracta2 after the first fix (progress
// notes and the real answer were both landing in the same accumulated
// buffer, corrupting it) -- so these must never share notifyMessage's
// "agent_message_chunk" kind with the real answer.
function notifyProgress(sessionId, text) {
  notify("session/update", {
    sessionId,
    update: { sessionUpdate: "agent_thought_chunk", content: { type: "text", text } },
  });
}

function notifyStatus(sessionId, meta) {
  notify("session/update", {
    sessionId,
    update: { sessionUpdate: "session_info_update", _meta: { continuation: meta } },
  });
}

async function handleLine(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = message;
  try {
    const result = await dispatch(method, params);
    if (id !== undefined) send({ jsonrpc: "2.0", id, result });
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: "2.0",
        id,
        error: {
          code: err.acpCode || -32603,
          message: err.message || "Internal error",
          data: err.acpData || undefined,
        },
      });
    }
  }
}

async function dispatch(method, params) {
  switch (method) {
    case "initialize":
      // inseme#110: capability union of Codex/Claude/OpenCode's observed
      // ACP surfaces (see the issue's Traces for the raw probes), decided
      // field by field for what this node can actually honor -- never
      // claiming a capability it would then fail on. Declined fields
      // (fork, delete, additionalDirectories, mcpCapabilities.*, auth)
      // are omitted rather than falsely advertised; loadSession/resume,
      // list, and close ARE implemented below via session/load,
      // session/list, session/close.
      return {
        protocolVersion: 1,
        agentInfo: { name: "cogentia-continuation-acp", title: "Cogentia Continuation (Super ACP, minimal)", version: "0.1.0" },
        agentCapabilities: {
          loadSession: true,
          promptCapabilities: { embeddedContext: true, image: true },
          sessionCapabilities: { resume: {}, list: {}, close: {} },
          mcpCapabilities: { acp: false, http: false, sse: false },
        },
        // This adapter manages no per-request ACP authentication method.
        // Eligibility and authority to return a governed result belong to
        // the applicable Cogentia contract, not to filesystem access alone.
        authMethods: [],
      };
    case "session/new": {
      const sessionId = `ctnacp_${randomUUID()}`;
      // "vraiment tres degrades" opt-out: suppress optional progress via
      // _meta.noStreaming; the final answer notification is still required.
      // Progress defaults on, configurable per process or session.
      const streaming = params?._meta?.noStreaming ? false : STREAM_DEFAULT;
      sessions.set(sessionId, { cwd: params?.cwd || root, streaming, resumeContinuationId: null });
      return { sessionId };
    }
    case "session/load": {
      // inseme#110: sessionCapabilities.resume reinterpreted in
      // continuation terms -- "resume" means "reattach to a still-active
      // continuation by id" rather than replaying a vendor model's chat
      // history (which doesn't exist here).
      const { sessionId, continuationId } = params || {};
      if (!continuationId) {
        throw acpError(-32602, "session/load requires a continuationId", {
          continuationErrorInfo: CONTINUATION_ERROR_INFO.INVALID_SESSION,
        });
      }
      const newSessionId = sessionId || `ctnacp_${randomUUID()}`;
      const streaming = params?._meta?.noStreaming ? false : STREAM_DEFAULT;
      sessions.set(newSessionId, { cwd: params?.cwd || root, streaming, resumeContinuationId: continuationId });
      return { sessionId: newSessionId };
    }
    case "session/list":
      return {
        sessions: Array.from(sessions.entries()).map(([sessionId, s]) => ({
          sessionId,
          resumeContinuationId: s.resumeContinuationId || null,
        })),
      };
    case "session/close": {
      const { sessionId } = params || {};
      const existed = sessions.delete(sessionId);
      return { sessionId, closed: existed };
    }
    case "session/prompt": {
      const { sessionId, prompt } = params || {};
      // inseme#111 (low-cost slice): let a client declare a need (e.g.
      // "web_search") on the prompt itself; forwarded as a hint on the
      // emitted continuation. No resolver registry/matching yet -- this
      // only makes an implicit need explicit for whoever resolves it.
      const requiredCapabilities = Array.isArray(params?._meta?.requiredCapabilities)
        ? params._meta.requiredCapabilities.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim())
        : [];
      const session = sessions.get(sessionId);
      if (!session) {
        throw acpError(-32602, "Unknown sessionId", { continuationErrorInfo: CONTINUATION_ERROR_INFO.INVALID_SESSION });
      }
      const question = extractPromptText(prompt);
      if (!question && !session.resumeContinuationId) {
        throw acpError(-32602, "session/prompt requires at least one text content block", {
          continuationErrorInfo: CONTINUATION_ERROR_INFO.EMPTY_PROMPT,
        });
      }
      let continuationId = session.resumeContinuationId;
      if (!continuationId) {
        const embedded = extractEmbeddedContext(prompt);
        const emitArgs = [
          "continuation", "emit",
          "--kind", CONTINUATION_KIND,
          "--title", `Super ACP: ${question.slice(0, 80)}`,
          "--question", question,
        ];
        if (embedded) emitArgs.push("--context-json", JSON.stringify(embedded));
        if (requiredCapabilities.length) emitArgs.push("--required-capabilities", requiredCapabilities.join(","));
        const emitted = await runCogentia(emitArgs);
        continuationId = emitted.continuation?.continuation_id;
        if (!continuationId) {
          throw acpError(-32603, "Failed to emit continuation", { continuationErrorInfo: CONTINUATION_ERROR_INFO.EMISSION_FAILED });
        }
      }
      const resolved = await waitForResolution(sessionId, continuationId, session.streaming);
      const answer =
        resolved.resolution?.payload?.answer ||
        resolved.resolution?.reason ||
        resolved.resolution?.decision ||
        "";
      if (!answer) {
        throw acpError(-32603, "Continuation resolved without a usable answer", {
          continuationErrorInfo: CONTINUATION_ERROR_INFO.MALFORMED_RESOLUTION,
          continuationId,
          resolution: resolved.resolution,
        });
      }
      // Critical, found live on fracta2: acp-executor.js does NOT read the
      // final session/prompt response's own return value for the answer
      // text -- it accumulates `text` exclusively from session/update
      // agent_message_chunk notifications received during the call (see
      // acp-executor.js: `text += extractText(update)`), matching how
      // Codex/Claude/OpenCode actually stream their responses. A resolved
      // continuation's answer MUST be delivered as a notification before
      // returning, or the caller sees an empty completion regardless of
      // what this RPC response itself contains. This is unconditional
      // (unlike the optional progress heartbeats from inseme#108) --
      // it's the actual payload, not a progress update.
      notifyMessage(sessionId, answer);
      return { stopReason: "end_turn", _meta: { continuationId } };
    }
    default:
      throw acpError(-32601, `Method not found: ${method}`);
  }
}
