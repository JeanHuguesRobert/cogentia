/**
 * Cognitive Packet shape for #171 EXPOSE / AUTHORIZE / VERIFY.
 * Kinds already in research/cognitive_packets.md — no third trace protocol.
 */
import { randomUUID } from "node:crypto";

export const COP_PACKET_TYPE = "cognitive_packet";
export const COP_PACKET_VERSION = "0.3";
export const COP_ENVELOPE_PROTOCOL = "cognitive_packet.v0";

function nowIso() {
  return new Date().toISOString();
}

export function copHop(route_reason, extra = {}) {
  return { at: nowIso(), route_reason, ...extra };
}

export function asExposeContinuation(prepared, { actor } = {}) {
  if (!prepared?.ok && prepared?.ok === false) return prepared;
  if (!prepared?.payload || !prepared?.action_class) return prepared;
  const payloadHash = prepared.payload_hash || null;
  const packetId = prepared.action_request_id
    ? `urn:cop:packet:expose:${String(prepared.action_request_id).replace(/[^A-Za-z0-9._:-]/g, "_")}`
    : `urn:cop:packet:expose:${randomUUID()}`;
  const packet = {
    type: COP_PACKET_TYPE,
    version: COP_PACKET_VERSION,
    envelope: {
      protocol: COP_ENVELOPE_PROTOCOL,
      id: packetId,
      packet_id: packetId,
      packet_kind: "continuation",
      transmission_mode: "copy",
      status: "active",
      provenance: { actor: actor || null, ts: nowIso() },
      traces: [
        { type: "action_class", value: prepared.action_class },
        { type: "payload_hash", value: payloadHash },
      ],
      hops: [copHop("effect-exposed")],
    },
    payload: {
      object: `Admit or refuse ${prepared.action_class} under applicable authority`,
      next_action: "use effective mandate and budget through an available trusted contract route; obtain a specific decision only where required, or refuse if conditions are unmet",
      constraints: ["mandate", "budget", "applicable contract conditions", "no secret or body in traces"],
      state: [
        { action_class: prepared.action_class, target: prepared.target || null, payload_hash: payloadHash },
      ],
    },
  };
  return { ...prepared, packet };
}

export function redactReceipt(receipt) {
  if (!receipt || typeof receipt !== "object") return null;
  const out = {};
  for (const k of ["transport", "id", "message_id", "sha", "commit_sha", "html_url", "operation", "ok", "status"]) {
    const value = receipt[k];
    if (value != null && value !== "" && ["string", "number", "boolean"].includes(typeof value)) {
      out[k] = value;
    }
  }
  return Object.keys(out).length ? out : null;
}

export function isSuccessfulEffectReceipt(receipt) {
  const safe = redactReceipt(receipt);
  if (!safe || safe.ok === false) return false;
  const status = String(safe.status || "").toLowerCase();
  if (["failed", "error", "unknown", "pending"].includes(status)) return false;
  if (safe.ok === true || ["success", "succeeded", "completed", "verified", "applied"].includes(status)) {
    return true;
  }
  return ["id", "message_id", "sha", "commit_sha", "html_url"]
    .some((key) => safe[key] != null && safe[key] !== "");
}

function redactAccounting(accounting) {
  if (!accounting || typeof accounting !== "object") return null;
  const out = {};
  for (const key of ["ok", "reason", "packet_id", "spend_id", "durable"]) {
    const value = accounting[key];
    if (value != null && ["string", "number", "boolean"].includes(typeof value)) out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

export function withVerifiedHop(row, at = nowIso(), extra = {}) {
  if (!row || typeof row !== "object") return row;
  const packet = row.packet && typeof row.packet === "object"
    ? structuredClone(row.packet)
    : (asExposeContinuation({
        ok: true,
        action_class: row.action_class || "external-effect",
        target: row.target || null,
        payload_hash: row.payload_hash || null,
        payload: row.payload || {},
      }).packet);
  packet.envelope = packet.envelope || {};
  packet.envelope.status = "completed";
  packet.envelope.hops = Array.isArray(packet.envelope.hops) ? packet.envelope.hops : [];
  const receipt = redactReceipt(extra.receipt);
  const executionHopIndex = packet.envelope.hops.length;
  const actor = row.actor || packet.payload?.authority?.actor || null;
  const executionHop = { at: extra.executed_at || at };
  if (actor) executionHop.actor = actor;
  if (receipt) executionHop.receipt = receipt;
  packet.envelope.hops.push(copHop("effect-executed", executionHop));

  const status = String(receipt?.status || "").toLowerCase();
  const routeReason = isSuccessfulEffectReceipt(receipt)
    ? "effect-verified"
    : receipt?.ok === false || ["failed", "error"].includes(status)
      ? "effect-failed"
      : "effect-verification-incomplete";
  const hopExtra = { at };
  if (actor) hopExtra.actor = actor;
  hopExtra.execution_hop_index = executionHopIndex;
  const accounting = redactAccounting(extra.accounting);
  if (accounting) hopExtra.accounting = accounting;
  packet.envelope.hops.push(copHop(routeReason, hopExtra));
  return { ...row, packet, consumed_at: row.consumed_at || at };
}
