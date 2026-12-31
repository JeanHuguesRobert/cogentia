/**
 * Effect admission references for existing #171 adapters.
 * The applicable mandate supplies authority; a stored effect reference binds
 * the exact dispatch and its receipt. Reserved acts retain their approval path.
 * Shared validator for host routing, Cogentia action routes, and adapters.
 * Tool availability is never treated as authority. Utterances never mint a grant.
 */
import { asExposeContinuation, isSuccessfulEffectReceipt } from "./effect-admission-packets.js";
import { maybeRecordCopEffectSpend } from "./cop-surface-accounting.js";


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
 * Principal mint: EXPOSE envelope + confirm of payload_hash → decision grant.
 * Utterances cannot mint. Confirm is the human/mandate "I saw this hash".
 */