import {judgmentAddress} from "./judgment-addressing.js";
import {deriveContinuationReturn} from "./continuation-return.js";
const CONTINUATION_PROTOCOL = "cogentia.continuation.v2";

export function emitContinuationRecord(ctx, request, {loadContinuations, findActiveByDedupeKey, saveContinuation, continuationPath, continuationId}) {
  const addressing=judgmentAddress(request);
  const dedupeKey = request.dedupe_key || "";
  if (dedupeKey) {
    const existing = findActiveByDedupeKey
      ? findActiveByDedupeKey(ctx, dedupeKey)
      : loadContinuations(ctx).find(c => c.status === "active" && c.dedupe_key === dedupeKey);
    if (existing) {
      if(addressing||existing.addressed_to){
        if(!addressing||Object.entries(addressing).some(([k,v])=>existing[k]!==v)||existing.question!==request.question)
          throw Error('addressed_judgment_dedupe_conflict');
      }
      return { ok: true, created: false, path: continuationPath(ctx, existing.id), continuation: existing };
    }
  }
  const now = new Date().toISOString();
  const id = continuationId();
  const continuation = {
    type: "continuation",
    protocol: CONTINUATION_PROTOCOL,
    id,
    continuation_id: id,
    status: "active",
    kind: request.kind || "judgment",
    title: request.title || request.kind || "External judgment required",
    question: request.question,
    ...(addressing||{}),
    priority: Number(request.priority || 0) || 0,
    dedupe_key: dedupeKey,
    subject: request.subject || {},
    context: request.context || {},
    // inseme#111 (low-cost slice): a resolver-facing hint, not enforced
    // matching -- no registry picks resolvers by this yet. Just makes an
    // implicit need (e.g. "this needs live web search") explicit instead
    // of relying on whoever picks up the continuation to guess.
    required_capabilities: addressing?.addressed_to.startsWith("principal:") ? ["human.judgment"] : Array.isArray(request.required_capabilities) ? request.required_capabilities : [],
    ...(request.result_recipient ? { result_recipient: request.result_recipient } : {}),
    ...(request.resumption_target ? { resumption_target: request.resumption_target } : {}),
    ...(request.delegation ? { delegation: request.delegation } : {}),
    return_contract: deriveContinuationReturn({ id, subject: request.subject || {}, context: request.context || {}, result_recipient: request.result_recipient || null }),
    expected_response: request.expected_response || {
      format: "json",
      required: ["decision", "reason"],
    },
    requester: {
      command: process.argv.join(" "),
      cwd: process.cwd(),
      registry: ctx.configPath,
    },
    created_at: now,
    updated_at: now,
    resolution: null,
    history: [{ at: now, event: "emitted" }],
    resume: {
      command: addressing
        ? `node scripts/cogentia.js work respond --principal ${addressing.principal_ref} --identity ${addressing.addressed_to} --continuation ${id} --revision 0 --decision <decision> --reason <reason>`
        : `node scripts/cogentia.js continuation resolve ${id} <result.json>`,
    },
  };
  saveContinuation(ctx, continuation);
  return { ok: true, created: true, path: continuationPath(ctx, continuation.id), continuation };
}
