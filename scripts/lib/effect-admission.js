/**
 * Effect admission references for existing #171 adapters.
 * The applicable mandate supplies authority; a stored effect reference binds
 * the exact dispatch and its receipt. Reserved acts retain their approval path.
 * Shared validator for host routing, Cogentia action routes, and adapters.
 * Tool availability is never treated as authority. Utterances never mint a admission.
 */
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { stableSerialize } from "./cop-proposal-digest.js";
export { stableSerialize } from "./cop-proposal-digest.js";
import {
  getEffectAdmissionStore,
  setEffectAdmissionStore,
  createMemoryAdmissionStore,
} from "./effect-admission-store.js";
import { asDecisionAdmission, asExposeContinuation, isSuccessfulEffectReceipt } from "./effect-admission-packets.js";
import { maybeRecordCopEffectSpend } from "./cop-surface-accounting.js";

export const ADMISSION_KIND = "cogentia.effect_admission/v1";
export { getEffectAdmissionStore, setEffectAdmissionStore, createMemoryAdmissionStore };

/**
 * Canonical payload builder for host.fs.write side effects (Cogentia #192 Finding A).
 * Binds:
 * - capability ("host.fs.write")
 * - target node identifier
 * - normalized canonical path
 * - write mode (e.g. "write" / "append")
 * - content_sha256 (cryptographic digest of file content)
 * - content_bytes (exact byte count)
 * - material write options
 */
export function buildHostFsWritePayload({
  path: filePath,
  content,
  mode = "write",
  target = "node:local",
  options = {},
} = {}) {
  const contentStr = typeof content === "string" ? content : String(content ?? "");
  const content_sha256 = `sha256:${createHash("sha256").update(contentStr).digest("hex")}`;
  const content_bytes = Buffer.byteLength(contentStr, "utf8");
  const normalizedPath = filePath ? path.resolve(filePath).replace(/\\/g, "/") : "";
  const targetNode = typeof target === "string" ? target : target?.node || "node:local";
  const payload = {
    capability: "host.fs.write",
    target: targetNode,
    path: normalizedPath,
    mode: mode || "write",
    content_sha256,
    content_bytes,
  };
  if (options && typeof options === "object" && Object.keys(options).length > 0) {
    payload.options = options;
  }
  return payload;
}

/**
 * Generic canonical effect payload builder.
 */
export function buildEffectPayload(capability, args = {}, { target = "node:local", provider = null } = {}) {
  if (capability === "host.fs.write") {
    return buildHostFsWritePayload({
      path: args.path,
      content: args.content,
      mode: args.mode,
      target,
      options: args.options,
    });
  }
  if (capability === "host.process.run") {
    return {
      capability: "host.process.run",
      target: typeof target === "string" ? target : target?.node || "node:local",
      command: args.command || "",
      args: args.args || [],
      timeout_ms: args.timeout_ms ?? null,
      execution_mode: args.execution_mode ?? "normal",
      provider: provider || null,
    };
  }
  return {
    capability,
    target: typeof target === "string" ? target : target?.node || "node:local",
    path: args.path ? path.resolve(args.path).replace(/\\/g, "/") : undefined,
    command: args.command || undefined,
  };
}

/** @typedef {"read_only"|"effectful"} ActionKind */

export const ACTION_CLASSES = {
  "host.fs.list": { kind: "read_only" },
  "host.fs.read": { kind: "read_only" },
  "host.fs.search": { kind: "read_only" },
  "host.fs.write": { kind: "effectful" },
  "calendar.schedule": { kind: "effectful" },
  "host.process.run": { kind: "effectful" },
  "gmail.send": { kind: "effectful" },
  "communication.send": { kind: "effectful" },
  "github.write": { kind: "effectful" },
  "github.commit": { kind: "effectful" },
  "github.push": { kind: "effectful" },
  "git.commit": { kind: "effectful" },
  "git.push": { kind: "effectful" },
  "whatsapp.send": { kind: "effectful" },
};

export const EFFECTFUL_CAPABILITIES = new Set(
  Object.entries(ACTION_CLASSES)
    .filter(([, v]) => v.kind === "effectful")
    .map(([k]) => k)
);

export function classifyAction(actionClass) {
  const row = ACTION_CLASSES[String(actionClass || "")];
  if (row) return row.kind;
  if (String(actionClass || "").includes(".send")
    || String(actionClass || "").includes(".write")
    || String(actionClass || "").includes(".publish")
    || String(actionClass || "").includes(".commit")
    || String(actionClass || "").includes(".push")
    || String(actionClass || "").includes(".delete")) {
    return "effectful";
  }
  return "read_only";
}

export function isEffectfulCapability(capability) {
  return classifyAction(capability) === "effectful";
}

export function canonicalPayloadHash(payload) {
  return `sha256:${createHash("sha256").update(stableSerialize(payload ?? {})).digest("hex")}`;
}

export function confirmMatchesPayloadHash(confirm, payload_hash) {
  const want = String(payload_hash || "").trim();
  const got = String(confirm || "").trim();
  if (!want || !got) return false;
  if (got === want) return true;
  const wantHex = want.replace(/^sha256:/i, "");
  const gotHex = got.replace(/^sha256:/i, "");
  if (gotHex.length < 12) return false;
  return wantHex === gotHex || wantHex.startsWith(gotHex);
}

/**
 * Principal mint: EXPOSE envelope + confirm of payload_hash → decision admission.
 * Utterances cannot mint. Confirm is the human/mandate "I saw this hash".
 */
export function prepareEffectAdmission(prepared, {
  principal,
  confirm,
  actor,
  authority_origin = "principal",
  mandate_ref = null,
  budget_reservation_id = null,
  account_id = null,
  treatment_id = null,
  recovery_ref = null,
} = {}) {
  if (!prepared || typeof prepared !== "object" || !prepared.payload || !prepared.action_class) {
    throw fail("invalid_prepare", "prepared EXPOSE envelope with action_class and payload required");
  }
  if (classifyAction(prepared.action_class) !== "effectful") {
    throw fail("not_effectful", `action_class ${prepared.action_class} is not write-class`);
  }
  const payload_hash = canonicalPayloadHash(prepared.payload);
  if (!confirmMatchesPayloadHash(confirm, payload_hash)) {
    const err = fail(
      confirm ? "confirm_mismatch" : "confirm_required",
      confirm
        ? "confirm does not match payload_hash"
        : `review EXPOSE then pass confirm=${payload_hash} to mint`
    );
    err.payload_hash = payload_hash;
    err.exposed = prepared.exposed_message || prepared.exposed_mutation || prepared.target;
    throw err;
  }
  return admissionEffectAdmission({
    principal: principal || actor || null,
    action_class: prepared.action_class,
    target: prepared.target || {},
    payload: prepared.payload,
    authority_origin,
    actor: actor || null,
    mandate_ref,
    budget_reservation_id,
    account_id,
    treatment_id,
    recovery_ref,
    expose_packet_id: prepared.packet?.packet_id || prepared.packet?.envelope?.packet_id || null,
  });
}

function createStoredAdmission({
  principal,
  action_class,
  target,
  payload,
  expires_in_ms = 10 * 60 * 1000,
  single_use = true,
  material_parameters = {},
  direct_send_exception = null,
  authority_origin = "principal",
  actor = null,
  mandate_ref = null,
  budget_reservation_id = null,
  account_id = null,
  treatment_id = null,
  recovery_ref = null,
  expose_packet_id = null,
} = {}) {
  if (new Set(["gmail.send", "communication.send"]).has(action_class)) {
    throw fail("explicit_send_exception_required",
      "email sending is disabled until an independently verified, act-specific Principal approval path exists; create a draft for manual sending");
  }
  const now = Date.now();
  const admission_id = `sea_${randomUUID()}`;
  const admissioned_at = new Date(now).toISOString();
  const payload_hash = canonicalPayloadHash(payload);
  const admission = {
    kind: ADMISSION_KIND,
    admission_id,
    principal: principal || null,
    authority_origin,
    actor: actor || null,
    mandate_ref: mandate_ref || null,
    budget_reservation_id: budget_reservation_id || null,
    account_id: account_id || null,
    treatment_id: treatment_id || null,
    recovery_ref: recovery_ref || null,
    expose_packet_id: expose_packet_id || null,
    status: "admissioned",
    action_class,
    target: target || {},
    payload_hash,
    material_parameters: {
      ...material_parameters,
      ...(direct_send_exception ? { direct_send_exception } : {}),
    },
    admissioned_at,
    expires_at: new Date(now + expires_in_ms).toISOString(),
    single_use,
    packet: asDecisionAdmission({
      admission_id,
      principal,
      action_class,
      target: target || {},
      payload_hash,
      single_use,
      admissioned_at,
      authority_origin,
      actor,
      mandate_ref,
      budget_reservation_id,
      account_id,
      treatment_id,
      recovery_ref,
      expose_packet_id,
    }),
  };
  getEffectAdmissionStore().putAdmission(admission);
  return admission;
}

export function admissionEffectAdmission(args = {}) {
  // A session-attested admission cannot be consumed by the protected super broker.
  // Refuse before persisting a misleading "admissioned" record; keep the broker's
  // independent issuer and exact-payload checks unchanged.
  if (args.action_class === "host.process.run"
      && args.payload?.execution_mode === "super"
      && ["mcp_jhn_attested_mutate", "mcp_admin_mutate", "in_process_effect_admission", "cli_principal_confirm"].includes(args.authority_origin)) {
    throw fail("trusted_super_issuer_required",
      "This admission origin is not accepted by the protected super broker. Use an independently authorized privileged effect, or an existing owner-enabled bounded deployment capability if it covers the operation.");
  }
  if (args.authority_origin === "mandate_derived") {
    throw fail("mandate_derived_verifier_unavailable",
      "the historical workspace admission issuer has been retired; use canonical mandate admission");
  }
  return createStoredAdmission(args);
}

export function resetEffectAdmissionStore() {
  setEffectAdmissionStore(createMemoryAdmissionStore());
}

function fail(code, message) {
  const err = new Error(message);
  err.error_class = code;
  return err;
}

export function validateEffectAdmission(admission, expected = {}) {
  if (!admission || typeof admission !== "object") {
    throw fail("admission_missing", "effectful capability requires effect_admission");
  }
  if (admission.status !== "admissioned") {
    throw fail("admission_not_admissioned", `admission status is ${admission.status || "missing"}`);
  }
  if (!admission.admission_id) {
    throw fail("admission_invalid", "admission_id required");
  }
  // A caller-supplied envelope is not authority. Look up the minted admission.
  const storedAdmission = getEffectAdmissionStore().getAdmission(admission.admission_id);
  if (!storedAdmission) {
    throw fail("admission_untrusted", "admission must match its stored minted record");
  }
  if (storedAdmission.single_use !== false && getEffectAdmissionStore().isConsumed(admission.admission_id)) {
    throw fail("admission_replay", "single-use admission already consumed");
  }
  if (storedAdmission.status !== admission.status
      || storedAdmission.principal !== admission.principal
      || storedAdmission.expires_at !== admission.expires_at
      || storedAdmission.single_use !== admission.single_use
      || stableSerialize(storedAdmission.material_parameters || {}) !== stableSerialize(admission.material_parameters || {})
      || stableSerialize(storedAdmission.packet || {}) !== stableSerialize(admission.packet || {})
      || storedAdmission.payload_hash !== admission.payload_hash
      || storedAdmission.action_class !== admission.action_class
      || stableSerialize(storedAdmission.target || {}) !== stableSerialize(admission.target || {})
      || storedAdmission.authority_origin !== admission.authority_origin
      || storedAdmission.actor !== admission.actor
      || storedAdmission.mandate_ref !== admission.mandate_ref
      || storedAdmission.budget_reservation_id !== admission.budget_reservation_id
      || storedAdmission.account_id !== admission.account_id
      || storedAdmission.treatment_id !== admission.treatment_id
      || storedAdmission.recovery_ref !== admission.recovery_ref
      || storedAdmission.expose_packet_id !== admission.expose_packet_id) {
    throw fail("admission_untrusted", "admission must match its stored minted record");
  }
  if (admission.single_use !== false && getEffectAdmissionStore().isConsumed(admission.admission_id)) {
    throw fail("admission_replay", "single-use admission already consumed");
  }
  if (admission.expires_at && Date.parse(admission.expires_at) < Date.now()) {
    throw fail("admission_expired", "admission expired");
  }
  if (new Set(["gmail.send", "communication.send"]).has(admission.action_class)) {
    throw fail("explicit_send_exception_required",
      "draft only: no independently verified, act-specific Principal approval path is available");
  }
  if (admission.authority_origin === "mandate_derived"
      && (admission.action_class !== "host.fs.write"
        || admission.target?.node !== "node:agent-jhn-workspace"
        || !admission.recovery_ref || !admission.budget_reservation_id)) {
    throw fail("mandate_derived_scope_invalid", "stored mandate-derived admission is outside the workspace write scope");
  }
  if (expected.action_class && admission.action_class !== expected.action_class) {
    throw fail(
      "admission_action_mismatch",
      `admission action_class ${admission.action_class} != ${expected.action_class}`
    );
  }
  if (expected.target) {
    const normTarget = (t) => {
      if (!t || typeof t !== "object") return {};
      const res = { ...t };
      if (typeof res.path === "string") {
        res.path = path.resolve(res.path).replace(/\\/g, "/");
      }
      return res;
    };
    const got = JSON.stringify(normTarget(admission.target || {}));
    const want = JSON.stringify(normTarget(expected.target));
    if (got !== want) {
      throw fail("admission_target_mismatch", "admission target does not match request");
    }
  }
  if (expected.payload !== undefined) {
    const want = canonicalPayloadHash(expected.payload);
    if (admission.payload_hash !== want) {
      throw fail("admission_payload_mismatch", "admission payload_hash does not match request");
    }
  }
  return { ok: true, admission_id: admission.admission_id };
}

export function attachExposePacket(prepared, opts = {}) {
  if (!prepared?.payload) return prepared;
  return asExposeContinuation(
    { ...prepared, payload_hash: prepared.payload_hash || canonicalPayloadHash(prepared.payload) },
    opts
  );
}

export function consumeEffectAdmission(admission, extra = {}) {
  if (!admission?.admission_id) return;
  if (admission.single_use === false) return;
  getEffectAdmissionStore().markConsumed(admission.admission_id, extra);
}

/**
 * Record a native execute outcome. Capacities stay; this consumes the admission
 * and hops the decision packet. Does not call Gmail/GitHub/git.
 */
export async function recordEffectExecution({
  admission,
  action_class,
  target,
  payload,
  receipt,
} = {}) {
  validateEffectAdmission(admission, { action_class, target, payload });
  const { effectVerified, cop_spend, stored } = await finalizeEffectReceipt({ admission, action_class, payload, receipt });
  return {
    ok: effectVerified,
    admission_id: admission.admission_id,
    verification: {
      ok: effectVerified,
      executed_at: stored?.consumed_at || new Date().toISOString(),
      packet: stored?.packet || null,
      cop_spend,
      accounting_complete: cop_spend.ok === true,
    },
  };
}

/**
 * Choke point: validate, run once, consume the admission, and return verification.
 * Fail closed before `run` when admission is missing or mismatched.
 */
export async function executeAdmittedEffect({
  action_class,
  target,
  payload,
  admission,
  run,
} = {}) {
  if (typeof run !== "function") {
    const err = new Error("executeAdmittedEffect requires run()");
    err.error_class = "admission_invalid";
    throw err;
  }
  if (classifyAction(action_class) !== "effectful") {
    return { ok: true, admission_id: null, skipped: "not_effectful", result: await run() };
  }
  validateEffectAdmission(admission, { action_class, target, payload });
  let result;
  try {
    result = await run();
  } catch (error) {
    consumeEffectAdmission(admission, {
      receipt: { status: "unknown" },
      executed_at: new Date().toISOString(),
      accounting: { ok: false, reason: "effect_outcome_unknown", durable: false },
    });
    throw error;
  }
  const { effectVerified, cop_spend, stored } = await finalizeEffectReceipt({ admission, action_class, payload, receipt: result });
  return {
    ok: effectVerified,
    admission_id: admission.admission_id,
    effect_executed: true,
    effect_verified: effectVerified,
    accounting_complete: cop_spend.ok === true,
    verification: {
      ok: effectVerified,
      executed_at: new Date().toISOString(),
      packet: stored?.packet || admission.packet || null,
      cop_spend,
    },
    result,
  };
}

// One accounting and consumption path for both native and adapter receipts.
async function finalizeEffectReceipt({ admission, action_class, payload, receipt }) {
  const executedAt = new Date().toISOString();
  const safeReceipt = redactEffectReceipt(receipt);
  const effectVerified = isSuccessfulEffectReceipt(safeReceipt);
  const cop_spend = await maybeRecordCopEffectSpend({
    action_class,
    admission_id: admission.admission_id,
    authority_origin: admission.authority_origin,
    principal: admission.principal,
    recovery_ref: admission.recovery_ref,
    payload_hash: admission.payload_hash || canonicalPayloadHash(payload),
    mandate_id: admission.mandate_ref,
    budget_reservation_id: admission.budget_reservation_id,
    account_id: admission.account_id,
    treatment_id: admission.treatment_id,
    instance_id: admission.actor,
    admission_packet_id: admission.packet?.envelope?.id || null,
    expose_packet_id: admission.expose_packet_id || admission.packet?.payload?.expose_packet_id || null,
    receipt: safeReceipt,
    surface: "effect",
  });
  consumeEffectAdmission(admission, {
    receipt: safeReceipt,
    executed_at: executedAt,
    accounting: { ...cop_spend, durable: cop_spend.ok === true },
  });
  const stored = getEffectAdmissionStore().getAdmission(admission.admission_id);
  return { effectVerified, cop_spend, stored };
}

function redactEffectReceipt(receipt) {
  if (!receipt || typeof receipt !== "object") return null;
  const allowed = ["transport", "id", "message_id", "sha", "commit_sha", "html_url", "operation", "ok", "status"];
  const safe = {};
  for (const key of allowed) {
    const value = receipt[key];
    if (value != null && value !== "" && ["string", "number", "boolean"].includes(typeof value)) {
      safe[key] = value;
    }
  }
  return Object.keys(safe).length ? safe : null;
}
