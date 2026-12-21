const DEFAULT_AI_ROUTER_URL = "http://127.0.0.1:8880";
const DEFAULT_TIMEOUT_MS = 15000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 120000;

export function createAiRouterClient(options = {}) {
  const baseUrl = normalizeAiRouterUrl(options.baseUrl || process.env.COGENTIA_AI_ROUTER_URL || DEFAULT_AI_ROUTER_URL);
  const apiKey = String(options.apiKey ?? process.env.COGENTIA_AI_ROUTER_API_KEY ?? "");
  const timeoutMs = boundedInteger(options.timeoutMs ?? process.env.COGENTIA_AI_ROUTER_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("AI router client requires fetch");

  async function request(route, requestOptions = {}) {
    const url = new URL(route, baseUrl);
    const headers = {
      Accept: "application/json",
      ...(requestOptions.body ? { "Content-Type": "application/json" } : {}),
      ...(requestOptions.headers || {}),
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    let response;
    try {
      response = await fetchImpl(url, {
        method: requestOptions.method || "GET",
        headers,
        body: requestOptions.body ? JSON.stringify(requestOptions.body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return {
        ok: false,
        status: 0,
        error: "ai_router_unavailable",
        message: error.message,
        router: publicRouterInfo(baseUrl),
      };
    }

    const contentType = response.headers.get("content-type") || "";
    const textBody = await response.text().catch(() => "");
    // Magistral's current reference pilot emits JSON on /service-info,
    // /v1/models and completion routes with Content-Type: text/plain.
    // Parse only bounded, JSON-shaped payloads, preserving real text/SSE.
    let body = textBody;
    const maybeJson = textBody.trimStart();
    if ((contentType.includes("json") || (
      textBody.length <= 2_000_000 &&
      (maybeJson.startsWith("{") || maybeJson.startsWith("[")))) &&
      textBody.length <= 2_000_000) {
      try { body = JSON.parse(textBody); }
      catch { body = contentType.includes("json") ? null : textBody; }
    }

    if (!response.ok) {
      // A local ChatGPT provider must not recursively invoke itself. Its
      // suspended reference belongs to the machine that issued the API call.
      // Forward the reference intact so the MCP consumer can create/handle
      // a governed Cogentia continuation when judgment is actually required.
      if (response.status === 409 && body?.error?.code === "local_continuation_required" &&
          typeof body.error?.continuation?.id === "string") {
        return {
          ok: false,
          status: 409,
          error: "continuation_required",
          continuation: body.error.continuation,
          message: body.error.message || "local_provider_continuation",
          router: publicRouterInfo(baseUrl),
        };
      }
      return {
        ok: false,
        status: response.status,
        error: "ai_router_http_error",
        message: typeof body === "object" && body ? (body.error?.message || body.message || body.error || response.statusText) : (body || response.statusText),
        router: publicRouterInfo(baseUrl),
      };
    }

    return {
      ok: true,
      status: response.status,
      body,
      router: publicRouterInfo(baseUrl),
    };
  }

  return {
    baseUrl,
    publicInfo: () => publicRouterInfo(baseUrl),
    health: async () => {
      const legacy = await request("/health");
      // The current Magistral reference pilot advertises /service-info
      // instead of /health. A 404 is a protocol mismatch, not a dead router.
      if (legacy.status !== 404) return legacy;
      const identity = await request("/service-info");
      if (!identity.ok) return identity;
      const body = identity.body;
      // Never treat arbitrary JSON or a proxy 200 as proof of a router.
      if (!body || body.protocol !== "cogentia.service-identity/v1" ||
          body.service?.id !== "magistral" ||
          body.service?.role !== "capability-router" ||
          !Array.isArray(body.interfaces) || !Array.isArray(body.capabilities)) {
        return {
          ok: false,
          status: 502,
          error: "ai_router_identity_unverified",
          router: publicRouterInfo(baseUrl),
        };
      }
      const routes = new Set(body.interfaces
        .map(item => typeof item?.href === "string" ? item.href : ""));
      const advertisedChat = body.capabilities.some(item =>
        item && typeof item === "object" && item.id !== "embeddings" &&
        typeof item.adapter === "string" && item.adapter !== "openai-embeddings");
      const advertisedEmbeddings = body.capabilities.some(item =>
        item && item.id === "embeddings" && item.enabled === true);
      // Identity is not readiness. Use the advertised metrics interface
      // without issuing a billable inference or exposing provider messages.
      const metrics = routes.has("/v1/magistral/metrics")
        ? await request("/v1/magistral/metrics") : null;
      const chatIds = body.capabilities.filter(item => item && item.id !== "embeddings"
        && typeof item.adapter === "string" && item.adapter !== "openai-embeddings")
        .map(item => item.id);
      const nodes = metrics?.ok && Array.isArray(metrics.body?.nodes)
        ? metrics.body.nodes : [];
      const matched = chatIds.map(id => nodes.find(node => node?.id === id));
      const allBlocked = matched.length > 0 && matched.every(node =>
        node && ["exhausted", "disabled"].includes(node.status));
      const readiness = allBlocked ? "all_chat_nodes_blocked"
        : matched.length && matched.every(Boolean) ? "registry_observed"
        : "advertised_only";
      return {
        ok: true,
        status: 200,
        router: publicRouterInfo(baseUrl),
        body: {
          chat_readiness: readiness,
          service: "magistral",
          status: "ok",
          mode: "service_info_fallback",
          capabilities: {
            chat_completions: routes.has("/v1/chat/completions") && advertisedChat && !allBlocked,
            embeddings: routes.has("/v1/embeddings") && advertisedEmbeddings,
          },
        },
      };
    },
    models: () => request("/v1/models"),
    chatCompletions: payload => request("/v1/chat/completions", {
      method: "POST", body: payload,
      headers: (() => {
        const chain = payload?._continuation_call_chain || payload?._cogentia_call_chain;
        if (typeof chain !== "string" || !/^[a-zA-Z0-9_,.:/-]{1,256}$/.test(chain))return {};
        return {
          "X-Continuation-Call-Chain": chain,
          ...(payload?._cogentia_call_chain === chain
            ? { "X-Cogentia-Call-Chain": chain } : {}),
        };
      })(),
    }),
    embeddings: payload => request("/v1/embeddings", { method: "POST", body: payload }),
  };
}

/**
 * Interpret AI-router /health body for chat vs embeddings readiness.
 * Explicit false wins (llm:false, capabilities.chat_completions:false).
 * When fields are absent, assume chat is available if the router itself is up.
 */
export function interpretRouterCapabilities(body = {}) {
  const caps = body && typeof body === "object" && body.capabilities && typeof body.capabilities === "object"
    ? body.capabilities
    : {};

  let chatAvailable = true;
  let chatReason = "assumed";

  if (caps.chat_completions === true || caps.chat === true || caps.magistral_router === true) {
    chatAvailable = true;
    chatReason = "chat_capability_true";
  } else if (caps.chat_completions === false || caps.chat === false) {
    chatAvailable = false;
    chatReason = "chat_capability_false";
  } else if (body && body.llm === false) {
    chatAvailable = false;
    chatReason = "llm_false";
  } else if (body && body.llm === true) {
    chatAvailable = true;
    chatReason = "llm_true";
  }

  let embeddingsAvailable = true;
  let embeddingsReason = "assumed";
  if (caps.embeddings === false) {
    embeddingsAvailable = false;
    embeddingsReason = "embeddings_capability_false";
  } else if (caps.embeddings === true) {
    embeddingsAvailable = true;
    embeddingsReason = "embeddings_capability_true";
  }

  return {
    chat: { available: chatAvailable, reason: chatReason },
    embeddings: { available: embeddingsAvailable, reason: embeddingsReason },
    capabilities: caps,
    llm: body && Object.hasOwn(body, "llm") ? Boolean(body.llm) : undefined,
    mode: body && body.mode != null ? String(body.mode) : undefined,
  };
}

export async function aiRouterHealth(options = {}) {
  const client = createAiRouterClient(options);
  const health = await client.health();
  if (!health.ok) {
    return {
      ok: false,
      available: false,
      service: "ai-router",
      router: health.router,
      status: health.status,
      error: health.error,
      message: health.message,
      chat: { available: false, reason: health.error || "ai_router_unavailable" },
      embeddings: { available: false, reason: health.error || "ai_router_unavailable" },
    };
  }
  const body = health.body && typeof health.body === "object" ? health.body : {};
  const interpreted = interpretRouterCapabilities(body);
  return {
    ok: true,
    available: true,
    service: body.service || "ai-router",
    router: health.router,
    status: health.status,
    capabilities: {
      ...interpreted.capabilities,
      chat_completions: interpreted.chat.available,
      embeddings: interpreted.embeddings.available,
    },
    chat: { ...interpreted.chat, ...(body.chat_readiness ? { readiness: body.chat_readiness } : {}),
      ...(body.chat_readiness === "all_chat_nodes_blocked" ? { reason: body.chat_readiness } : {}) },
    embeddings: interpreted.embeddings,
    llm: interpreted.llm,
    mode: interpreted.mode,
    health: sanitizeHealthBody(body),
  };
}

function sanitizeHealthBody(body) {
  const forbidden = new Set(["api_key", "apiKey", "authorization", "token", "secret"]);
  const sanitized = {};
  for (const [key, value] of Object.entries(body || {})) {
    if (forbidden.has(key)) continue;
    if (typeof value === "string" && value.length > 200) continue;
    sanitized[key] = value;
  }
  return sanitized;
}

function normalizeAiRouterUrl(value) {
  const url = new URL(String(value || DEFAULT_AI_ROUTER_URL));
  if (!new Set(["http:", "https:"]).has(url.protocol)) {
    throw new Error("COGENTIA_AI_ROUTER_URL must be an HTTP(S) URL");
  }
  if (url.username || url.password) {
    throw new Error("COGENTIA_AI_ROUTER_URL must not embed credentials");
  }
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  url.search = "";
  url.hash = "";
  return url;
}

function publicRouterInfo(url) {
  return {
    origin: url.origin,
    loopback: isLoopbackHost(url.hostname),
  };
}

function isLoopbackHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(parsed, max)) : fallback;
}
