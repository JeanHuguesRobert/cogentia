/**
 * Inbound pipeline: normalize → policy → draft → trace → optional outbox request.
 * Material send only via outbound-gate drain + transport (never here directly).
 */

import { createHash } from "node:crypto";
import { normalizeInboundEvent } from "./inbound-normalizer.js";
import { evaluatePolicy, resolveChannelPolicy, restrictedGroupPolicy } from "./policy.js";
import { isExplicitlyAddressed } from "./mention-address.js";
import { buildDeterministicDraft, buildCognitiveDraft, isHostedBrowserRequest } from "./draft.js";
import { admitTurn } from "./turn-admission.js";
import { resolveTurnClock } from "./turn-clock.js";
import { isAllowedSelfPeer, rememberSelfPeer } from "./self-peer.js";
import { ensureOutboundDisclosure, formatOutboundText } from "./disclosure.js";
import {
  buildWhatsappArtifact,
  appendTrace,
  storeRawPrivate,
  validateWhatsappArtifact,
} from "./trace.js";
import {
  requestOutboundSend,
  requestOutboundSendAuthorized,
  buildActionRequestId,
} from "./outbound-gate.js";
import { ARTIFACT_TYPES, DECISIONS } from "./constants.js";
import { ensureStateDirs } from "./config.js";
import {
  recordConversationTurn,
  loadConversation,
  hasRecentDisclosure,
  hasRecentEmailContact,
} from "./conversation-store.js";
import { isCockpitCommand, processCockpitCommand } from "./cockpit-commands.js";
import { preparePersonalPacketEntry } from "./packet-entry.js";

/**
 * Process one inbound event (synthetic or Baileys).
 *
 * @param {object} rawEvent
 * @param {object} config
 * @param {object} [options]
 * @returns {Promise<object>}
 */
const TYPING_REFRESH_MS = 20_000; // WhatsApp auto-clears "composing" after ~25s.

/**
 * Keep a "composing…" presence signal alive for the duration of a
 * potentially long-running async operation (cognitive synthesis can take
 * anywhere from a few seconds to a couple of minutes). Best-effort: a
 * missing transport, a mock without sendTyping, or a failed presence call
 * must never block or fail the actual operation.
 */
async function withTypingIndicator(transport, jid, run) {
  if (!jid || typeof transport?.sendTyping !== "function") return run();
  transport.sendTyping(jid).catch(() => {});
  const interval = setInterval(() => {
    transport.sendTyping(jid).catch(() => {});
  }, TYPING_REFRESH_MS);
  try {
    return await run();
  } finally {
    clearInterval(interval);
  }
}

export async function handleInbound(rawEvent, config, options = {}) {
  if (config.state_dir) {
    ensureStateDirs(config);
  }

  const normalized = normalizeInboundEvent(rawEvent, {
    source: options.source || "runtime",
  });

  // Refused groups never enter raw storage, conversation memory, synthesis,
  // composing presence, or the send path. Observe-only is a distinct local hook.
  const restrictedGroup = restrictedGroupPolicy(normalized, config, { now: options.now });
  if (restrictedGroup) {
    const admitted = restrictedGroup.rule_id === "policy.group_observe";
    let observation = "not_admitted";
    if (admitted) {
      observation = "no_observer_configured";
      if (typeof options.observeGroupLocal === "function") {
        await options.observeGroupLocal(normalized);
        observation = "local_observer_completed";
      }
    }
    return {
      ok: true,
      normalized: { ok: true, conversation_kind: "group", from_me: normalized.from_me, has_media: normalized.has_media },
      policy: { decision: restrictedGroup.decision, rule_id: restrictedGroup.rule_id, reason: restrictedGroup.reason, allow_send: false, group_policy_mode: restrictedGroup.group_policy_mode },
      draft: null, outbound: null, receive_occurrence_id: null,
      group_observation: observation,
      turn_admission: { admitted: false, trigger: "none", rule_id: restrictedGroup.rule_id },
    };
  }

  if (normalized.ok && config.state_dir) {
    storeRawPrivate(
      config,
      {
        platform_message_id: normalized.platform_message_id,
        conversation_id: normalized.conversation_id,
        text: normalized.text,
        observed_at: normalized.observed_at,
      },
      normalized.integrity.raw_message_sha256,
    );
  }

  let conv = null;
  let historyOptions = {};
  if (normalized.ok && config.state_dir) {
    try {
      conv = loadConversation(config, normalized.conversation_id);
      historyOptions = {
        turns: conv?.turns || [],
        hasRecentDisclosure: hasRecentDisclosure(conv?.turns),
        hasRecentEmailContact: hasRecentEmailContact(conv?.turns),
      };
    } catch {
      /* non-fatal */
    }
  }

  const turnClock = resolveTurnClock({
    now: options.now,
    timezone: options.timezone || config.principal_timezone,
  });
  const pipelineOptions = { ...options, ...historyOptions, turnClock, now: turnClock.instant };
  const addressed = normalized.ok ? isExplicitlyAddressed(normalized.text) : false;
  const channelProfile = normalized.ok
    ? resolveChannelPolicy(normalized, config, addressed)
    : {};
  if (channelProfile.persona_id && pipelineOptions.personaId == null) {
    pipelineOptions.personaId = channelProfile.persona_id;
  }
  if (channelProfile.local_prompt && pipelineOptions.localPrompt == null) {
    pipelineOptions.localPrompt = channelProfile.local_prompt;
  }
  const admission = normalized.ok
    ? admitTurn(normalized, config, {
        ...pipelineOptions,
        explicitlyAddressed: addressed,
        cockpitCommand: Boolean(normalized.text && isCockpitCommand(normalized.text)),
      })
    : { admitted: false, trigger: "none", rule_id: "admission.invalid", observed_author: "unknown" };
  const enableCognitive = options.enableCognitiveSynthesis !== false && admission.admitted;

  let draft = null;
  if (normalized.ok && admission.admitted) {
    if (normalized.text && isCockpitCommand(normalized.text)) {
      draft = {
        ...buildDeterministicDraft(normalized, config, pipelineOptions),
        text: formatOutboundText(processCockpitCommand(normalized.text, config), { audience: "self" }),
        stub: true,
      };
    } else if (enableCognitive) {
      // Entry to existing CPS work, only for the already admitted self-chat.
      // This is public work evidence, not a new effect route or permission.
      draft = await withTypingIndicator(
        options.transport,
        normalized.remote_jid,
        async () => {
          if (normalized.from_me && isAllowedSelfPeer(normalized, config).ok && !isHostedBrowserRequest(normalized.text)) {
            pipelineOptions.packetEntry = await (options.preparePersonalPacketEntry || preparePersonalPacketEntry)(normalized,config,{turns:historyOptions.turns||[]});
          }
          return buildCognitiveDraft(normalized, config, pipelineOptions);
        },
      );
    } else {
      draft = buildDeterministicDraft(normalized, config, pipelineOptions);
    }
    if (draft?.text) {
      const stamped = ensureOutboundDisclosure(draft.text, config, {
        audience: draft.audience,
        phoneOrJid: config.allowed_self_jid || normalized.remote_jid,
        hasRecentDisclosure: historyOptions.hasRecentDisclosure,
        hasRecentEmailContact: historyOptions.hasRecentEmailContact,
      });
      draft = { ...draft, text: stamped.text };
    }
  }

  // A semantic return can bind only one actually resumed candidate. No
  // synthetic or custom synthesizer may introduce a different reference.
  const selection=draft?.packet_selection;
  const live=pipelineOptions.packetEntry?.live?.find(c=>c.work_ref===selection?.work_ref&&c.receipt_id===selection?.receipt_id);
  if(live&&selection.selection_source==='semantic_judgment')pipelineOptions.packetEntry={...pipelineOptions.packetEntry,status:'selected_resumed',work_refs:[live.work_ref],receipt_id:live.receipt_id,selection_source:'semantic_judgment'};

  // Record turn into persistent conversation thread
  if (normalized.ok && config.state_dir) {
    try {
      recordConversationTurn(config, normalized.conversation_id, {
        role: normalized.from_me ? "user_self" : "third_party",
        text: normalized.text,
        platform_message_id: normalized.platform_message_id,
        ...(pipelineOptions.packetEntry?.status==='selected_resumed'?{
          work_ref:pipelineOptions.packetEntry.work_refs[0],
          packet_receipt_id:pipelineOptions.packetEntry.receipt_id??null,
        }:{}),
      });
    } catch {
      /* non-fatal */
    }
  }

  // Remember Message-yourself peer (@lid) only for confirmed self chats.
  if (normalized.ok && config.state_dir && isAllowedSelfPeer(normalized, config).ok) {
    try {
      rememberSelfPeer(config, normalized);
    } catch {
      /* non-fatal */
    }
  }

  const policy = evaluatePolicy(normalized, config, {
    draftText: draft?.text,
    now: turnClock.instant,
    admission,
    explicitlyAddressed: addressed,
    hasRecentDisclosure: historyOptions.hasRecentDisclosure,
    hasRecentEmailContact: historyOptions.hasRecentEmailContact,
  });

  let receiveArtifact = null;
  if (config.state_dir && normalized.ok) {
    receiveArtifact = buildWhatsappArtifact({
      artifact_type: ARTIFACT_TYPES.RECEIVED,
      direction: "inbound",
      platform_message_id: normalized.platform_message_id,
      agent_id: config.agent_id,
      visible_agent_id: config.visible_agent_id,
      mandate_id: config.mandate_id,
      account_custodian_id: config.account_custodian_id,
      beneficiary_instance_id: config.usage_grant?.beneficiary_instance_id,
      principal_id: config.principal_id,
      persona_id: config.persona_id,
      conversation_kind: normalized.conversation_kind,
      conversation_id: normalized.conversation_id,
      group_id: normalized.group_id,
      group_member_id: normalized.group_member_id,
      visibility: "raw_private",
      raw_message_sha256: normalized.integrity.raw_message_sha256,
      raw_message_ref: normalized.integrity.raw_message_ref,
      raw_message_size: normalized.integrity.raw_message_size,
      transport_status: "received",
      policy,
      usage_grant: config.usage_grant,
      observed_at: normalized.observed_at,
      turn_admission: {
        admitted: admission.admitted,
        trigger: admission.trigger,
        observed_author: admission.observed_author,
        explicitly_addressed: admission.explicitly_addressed,
      },
      clock: {
        timezone: turnClock.timezone,
        instant: turnClock.instant,
        civil_date: turnClock.civil_date,
        source: turnClock.source,
      },
    });
    const v = validateWhatsappArtifact(receiveArtifact);
    if (v.ok) appendTrace(config, receiveArtifact);
  }

  let outbound = null;
  if (
    policy.decision === DECISIONS.SEND &&
    policy.allow_send &&
    draft &&
    config.state_dir
  ) {
    const actionRequestId = buildActionRequestId(normalized.platform_message_id);
    const sendArgs = {
      config,
      normalized,
      draftText: draft.text,
      actionRequestId,
      now: options.now,
    };
    if (options.side_effect_authorization) {
      outbound = requestOutboundSend({
        ...sendArgs,
        side_effect_authorization: options.side_effect_authorization,
      });
    } else {
      // In-mandate self-chat uses the existing channel usage grant directly.
      // Out-of-mandate never reaches here (policy / usage-grant / SEND_ENABLED).
      outbound = requestOutboundSendAuthorized(sendArgs);
    }
  }

  return {
    ok: true,
    normalized: summarizeNormalized(normalized),
    policy: {
      decision: policy.decision,
      rule_id: policy.rule_id,
      reason: policy.reason,
      allow_send: policy.allow_send,
      group_policy_mode: policy.group_policy_mode,
    },
    draft: draft
      ? {
          text_length: draft.text.length,
          includes_notice:
            draft.text.includes("agent-jhn-experimental") ||
            draft.text.includes("Agent JHN") ||
            draft.text.includes("agent-jhn-experimental-notice") ||
            (config.notice_url && draft.text.includes(config.notice_url)),
          audience: draft.audience,
          locale: draft.locale,
          provenance_class: draft.provenance_class,
          stub: draft.stub,
          // full text available in local draft path only when state_dir set
          text: options.includeDraftText ? draft.text : undefined,
        }
      : null,
    draft_text_for_local: options.includeDraftText ? draft?.text : undefined,
    outbound,
    ...(pipelineOptions.packetEntry?{packet_entry:{status:pipelineOptions.packetEntry.status,work_refs:pipelineOptions.packetEntry.work_refs,receipt_id:pipelineOptions.packetEntry.receipt_id??null}}:{}),
    receive_occurrence_id: receiveArtifact?.occurrence_id || null,
    turn_admission: {
      admitted: admission.admitted,
      trigger: admission.trigger,
      observed_author: admission.observed_author,
      rule_id: admission.rule_id,
    },
    clock: {
      timezone: turnClock.timezone,
      civil_date: turnClock.civil_date,
      instant: turnClock.instant,
      source: turnClock.source,
    },
  };
}

function summarizeNormalized(n) {
  if (!n?.ok) {
    return { ok: false, error: n?.error, rule_id: n?.rule_id };
  }
  return {
    ok: true,
    conversation_kind: n.conversation_kind,
    conversation_id: n.conversation_id,
    group_id: n.group_id,
    group_member_id: n.group_member_id,
    remote_jid_suffix: String(n.remote_jid_bare || "").slice(-18),
    author_jid_suffix: String(n.author_jid || "").slice(-18),
    from_me: n.from_me,
    is_lid: Boolean(n.is_lid),
    platform_message_id: n.platform_message_id,
    text_length: n.text_length,
    has_media: n.has_media,
    is_protocol_only: Boolean(n.is_protocol_only),
    has_links: n.has_links,
    integrity_sha256: n.integrity?.raw_message_sha256,
  };
}

/**
 * Content hash helper for tests.
 */
export function sha256Text(text) {
  return createHash("sha256").update(String(text), "utf8").digest("hex");
}
