/**
 * Draft producer for Agent JHN WhatsApp.
 * Supports Guide reuse and corpus-librarian retrieval (explore → packet → synth).
 *
 * Retrieval modes (AGENT_JHN_WHATSAPP_RETRIEVAL):
 *   guide     — POST /guide/chat (surface=agent-john) then OpenAI rewrite (default)
 *   librarian — Context Gateway tools → evidence packet → synthesizer
 *   shadow    — live answer stays guide; librarian runs for compare only
 *
 * Self-chat: short identification only (no disclosure noise).
 * Third-party: full chatbot disclosure + locale.
 */

import { DEFAULT_NOTICE_URL, VISIBLE_AGENT_ID } from "./constants.js";
import {
  AUDIENCE,
  formatOutboundText,
  resolveAudienceFromScope,
  resolveDisclosureLocale,
} from "./disclosure.js";
import { analyzeQuestion, createAnswerEngine } from "./answer-core.js";
import { answerWithLibrarian as defaultAnswerWithLibrarian } from "../corpus-librarian/pipeline.js";
import {
  buildWhatsAppRepresentationMessages,
  describeKysInjection,
  shouldInjectAgentBrief,
} from "./representation-brief.js";
import {
  openSurfaceTurnPacket,
  spawnSurfaceDownstream,
  recordPacketProviderSpend,
  projectTurnAccounting,
} from "../cop-surface-accounting.js";
import { runAgentJohnV2SurfaceTurn } from "../agent-jhn-reasoning-loop-v2.js";
import { runJohnRequest } from "../john-run.js";
import { createHostedBrowserCapabilities } from "../hosted-browser-capabilities.js";
import { isAllowedSelfPeer } from "./self-peer.js";
import { withPacketEntryEvidence, packetJudgmentSynthesis, parsePacketJudgmentSynthesis } from "./packet-entry.js";

const RETRIEVAL_MODES = new Set(["guide", "librarian", "shadow"]);

/**
 * Resolve WhatsApp cognitive retrieval mode.
 * Unknown values fall back to guide (safe default).
 *
 * @param {NodeJS.ProcessEnv | Record<string, string|undefined>} [env]
 * @param {{ retrievalMode?: string }} [options]
 * @returns {"guide"|"librarian"|"shadow"}
 */
export function resolveRetrievalMode(env = process.env, options = {}) {
  const raw = String(
    options.retrievalMode ??
    env?.AGENT_JHN_WHATSAPP_RETRIEVAL ??
    "guide",
  ).trim().toLowerCase();
  if (RETRIEVAL_MODES.has(raw)) return raw;
  return "guide";
}

/**
 * Build a non-engaging experimental reply (synchronous, deterministic).
 *
 * @param {object} normalized inbound
 * @param {object} config
 * @param {object} [options]
 * @returns {{ text: string, provenance_class: string, sources: string[], stub: boolean, audience: string, locale: string }}
 */
export function buildDeterministicDraft(normalized, config, options = {}) {
  const notice = config.notice_url || DEFAULT_NOTICE_URL;
  const audience = resolveAudienceFromScope(config, options);
  const localeHint =
    options.phoneOrJid ||
    config.allowed_self_jid ||
    normalized?.remote_jid ||
    normalized?.remote_phone_digits ||
    "";
  const locale = resolveDisclosureLocale(localeHint);
  const userText = (normalized?.text || "").trim();
  const inboundPreview = summarizeInbound(userText);
  const asksContact = /\b(joindre|contacter|email|courriel|contact|reach|mail)\b/i.test(userText);
  const includeEmailContact = options.includeEmailContact || asksContact;

  let body;
  if (audience === AUDIENCE.SELF) {
    if (locale === "fr") {
      body = inboundPreview ? `Reçu.\n${inboundPreview}` : "Reçu.";
    } else {
      body = inboundPreview ? `Received.\n${inboundPreview}` : "Received.";
    }
  } else {
    body = inboundPreview
      ? locale === "fr" ? `Reçu : ${inboundPreview}` : `Received: ${inboundPreview}`
      : locale === "fr" ? "Message reçu." : "Message received.";
  }

  const text = formatOutboundText(body, {
    audience,
    agentTag: config.visible_agent_id || VISIBLE_AGENT_ID,
    noticeUrl: notice,
    locale,
    phoneOrJid: localeHint,
    hasRecentDisclosure: options.hasRecentDisclosure,
    hasRecentEmailContact: options.hasRecentEmailContact,
    includeEmailContact,
  });

  return {
    text,
    provenance_class: "deterministic_stub",
    sources: audience === AUDIENCE.THIRD_PARTY ? [notice] : [VISIBLE_AGENT_ID],
    stub: true,
    audience,
    locale,
    retrieval_mode: resolveRetrievalMode(process.env, options),
    continuation: {
      kind: "model_draft_integration",
      note: "Replace stub with Cogentia-sourced draft when model path is wired; policy and transport must remain independent of LLM.",
    },
  };
}

/**
 * Build a cognitive draft via Guide and/or corpus librarian retrieval.
 */
export async function buildCognitiveDraft(normalized, config, options = {}) {
  const requestedText = String(normalized?.text || "").trim();
  if (requestedText && isHostedBrowserRequest(requestedText)) {
    if (!isAllowedSelfPeer(normalized, config).ok) {
      return {
        ...buildDeterministicDraft(normalized, config, options),
        text: "La capacité du navigateur hébergé est réservée au self-chat autorisé d’Agent John.",
        stub: true,
        browser_task: true,
        browser_trace: { status: "denied", reason: "self_chat_only" },
      };
    }
    return buildHostedBrowserDraft(normalized, config, options, requestedText);
  }
  if (!options.reasoningLoopV2Internal) {
    const v2 = await runAgentJohnV2SurfaceTurn({
      text: normalized?.text || "",
      surface: "agent-john-whatsapp",
      enabled: options.reasoningLoopV2Enabled,
      forceFailure: options.reasoningLoopV2ForceFailure === true,
      legacyTurn: () => buildCognitiveDraft(normalized, config, { ...options, reasoningLoopV2Internal: true }),
      mandate: { id: config.mandate_id || "inherited", mode: "read_public" },
    });
    if (v2.used) {
      const draft = v2.result;
      return { ...draft, reasoning_loop: v2.reasoning, reasoning_loop_fallback: v2.fallback || undefined };
    }
    return v2.result;
  }
  const userText = (normalized?.text || "").trim();
  if (!userText) return buildDeterministicDraft(normalized, config, options);

  const questionAnalysis = analyzeQuestion({
    text: userText,
    locale: resolveDisclosureLocale(config.allowed_self_jid || normalized?.remote_jid || ""),
    channel: "whatsapp",
  });
  const mode = resolveRetrievalMode(process.env, options);

  if (mode === "librarian") {
    return buildLibrarianDraft(normalized, config, options, questionAnalysis, userText);
  }

  if (mode === "shadow") {
    const [guideDraft, shadow] = await Promise.all([
      buildGuideDraft(normalized, config, options, questionAnalysis, userText),
      runLibrarianShadow(userText, questionAnalysis, options),
    ]);
    if (typeof options.onShadowCompare === "function") {
      try {
        options.onShadowCompare(shadow);
      } catch {
        /* non-fatal observer */
      }
    }
    return {
      ...guideDraft,
      retrieval_mode: "shadow",
      shadow,
    };
  }

  const guideDraft = await buildGuideDraft(normalized, config, options, questionAnalysis, userText);
  return { ...guideDraft, retrieval_mode: "guide" };
}

export function isHostedBrowserRequest(text) {
  return /(?:browser\.fractavolta\.com|hosted browser|navigateur hébergé|mon navigateur|navigateur actif|onglet actif|dans (?:le|mon) navigateur|browser tab)/i.test(String(text || ""));
}

async function buildHostedBrowserDraft(normalized, config, options, userText) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  const base = buildDeterministicDraft(normalized, config, options);
  if (!apiKey) {
    return { ...base, text: "Je n’ai pas le fournisseur de raisonnement nécessaire pour piloter le navigateur dans cette session. La capacité est disponible via l’interface MCP Agent John.", stub: true };
  }
  const requestedInteraction = /\b(ouvre|ouvrir|open|navigue|va sur|sélectionne|active|ferme|close|insère|saisis|tape)\b/i.test(userText);
  const capabilities = createHostedBrowserCapabilities({
    gateway: process.env.COGENTIA_HOSTED_BROWSER_GATEWAY,
    health: process.env.COGENTIA_HOSTED_BROWSER_HEALTH,
  });
  const allowedCapabilities = capabilities
    .filter((item) => item.name === "browser.hosted.inspect" || (requestedInteraction && item.name === "browser.hosted.interact"))
    .map((item) => item.name);
  const requestId = "wa-browser-" + Date.now() + "-" + Math.random().toString(16).slice(2, 8);
  const request = {
    version: "john.request.v1",
    request_id: requestId,
    principal: { id: config.principal_id || "principal:jhn" },
    mandate: { id: config.mandate_id || "mandate:agent-jhn-whatsapp", version: String(config.mandate_version || "1") },
    budget: { id: "budget:" + requestId },
    execution_budget: {
      max_steps: 5,
      max_tool_calls: 3,
      max_subagents: 0,
      max_elapsed_ms: 30000,
      max_external_effects: 0,
      max_internal_effects: requestedInteraction ? 2 : 0,
    },
    exposure: requestedInteraction ? "bounded" : "read_only",
    capability: "browser.hosted.session",
    input: { prompt: userText },
    handler: {
      id: "openai.step_reasoner",
      kind: "step_reasoner",
      model: process.env.AGENT_JHN_WHATSAPP_OPENAI_MODEL || "gpt-5.6-sol",
      allowed_capabilities: allowedCapabilities,
      confirmed_capabilities: [],
    },
  };
  const events = await runJohnRequest(request, {
    env: process.env,
    apiKey,
    capabilities,
    allowedCapabilities,
    maxInternalEffects: requestedInteraction ? 2 : 0,
  });
  const completed = events.find((item) => item.type === "john.run.completed");
  const failed = events.find((item) => item.type === "john.run.failed");
  const failedData = failed?.data?.data || failed?.data || {};
  const answer = String(completed?.data?.result?.text || failedData.text || failedData.yield?.semantic_yield || "").trim();
  return {
    ...base,
    text: answer || "Je n’ai pas pu compléter la demande de navigateur. Vérifie que le pont Fracta2 et son extension sont connectés.",
    stub: !completed,
    browser_task: true,
    browser_request_id: requestId,
    browser_trace: {
      status: completed ? "completed" : "failed",
      capabilities: events.filter((item) => item.type === "john.tool.requested").map((item) => item.data?.capability).filter(Boolean),
    },
  };
}

async function buildGuideDraft(normalized, config, options, questionAnalysis, userText) {
  // COP turn packet (WhatsApp treatment). Guide HTTP may open its own COP packet;
  // we do not re-import Guide spend lines here (anti double-count).
  const turnAcct = await openSurfaceTurnPacket({
    surface: "whatsapp",
    question: userText,
    locale: questionAnalysis.locale,
    instance_id: "agent:jhn:whatsapp",
    ...(options.packetEntry?{payload:{cps_entry:{status:options.packetEntry.status,work_refs:options.packetEntry.work_refs,receipt_id:options.packetEntry.receipt_id??null}}}:{}),
  });
  const rootPacket = turnAcct.ok ? turnAcct.packet : null;
  const cop = turnAcct.ok ? turnAcct.cop : null;
  options = { ...options, cop_root_packet: rootPacket, cop };

  let guideResult = null;
  const guideUrl = String(
    options.guideUrl ||
    process.env.AGENT_JHN_WHATSAPP_GUIDE_URL ||
    "http://127.0.0.1:8791/guide/chat",
  );
  const guideTimeoutMs = boundedTimeoutMs(
    options.guideTimeoutMs ?? process.env.AGENT_JHN_WHATSAPP_GUIDE_TIMEOUT_MS,
    8000,
  );
  const guideStartedAt = Date.now();
  try {
    const response = await fetch(guideUrl, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        question: userText,
        locale: questionAnalysis.locale,
        web_search: questionAnalysis.needsCurrentWeb,
        ...(!questionAnalysis.needsCurrentWeb ? {synthesis_policy:"documentary_only"} : {}),
        surface: "agent-john",
      }),
      signal: AbortSignal.timeout(guideTimeoutMs),
    });
    if (response.ok) {
      guideResult = await response.json();
      // Link to Guide's COP packet id if present (lineage reference only — no spend copy).
      if (rootPacket && guideResult?.cognitive_packet?.packet_id) {
        rootPacket.payload = {
          ...(rootPacket.payload || {}),
          guide_packet_id: guideResult.cognitive_packet.packet_id,
          guide_consolidated_spend_usd: guideResult.cognitive_packet.consolidated_spend,
        };
      }
    } else {
      const error = new Error("Guide retrieval returned an error response");
      emitCognitiveError(options, error, {
        provider: "cogentia-guide", stage: "retrieval_response", endpoint_host: hostOf(guideUrl),
        elapsed_ms: Date.now() - guideStartedAt, timeout_ms: guideTimeoutMs, http_status: response.status,
      });
    }
  } catch (error) {
    emitCognitiveError(options, error, {
      provider: "cogentia-guide", stage: "retrieval_request", endpoint_host: hostOf(guideUrl),
      elapsed_ms: Date.now() - guideStartedAt, timeout_ms: guideTimeoutMs, timed_out: isTimeoutError(error),
    });
  }

  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  // Prefer quality-first default (sol > terra > mini). Host drop-in may override.
  const models = apiKey ? [
    process.env.AGENT_JHN_WHATSAPP_OPENAI_MODEL || "gpt-5.6-sol",
    process.env.AGENT_JHN_WHATSAPP_OPENAI_FALLBACK_MODEL || "gpt-5.6-terra",
  ].filter((model, index, all) => model && all.indexOf(model) === index) : [];
  const engine = createAnswerEngine({
    retrieve: async () => withPacketEntryEvidence(guideResult,options.packetEntry),
    synthesizers: models.map((model) => ({
      provider: "openai",
      model,
      synthesize: async ({ retrieval, analysis, evidence }) => requestOpenAiModelDraft(
        userText, retrieval, analysis, evidence, apiKey, model, options,
      ),
    })),
    extractFallback: retrieval => retrieval?.answer || "",
    onDiagnostic: diagnostics => {
      if (typeof options.onCognitiveError === "function") {
        options.onCognitiveError(new Error("answer core diagnostic"), diagnostics);
      }
    },
  });
  const answerResult = await engine.answer({
    text: userText,
    locale: questionAnalysis.locale,
    channel: "short_messages",
    maxChars: 1600,
    conversationId: normalized?.conversation_id || null,
  });
  if (answerResult.ok && answerResult.answer) {
    const syncDraft = buildDeterministicDraft(normalized, config, options);
    const kys = describeKysInjection(options, process.env);
    const cognitive_packet = rootPacket && cop
      ? projectTurnAccounting(rootPacket, cop)
      : guideResult?.cognitive_packet || null;
    return {
      ...syncDraft,
      text: formatOutboundText(answerResult.answer, {
        audience: syncDraft.audience,
        locale: syncDraft.locale,
        noticeUrl: config.notice_url || DEFAULT_NOTICE_URL,
        phoneOrJid: localeHintOf(normalized, config),
        hasRecentDisclosure: options.hasRecentDisclosure,
        hasRecentEmailContact: options.hasRecentEmailContact,
      }),
      provenance_class: answerResult.provider === "extractive-fallback"
        ? "s7-cognitive-retrieval"
        : guideResult ? "openai-corpus-grounded" : "openai-direct",
      sources: answerResult.sources,
      stub: false,
      agent_brief_injected: shouldInjectAgentBrief(process.env, options),
      kys_grant: kys,
      cognitive_packet,
      ...(answerResult.packet_selection?{packet_selection:answerResult.packet_selection}:{}),
      prompt_tokens: answerResult.prompt_tokens,
      completion_tokens: answerResult.completion_tokens,
    };
  }
  const empty = buildDeterministicDraft(normalized, config, options);
  if (rootPacket && cop) empty.cognitive_packet = projectTurnAccounting(rootPacket, cop);
  return empty;
}

async function buildLibrarianDraft(normalized, config, options, questionAnalysis, userText) {
  const startedAt = Date.now();
  let librarian;
  try {
    librarian = await invokeLibrarian(userText, questionAnalysis, options);
  } catch (error) {
    emitCognitiveError(options, error, {
      provider: "corpus-librarian",
      stage: "librarian_request",
      endpoint_host: hostOf(gatewayBaseUrl(options)),
      elapsed_ms: Date.now() - startedAt,
      timed_out: isTimeoutError(error),
    });
    return {
      ...buildDeterministicDraft(normalized, config, options),
      retrieval_mode: "librarian",
    };
  }

  if (librarian?.ok && librarian.answer) {
    const syncDraft = buildDeterministicDraft(normalized, config, options);
    const kys = describeKysInjection(options, process.env);
    return {
      ...syncDraft,
      text: formatOutboundText(librarian.answer, {
        audience: syncDraft.audience,
        locale: syncDraft.locale,
        noticeUrl: config.notice_url || DEFAULT_NOTICE_URL,
        phoneOrJid: localeHintOf(normalized, config),
        hasRecentDisclosure: options.hasRecentDisclosure,
        hasRecentEmailContact: options.hasRecentEmailContact,
      }),
      provenance_class: librarian.provider === "extractive-fallback"
        ? "librarian-extractive"
        : "librarian-corpus-grounded",
      sources: normalizeDraftSources(librarian.sources),
      stub: false,
      retrieval_mode: "librarian",
      librarian: summarizeLibrarian(librarian),
      ...(librarian.packet_selection?{packet_selection:librarian.packet_selection}:{}),
      agent_brief_injected: shouldInjectAgentBrief(process.env, options),
      kys_grant: kys,
    };
  }

  emitCognitiveError(options, new Error("librarian produced no answer"), {
    provider: "corpus-librarian",
    stage: "librarian_empty",
    endpoint_host: hostOf(gatewayBaseUrl(options)),
    elapsed_ms: Date.now() - startedAt,
  });
  return {
    ...buildDeterministicDraft(normalized, config, options),
    retrieval_mode: "librarian",
    librarian: librarian ? summarizeLibrarian(librarian) : { ok: false },
  };
}

async function runLibrarianShadow(userText, questionAnalysis, options) {
  const startedAt = Date.now();
  try {
    const librarian = await invokeLibrarian(userText, questionAnalysis, options);
    return {
      ...summarizeLibrarian(librarian),
      elapsed_ms: Date.now() - startedAt,
    };
  } catch (error) {
    emitCognitiveError(options, error, {
      provider: "corpus-librarian",
      stage: "shadow_librarian",
      endpoint_host: hostOf(gatewayBaseUrl(options)),
      elapsed_ms: Date.now() - startedAt,
      timed_out: isTimeoutError(error),
    });
    return {
      ok: false,
      path: "librarian_c",
      error_name: String(error?.name || "Error").slice(0, 80),
      error_code: safeToken(error?.code),
      elapsed_ms: Date.now() - startedAt,
    };
  }
}

async function invokeLibrarian(userText, questionAnalysis, options) {
  const answerFn = typeof options.answerWithLibrarian === "function"
    ? options.answerWithLibrarian
    : defaultAnswerWithLibrarian;
  const apiKey = String(options.apiKey ?? process.env.OPENAI_API_KEY ?? "").trim();
  const model = String(
    options.model ||
    process.env.AGENT_JHN_WHATSAPP_OPENAI_MODEL ||
    "gpt-5.6-sol",
  );
  return answerFn(
    {
      question: userText,
      text: userText,
      locale: questionAnalysis.locale,
      channel: "whatsapp",
    },
    {
      baseUrl: gatewayBaseUrl(options),
      fetch: options.fetch,
      tools: options.librarianTools,
      apiKey,
      model,
      mode: options.librarianSearchMode || "keyword",
      maxChars: options.maxChars || 1200,
      channel: "whatsapp",
      preferOpen: options.preferOpen === true,
      openTopK: options.openTopK,
      searchLimit: options.searchLimit,
      minOpenChars: options.minOpenChars,
      toolTimeoutMs: options.toolTimeoutMs,
      synthTimeoutMs: options.synthTimeoutMs,
      synthesizer: options.synthesizer,
      injectAgentBrief: options.injectAgentBrief,
      agentBriefText: options.agentBriefText,
      agentBriefPath: options.agentBriefPath,
      packetEntry: options.packetEntry,
    },
  );
}

function gatewayBaseUrl(options = {}) {
  return String(
    options.gatewayUrl ||
    process.env.AGENT_JHN_WHATSAPP_GATEWAY_URL ||
    process.env.COGENTIA_CONTEXT_GATEWAY_URL ||
    "http://127.0.0.1:8790",
  ).replace(/\/$/, "");
}

function summarizeLibrarian(librarian) {
  if (!librarian || typeof librarian !== "object") {
    return { ok: false, path: "librarian_c" };
  }
  const sourceIds = [];
  for (const source of normalizeDraftSources(librarian.sources)) {
    const id = typeof source === "string" ? source : source?.source_id;
    if (id) sourceIds.push(String(id).slice(0, 240));
  }
  for (const id of librarian.packet?.source_ids || []) {
    const value = String(id || "").slice(0, 240);
    if (value && !sourceIds.includes(value)) sourceIds.push(value);
  }
  return {
    ok: Boolean(librarian.ok && librarian.answer),
    path: librarian.path || "librarian_c",
    provider: librarian.provider || null,
    model: librarian.model || null,
    answer_length: String(librarian.answer || "").length,
    source_ids: sourceIds.slice(0, 20),
    explore: librarian.explore || null,
    latency_ms: Number.isFinite(librarian.latencyMs) ? librarian.latencyMs : null,
    coverage: librarian.packet?.coverage || null,
  };
}

function normalizeDraftSources(sources) {
  if (!Array.isArray(sources)) return [];
  return sources.filter(Boolean).slice(0, 20);
}

async function requestOpenAiModelDraft(
  userText, guideResult, analysis, evidence, apiKey, model, draftOptions = {},
) {
  const corpusContext = buildCorpusContext(evidence);
  const timeoutMs = 15000;
  const systemMessages = buildWhatsAppRepresentationMessages(analysis, {
    ...draftOptions,
    maxChars: draftOptions.maxChars || 1200,
    currentInformationVerified: Boolean(evidence?.current_information_verified),
  });
  const judgmentMessage=packetJudgmentSynthesis(draftOptions.packetEntry);
  const messages = [
    ...systemMessages,
    ...(judgmentMessage?[judgmentMessage]:[]),
    ...(corpusContext ? [{ role: "system", content: `Public corpus excerpts:\n${corpusContext}` }] : []),
    { role: "user", content: userText },
  ];
  let response;
  response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_completion_tokens: judgmentMessage?1100:700,
        ...(judgmentMessage?{response_format:{type:"json_object"}}:{}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error("OpenAI synthesis returned an error response");
    error.code = safeToken(body?.error?.code || body?.error?.type) || "OPENAI_HTTP_ERROR";
    error.http_status = response.status;
    throw error;
  }
  const content = String(body?.choices?.[0]?.message?.content || "").trim();
  const prompt_tokens = Number(body?.usage?.prompt_tokens) || 0;
  const completion_tokens = Number(body?.usage?.completion_tokens) || 0;
  const request_id = response.headers.get("x-request-id");

  // COP: WhatsApp own synthesis spend on a downstream packet (not Guide's packet).
  // Guide HTTP records its own spend in mcp-cogentia — do not copy those lines here.
  const rootPacket = draftOptions.cop_root_packet || null;
  const cop = draftOptions.cop || null;
  if (rootPacket && cop && (prompt_tokens || completion_tokens || content)) {
    try {
      const spawned = await spawnSurfaceDownstream(rootPacket, cop, {
        spawn_reason: "whatsapp_synthesis",
        step: "synthesis",
        instance_id: "agent:jhn:whatsapp",
      });
      const spendPacket = spawned.ok && spawned.packet ? spawned.packet : rootPacket;
      const recorded = recordPacketProviderSpend(spendPacket, cop, {
        provider: "openai",
        model,
        prompt_tokens: prompt_tokens || Math.ceil(JSON.stringify(messages).length / 4),
        completion_tokens: completion_tokens || Math.ceil(content.length / 4),
        request_id,
        capability: "ai/chat-completion",
        surface: "whatsapp",
        hop: { route_reason: "whatsapp_synthesis" },
        allow_empty: true,
      });
      // Await durable index (event + packet_spend + postings) so short smokes don't race.
      if (recorded?.persistPromise) {
        await recorded.persistPromise.catch(() => null);
      }
    } catch {
      /* accounting must not break answers */
    }
  }

  return {
    ...parsePacketJudgmentSynthesis(content,draftOptions.packetEntry),
    model,
    sources: guideResult?.sources || [],
    finish_reason: body?.choices?.[0]?.finish_reason,
    prompt_tokens,
    completion_tokens,
    reasoning_tokens: body?.usage?.completion_tokens_details?.reasoning_tokens,
    request_id,
  };
}

function buildCorpusContext(evidence) {
  return (evidence?.claims || []).map((item) => {
    const sourceId = String(item?.source_id || "source").slice(0, 240);
    const text = String(item?.text || "").replace(/\s+/g, " ").trim().slice(0, 1800);
    return text ? `[${sourceId}]\n${text}` : "";
  }).filter(Boolean).join("\n\n").slice(0, 10000);
}

function emitCognitiveError(options, error, details) {
  if (typeof options.onCognitiveError === "function") {
    options.onCognitiveError(error, safeCognitiveDiagnostics(error, details));
  }
}

export function safeCognitiveDiagnostics(error, details = {}) {
  return {
    provider: details.provider || "unknown",
    stage: details.stage || "unknown",
    model: details.model || null,
    endpoint_host: details.endpoint_host || null,
    elapsed_ms: Number.isFinite(details.elapsed_ms) ? details.elapsed_ms : null,
    timeout_ms: Number.isFinite(details.timeout_ms) ? details.timeout_ms : null,
    timed_out: Boolean(details.timed_out),
    http_status: Number.isInteger(details.http_status) ? details.http_status : null,
    provider_error_code: safeToken(details.provider_error_code),
    request_id: /^req_[A-Za-z0-9_-]{1,120}$/.test(String(details.request_id || "")) ? details.request_id : null,
    processing_ms: Number.isFinite(details.processing_ms) ? details.processing_ms : null,
    finish_reason: safeToken(details.finish_reason),
    prompt_tokens: numberOrNull(details.prompt_tokens),
    completion_tokens: numberOrNull(details.completion_tokens),
    reasoning_tokens: numberOrNull(details.reasoning_tokens),
    error_name: String(error?.name || "Error").slice(0, 80),
    error_code: safeToken(error?.code),
  };
}

function isTimeoutError(error) {
  return error?.name === "TimeoutError" || error?.name === "AbortError" || error?.code === "ETIMEDOUT";
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeToken(value) {
  const token = String(value || "").trim();
  return /^[A-Za-z0-9_.-]{1,80}$/.test(token) ? token : null;
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname || null;
  } catch {
    return null;
  }
}

function boundedTimeoutMs(value, fallback = 8000) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(1000, Math.min(Math.trunc(number), 120000));
}

function localeHintOf(normalized, config) {
  return (
    config.allowed_self_jid ||
    normalized?.remote_jid ||
    normalized?.remote_phone_digits ||
    ""
  );
}

function summarizeInbound(text) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.length <= 120) return s;
  return `${s.slice(0, 117)}…`;
}
