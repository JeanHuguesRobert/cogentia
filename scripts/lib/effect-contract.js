/**
 * Canonical contract for effect identities and receipts.
 *
 * The applicable Mandat supplies authority. This module never issues,
 * stores, expires, or consumes an authority token for an individual effect.
 * It canonicalizes effect payloads, attaches EXPOSE packets, classifies
 * capabilities, and records the resulting COP accounting.
 */
import { createHash } from "node:crypto";
import path from "node:path";
import { stableSerialize } from "./cop-proposal-digest.js";
import { asExposeContinuation, isSuccessfulEffectReceipt } from "./effect-packets.js";
import { maybeRecordCopEffectSpend } from "./cop-surface-accounting.js";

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

export function buildEffectPayload(
  capability,
  args = {},
  { target = "node:local", provider = null } = {},
) {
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
      timeout_ms: args.timeout_ms ?? (args.execution_mode === "super" ? 120000 : null),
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
    .filter(([, value]) => value.kind === "effectful")
    .map(([key]) => key),
);

export function classifyAction(actionClass) {
  const row = ACTION_CLASSES[String(actionClass || "")];
  if (row) return row.kind;
  if (
    String(actionClass || "").includes(".send")
    || String(actionClass || "").includes(".write")
    || String(actionClass || "").includes(".publish")
    || String(actionClass || "").includes(".commit")
    || String(actionClass || "").includes(".push")
    || String(actionClass || "").includes(".delete")
  ) {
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

export function attachExposePacket(prepared, opts = {}) {
  if (!prepared?.payload) return prepared;
  return asExposeContinuation(
    {
      ...prepared,
      payload_hash: prepared.payload_hash || canonicalPayloadHash(prepared.payload),
    },
    opts,
  );
}

export function redactEffectReceipt(receipt) {
  if (!receipt || typeof receipt !== "object") return null;
  const allowed = [
    "transport",
    "id",
    "message_id",
    "sha",
    "commit_sha",
    "html_url",
    "operation",
    "ok",
    "status",
  ];
  const safe = {};
  for (const key of allowed) {
    const value = receipt[key];
    if (
      value != null
      && value !== ""
      && ["string", "number", "boolean"].includes(typeof value)
    ) {
      safe[key] = value;
    }
  }
  return Object.keys(safe).length ? safe : null;
}

export async function recordEffectExecution({
  action_class,
  target,
  payload,
  receipt,
  principal = null,
  actor = null,
  mandate_ref = null,
  budget_reservation_id = null,
  account_id = null,
  treatment_id = null,
  recovery_ref = null,
} = {}) {
  const safeReceipt = redactEffectReceipt(receipt);
  const effectVerified = isSuccessfulEffectReceipt(safeReceipt);
  const payload_hash = canonicalPayloadHash(payload);
  const cop_spend = await maybeRecordCopEffectSpend({
    action_class,
    principal,
    actor,
    mandate_id: mandate_ref,
    budget_reservation_id,
    account_id,
    treatment_id,
    recovery_ref,
    payload_hash,
    receipt: safeReceipt,
    surface: "effect",
  });
  return {
    ok: effectVerified,
    verification: {
      ok: effectVerified,
      executed_at: new Date().toISOString(),
      payload_hash,
      cop_spend,
      accounting_complete: cop_spend.ok === true,
      target,
    },
  };
}
