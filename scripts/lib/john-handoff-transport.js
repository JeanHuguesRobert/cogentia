import { runHandoffPacket } from "./john-handoff.js";
import {isWorkTurnHandoff,isCanonicalWorkPacketRef} from "./cop-work-turn-handoff.js";

// A missing response does not imply a missing effect. Only positively
// identified failures before any request can reach its receiver allow an
// automatic fallback. The receiver's packet id is not yet a durable
// cross-node dispatch fence.
function deliveryError(message, notDispatched = false) {
  return Object.assign(new Error(message), { not_dispatched: notDispatched });
}
function definitelyNotConnected(error) {
  const cause = error?.cause;
  const refused = e => ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(e?.code);
  return refused(cause) || (Array.isArray(cause?.errors) && cause.errors.length > 0
    && cause.errors.every(refused));
}
async function postPacket(endpoint, headers, body, timeoutMs) {
  let url, encoded;
  try {
    url = new URL(endpoint);
    if (!["http:", "https:"].includes(url.protocol)) throw Error("unsupported HTTP protocol");
    encoded = JSON.stringify(body);
  } catch (error) {
    throw deliveryError("Invalid local transport request: " + error.message, true);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res;
    try {
      res = await fetch(url, { method: "POST", headers, body: encoded,
        signal: controller.signal, redirect: "error" });
    } catch (error) {
      throw deliveryError("HTTP request failed: " + error.message, definitelyNotConnected(error));
    }
    // A server-side error or malformed response does not establish that the
    // requested work was not admitted. Keep the deadline through body reading.
    if (!res.ok) throw deliveryError("HTTP transport error " + res.status);
    const data = await res.json();
    return { res, data };
  } finally { clearTimeout(timer); }
}

/**
 * Direct HTTP/REST Transport Driver.
 */
export async function sendHttpTransport(packet, targetUrl, options = {}) {
  const url = targetUrl.replace(/\/$/, "");
  const endpoint = url.endsWith("/packet") || url.endsWith("/cop") ? url : `${url}/api/cop/packet`;
  const timeoutMs = options.timeoutMs || 10000;
  const token = options.bearerToken || process.env.COGENTIA_HANDOFF_TOKEN;

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const governed=isWorkTurnHandoff(packet);
  if (governed) {
    if(!isCanonicalWorkPacketRef(packet.payload?.work_ref))
      throw deliveryError("Canonical work packet reference required",true);
    // Explicit, caller-selected transport identity; never take a credential
    // or authority claim from the packet. Existing receiver admission remains
    // the only source of permission.
    if (!options.bearerToken || typeof options.actor !== "string" ||
        typeof options.mandate !== "string" || typeof options.principal !== "string")
      throw deliveryError("Explicit authenticated work-turn transport required", true);
    headers["X-Cogentia-Actor"]=options.actor;
    headers["X-Cogentia-Mandate"]=options.mandate;
    headers["X-Cogentia-Principal"]=options.principal;
  }
  const { res, data } = await postPacket(endpoint, headers, packet, timeoutMs);
  const returned = data?.return_packet || data?.returnPacket || null;
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw deliveryError("Invalid handoff receipt");
  if (returned) {
    if (returned.envelope?.lineage?.upstream_packet_id !== packet.envelope.id
      || returned.envelope?.id !== "pkt-yield-" + packet.envelope.id
      || !["solved", "failed"].includes(returned.envelope?.status)
      || (data.packet_id !== undefined && data.packet_id !== packet.envelope.id))
      throw deliveryError("Handoff receipt identity mismatch");
    if (governed && (returned.envelope.packetKind!=="cop.work.turn.yield/v1" ||
        data.status_scope!=="work_turn" || returned.envelope.status_scope!=="work_turn" ||
        returned.yield?.turn?.id!==packet.payload?.work_turn?.id ||
        returned.yield?.turn?.kind!==packet.payload?.work_turn?.kind ||
        returned.yield?.packet_ref!==packet.payload?.work_ref ||
        typeof returned.yield?.work_complete!=="boolean"))
      throw deliveryError("Governed turn receipt identity mismatch");
  } else if (governed || res.status !== 202 || data.packet_id !== packet.envelope.id || data.status !== "accepted") {
    throw deliveryError("Missing attributable handoff receipt");
  }
  return {
    ok: true, transport: "http_direct", target: targetUrl,
    status: returned ? (returned.envelope.status === "solved" ? "completed" : "failed") : "accepted",
    ...(governed?{status_scope:"work_turn"}:{}),
    returnPacket: returned, events: data.events || [], data,
  };
}

/**
 * Supabase Asynchronous Transit Queue Transport Driver.
 */
export async function sendSupabaseTransport(packet, options = {}) {
  const env = options.env || process.env;
  const supabaseUrl = String(options.supabaseUrl || env.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = String(options.serviceKey || env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || "");
  const table = options.tableName || "cop_packet_transit";

  if (!supabaseUrl || !serviceKey) {
    throw deliveryError("Supabase transport requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY", true);
  }

  const endpoint = `${supabaseUrl}/rest/v1/${table}`;
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };

  const row = {
    packet_id: packet.envelope.id,
    packet_kind: packet.envelope.kind || packet.envelope.packetKind,
    intent: packet.envelope.intent,
    required_capability: packet.envelope.requiredCapability || null,
    risk_level: packet.envelope.riskLevel || "read_only",
    status: "pending",
    packet_body: packet,
    ithaca_target: packet.envelope.ithaca?.return_target || null,
    created_at: new Date().toISOString(),
  };

  const {data: inserted} = await postPacket(endpoint, headers, row, options.timeoutMs || 10000);
  if (!Array.isArray(inserted) || inserted.length !== 1 ||
      inserted[0]?.packet_id !== packet.envelope.id || !inserted[0]?.id)
    throw deliveryError("Missing attributable transit receipt");
  return {
    ok: true,
    transport: "supabase_transit",
    target: `supabase://${table}`,
    status: "queued",
    rowId: inserted[0]?.id || null,
    packetId: packet.envelope.id,
  };
}

/**
 * Mock / In-Memory Loopback Transport for testing and deterministic verification.
 */
export async function sendMockTransport(packet, options = {}) {
  const runResult = await runHandoffPacket(packet, options);
  return {
    ok: true,
    transport: "mock_loopback",
    target: "mock://in-process",
    status: runResult.success ? "completed" : "failed",
    returnPacket: runResult.returnPacket,
    events: runResult.events,
  };
}

/**
 * Resilient multi-tier Handoff Sender with automatic protocol detection and fallbacks.
 */
export async function sendHandoffPacket(packet, { target = "mock://", fallbacks = [], options = {} } = {}) {
  const governed=isWorkTurnHandoff(packet);
  const targets = [target, ...fallbacks].filter(Boolean);
  const errors = [];

  for (const currentTarget of targets) {
    try {
      if(governed&&!/^https?:\/\//.test(currentTarget))
        throw deliveryError("Governed work turn requires canonical HTTP ingress", true);
      if (currentTarget.startsWith("mock://") || currentTarget === "mock") {
        return await sendMockTransport(packet, options);
      }
      if (currentTarget.startsWith("http://") || currentTarget.startsWith("https://")) {
        return await sendHttpTransport(packet, currentTarget, options);
      }
      if (currentTarget.startsWith("supabase://") || currentTarget === "supabase") {
        return await sendSupabaseTransport(packet, options);
      }
      throw deliveryError(`Unsupported target protocol: ${currentTarget}`, true);
    } catch (err) {
      const notDispatched = err?.not_dispatched === true;
      errors.push({ target: currentTarget, error: err.message, not_dispatched: notDispatched });
      if (!notDispatched) return {
        ok: false, status: "delivery_outcome_unknown", packetId: packet.envelope.id,
        target: currentTarget, errors,
        message: "Delivery may have occurred; reconcile before dispatching elsewhere.",
      };
    }
  }

  return {
    ok: false,
    status: "delivery_failed",
    errors,
    message: `All ${targets.length} transport targets failed to deliver packet.`,
  };
}
