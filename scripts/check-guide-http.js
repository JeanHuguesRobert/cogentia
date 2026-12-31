#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const daemonPort = await freePort();
const mcpPort = await freePort();
const daemonBase = `http://127.0.0.1:${daemonPort}`;
const mcpBase = `http://127.0.0.1:${mcpPort}`;
const seenEntries = [];
const seenPackQueries = [];
const seenPackBatches = [];
const seenChatPayloads = [];
const seenOpenRouterPayloads = [];
const seenPlannerPayloads = [];
const seenMagistralPayloads = [];
const seenOrientationQueries = [];
const provenanceRevision = "a".repeat(40);
const provenanceUrl = "https://github.com/JeanHuguesRobert/barons-Mariani/blob/" + provenanceRevision + "/identity/INTENT_KERNEL.md#L81-L104";
const provenanceId = "barons-Mariani:identity/INTENT_KERNEL.md@" + provenanceRevision + "#L81-L104";
let seenBrave = 0;

const daemon = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", daemonBase);
  seenEntries.push(String(req.headers["x-cogentia-entry"] || ""));
  if (req.method === "GET" && url.pathname === "/api/context/health") {
    return sendJson(res, 200, { ok: true, service: "mock-context-gateway" });
  }
  if (req.method === "GET" && url.pathname === "/api/context/pack") {
    seenPackQueries.push(url.searchParams.get("q") || "");
    return sendJson(res, 200, mockPack(url.searchParams.get("q") || ""));
  }
  if (req.method === "POST" && url.pathname === "/api/context/pack-batch") {
    const payload = JSON.parse(await readBody(req) || "{}");
    const queries = Array.isArray(payload.queries) ? payload.queries : [];
    seenPackBatches.push(queries);
    return sendJson(res, 200, {
      ok: true,
      strategy: "context-pack-batch-v1",
      packs: queries.map(query => ({ query, ...mockPack(query) })),
    });
  }
  if (req.method === "GET" && url.pathname === "/api/context/orient") {
    const query = url.searchParams.get("q") || "";
    seenOrientationQueries.push(query);
    const anchor = mockOrientationAnchor(query);
    if (anchor) {
      return sendJson(res, 200, {
        ok: true,
        schema: "cogentia.orientation.v1",
        query,
        sufficiency: { status: "structurally_exhausted" },
        read_first: [anchor],
      });
    }
    return sendJson(res, 200, { ok: false, error: "no_structural_route" });
  }
  if (req.method === "GET" && url.pathname === "/api/context/lines") {
    const ref = url.searchParams.get("ref") || "";
    if (ref === "barons-Mariani:identity/INTENT_KERNEL.md" &&
        url.searchParams.get("revision") === provenanceRevision) {
      assert.equal(url.searchParams.get("start"), "81");
      assert.equal(url.searchParams.get("end"), "104");
      return sendJson(res, 200, { ok:true, view:"public", source_kind:"published_git_blob",
        revision:provenanceRevision, blob_id:"b".repeat(40), content_sha256:"c".repeat(64),
        source_id:provenanceId, github_url:provenanceUrl, start_line:81, end_line:104,
        text:"VERIFIED_ORIGINAL_DECLARATION: solidarity and human cooperation." });
    }
    const anchor = mockOrientationAnchorForRef(ref);
    if (anchor) {
      return sendJson(res, 200, {
        ok: true,
        source_id: `${anchor.repo}:${anchor.path}#L1-L8`,
        view: "public",
        text: anchor.text,
      });
    }
    return sendJson(res, 404, { ok: false, error: "not_found" });
  }
  if (req.method === "GET" && url.pathname === "/brave") {
    seenBrave += 1;
    return sendJson(res, 200, {
      web: {
        results: [{
          title: "Current FractaVolta web note",
          url: "https://example.invalid/fractavolta-current",
          description: "A bounded current web result for the Guide.",
        }],
      },
    });
  }
  if (req.method === "POST" && url.pathname === "/openrouter/chat/completions") {
    const payload = JSON.parse(await readBody(req) || "{}");
    seenOpenRouterPayloads.push(payload);
    if (!String(payload.model || "").endsWith(":free")) {
      return sendJson(res, 402, {
        error: { type: "insufficient_credits", message: "mock paid OpenRouter credit limit" },
      });
    }
    const userMessage = String(payload.messages?.findLast?.(message => message.role === "user")?.content || "");
    if (/incomplete/i.test(userMessage)) {
      return sendJson(res, 200, {
        id: "chatcmpl_mock_openrouter_free_incomplete",
        object: "chat.completion",
        model: payload.model,
        choices: [{
          index: 0,
          message: { role: "assistant", content: "Partial" },
          finish_reason: "length",
        }],
      });
    }
    return sendJson(res, 200, {
      id: "chatcmpl_mock_openrouter_free",
      object: "chat.completion",
      model: payload.model,
      choices: [{
        index: 0,
        message: {
          role: "assistant",
          content: "The public corpus explains FractaVolta through its cited sources [mock:README.md#L1-L4].",
        },
        finish_reason: "stop",
      }],
    });
  }
  if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
    const payload = JSON.parse(await readBody(req) || "{}");
    if (req.headers["x-cogentia-provider"] === "magistral") {
      seenMagistralPayloads.push(payload);
      assert.equal(req.headers.authorization, "Bearer mock-magistral-key");
    }
    if (payload.metadata?.purpose === "guide_planner") {
      seenPlannerPayloads.push(payload);
      return sendJson(res, 200, {
        id: "chatcmpl_mock_planner",
        object: "chat.completion",
        model: payload.model,
        choices: [{
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              objective: "Find public FractaVolta orientation sources.",
              queries: ["public Guide digital twin", "FractaVolta public Guide public instance twin"],
              notes: ["Use public corpus only."],
            }),
          },
          finish_reason: "stop",
        }],
        cogentia_context: {
          query: "planner",
          strategy: "context-disabled",
          sources: [],
          warnings: [],
        },
      });
    }
    if (payload.response_format?.type === "json_object") {
      const userPrompt = payload.messages?.findLast?.(m => m.role === "user")?.content || "";
      let intent = "search";
      let resolved_search_query = userPrompt;
      let visitor_name = null;
      if (/retry/i.test(userPrompt)) {
        intent = "control";
        resolved_search_query = "What is the FractaVolta public Guide digital twin?";
      }
      if (/name is/i.test(userPrompt) || /my name/i.test(userPrompt)) {
        intent = "conversational";
        resolved_search_query = null;
        visitor_name = "JHR";
      }
      return sendJson(res, 200, {
        id: "chatcmpl_mock_intent",
        object: "chat.completion",
        model: payload.model,
        choices: [{
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({ intent, resolved_search_query, visitor_name, detected_language: "en" }),
          },
          finish_reason: "stop",
        }],
      });
    }
    if (payload.stream) {
      const question = String(payload.messages?.findLast?.(message => message.role === "user")?.content || "");
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      if (/provider diagnostic sse/i.test(question)) {
        for (const content of [
          "Warning: Model metadata for gpt-6-luna not found. ",
          "{\"error\":{\"code\":\"model_not_found\",\"message\":\"The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account.\"}}",
        ]) {
          res.write(`data: ${JSON.stringify({
            id: "chatcmpl_mock_codex_provider_error_stream",
            object: "chat.completion.chunk",
            model: payload.model,
            choices: [{ delta: { content }, finish_reason: null }],
          })}\n\n`);
        }
        res.write("data: [DONE]\n\n");
        return res.end();
      }
      res.write(`data: ${JSON.stringify({
        id: "chatcmpl_mock_stream",
        object: "chat.completion.chunk",
        model: payload.model,
        choices: [{ index: 0, delta: { content: "FractaVolta is explained " }, finish_reason: null }],
      })}\n\n`);
      res.write(`event: magistral_trace\ndata: ${JSON.stringify({
        protocol: "magistral.public-trace/v1",
        step: "acp.session_update",
        kind: "tool_call_update",
        status: "completed",
      })}\n\n`);
      res.write(`data: ${JSON.stringify({
        id: "chatcmpl_mock_stream",
        object: "chat.completion.chunk",
        model: payload.model,
        choices: [{ index: 0, delta: { content: "through the public corpus [1]." }, finish_reason: "stop" }],
      })}\n\ndata: [DONE]\n\n`);
      return res.end();
    }
    seenChatPayloads.push(payload);
    const question = String(payload.messages?.findLast?.(message => message.role === "user")?.content || "");
    if (/provider diagnostic contract/i.test(question)) {
      return sendJson(res, 200, {
        id: "chatcmpl_mock_codex_provider_error",
        object: "chat.completion",
        model: payload.model,
        choices: [{
          index: 0,
          message: {
            role: "assistant",
            content: "Warning: Model metadata for gpt-6-luna not found. {\"error\":{\"code\":\"model_not_found\",\"message\":\"The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account.\"}}",
          },
          finish_reason: "stop",
        }],
      });
    }
    if (/fallback/i.test(question)) {
      return sendJson(res, 502, {
        error: { type: "ai_router_unavailable", message: "mock router down" },
        cogentia_context: mockPack(question),
      });
    }
    return sendJson(res, 200, {
      id: "chatcmpl_mock_guide",
      object: "chat.completion",
      model: payload.model,
      choices: [{
        index: 0,
        message: {
          role: "assistant",
          content: "FractaVolta is explained through the public corpus [1].",
        },
        finish_reason: "stop",
      }],
      cogentia_context: {
        query: question,
        pack_hash: "pack_mock",
        index_hash: "index_mock",
        retrieval_policy_version: "mock-v1",
        sources: mockPack(question).sources,
        warnings: [],
      },
    });
  }
  return sendJson(res, 404, { ok: false, error: "not_found" });
});

await listen(daemon, daemonPort);

const envDir = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-guide-env-"));
const envFile = path.join(envDir, ".env");
fs.writeFileSync(envFile, "COGENTIA_GUIDE_WEB_SEARCH_API_KEY=mock-brave-key\n", "utf8");

// Observe the actual HTTP child's module loading, not just the Core.
const loadLog = path.join(envDir, "s7-loads.jsonl");
const s7Modules = ["guide-s7-anchor.js", "frontmatter-validator.js"];
const handoffModules = ["john-handoff.js", "john-run.js", "john-handoff-transport.js"];
const watched = [...s7Modules, ...handoffModules];
const preload = `
import { registerHooks } from "node:module";
import { appendFileSync } from "node:fs";
const watched = ${JSON.stringify(watched)};
registerHooks({ load(url, context, next) {
  for (const name of watched) if (url.endsWith("/" + name))
    appendFileSync(${JSON.stringify(loadLog)}, JSON.stringify(name) + String.fromCharCode(10));
  return next(url, context);
}});
`;
const observedLoads = () => fs.existsSync(loadLog)
  ? fs.readFileSync(loadLog, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [];
const child = spawn(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(preload), "scripts/cogentia-mcp-http.js"], {
  cwd: root,
  env: {
    ...process.env,
    COGENTIA_DAEMON_URL: daemonBase,
    COGENTIA_GUIDE_MAGISTRAL_URL: daemonBase,
    MAGISTRAL_API_KEY: "mock-magistral-key",
    COGENTIA_GUIDE_AGENT_GATEWAY: "0",
    COGENTIA_GUIDE_SYNTHESIS_PROVIDER: "",
    COGENTIA_MCP_VIEW: "public",
    COGENTIA_MCP_JHN_MUTATE: "1",
    COGENTIA_MCP_JHN_TOKEN: "fixture-work-turn",
    COGENTIA_MCP_STANDING_MISSION_ENABLED: "0",
    COGENTIA_CORS_ORIGIN: "https://fractavolta.com,https://capable.acorsica.org,https://privai.acorsica.org",
    COGENTIA_GUIDE_ENV_FILE: envFile,
    COGENTIA_GUIDE_WEB_SEARCH_URL: `${daemonBase}/brave`,
    COGENTIA_GUIDE_S7_ANCHOR: "0",
    COGENTIA_REASONING_LOOP_V2: "true",
    COGENTIA_GUIDE_ALLOW_V2_PROBE: "true",
    OPENROUTER_API_KEY: "test-openrouter-key",
    COGENTIA_GUIDE_OPENROUTER_FREE_FALLBACK: "1",
    COGENTIA_OPENROUTER_BASE_URL: `${daemonBase}/openrouter`,
    PORT: String(mcpPort),
    COGENTIA_MCP_HOST: "127.0.0.1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let stderr = "";
child.stderr.on("data", chunk => { stderr += chunk; });
let observationLog="";child.stdout.on("data",chunk=>{observationLog+=chunk;});

try {
  await waitForMcp();
  assert.deepEqual(observedLoads(), [], "S7 provenance engine is not needed for HTTP readiness");

  const serviceInfoResponse = await fetch(`${mcpBase}/service-info`);
  assert.equal(serviceInfoResponse.status, 200);
  assert.equal(serviceInfoResponse.headers.get("server"), "Cogentia-Guide");
  assert.equal(serviceInfoResponse.headers.get("link"), '</service-info>; rel="describedby"; type="application/json"');
  const serviceInfo = await serviceInfoResponse.json();
  assert.equal(serviceInfo.protocol, "cogentia.service-identity/v1");
  assert.equal(serviceInfo.service.id, "cogentia-guide");
  const serviceInfoHead = await fetch(`${mcpBase}/service-info`, { method: "HEAD" });
  assert.equal(serviceInfoHead.status, 200);
  assert.equal(serviceInfoHead.headers.get("server"), "Cogentia-Guide");
  assert.equal(await serviceInfoHead.text(), "");

  const healthResponse = await fetch(`${mcpBase}/guide/health`, {
    headers: { Origin: "https://fractavolta.com" },
  });
  assert.equal(healthResponse.headers.get("access-control-allow-origin"), "https://fractavolta.com");
  for (const origin of ["https://capable.acorsica.org","https://privai.acorsica.org"]) {
    const preflight = await fetch(`${mcpBase}/guide/chat`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,accept",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
    assert.match(preflight.headers.get("access-control-allow-methods") || "", /POST/);
    assert.match(preflight.headers.get("access-control-allow-headers") || "", /Content-Type/i);
    assert.match(preflight.headers.get("vary") || "", /Origin/i);
  }
  for (const guideOrigin of ["https://2038.baronsmariani.org", "https://memoires.baronsmariani.org", "https://museum.baronsmariani.org", "https://cogentia.acorsica.org", "https://school.acorsica.org"]) {
    for (const route of ["/guide/chat", "/guide/prepare-act", "/mcp", "/guide/v1/chat/completions"]) {
      const pre = await fetch(mcpBase + route, {method:"OPTIONS",headers:{
        Origin:guideOrigin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type"}});
      assert.equal(pre.headers.get("access-control-allow-origin"),
        ["/guide/chat","/guide/prepare-act"].includes(route) ? guideOrigin : null);
      assert.doesNotMatch(pre.headers.get("access-control-allow-headers") || "", /authorization/i);
      assert.equal(pre.headers.get("access-control-allow-credentials"),null);
    }
  }
  const forbiddenOrigin = await fetch(`${mcpBase}/guide/chat`, {
    method: "OPTIONS", headers: { Origin: "https://untrusted.invalid", "Access-Control-Request-Method": "POST" },
  });
  assert.equal(forbiddenOrigin.status, 204);
  assert.equal(forbiddenOrigin.headers.get("access-control-allow-origin"), null);
  assert.match(forbiddenOrigin.headers.get("vary") || "", /Origin/i);
  const health = await healthResponse.json();
  assert.equal(health.service, "fractavolta-guide");
  assert.equal(health.mandate.instance_id, "fractavolta-public-guide");
  assert.equal(health.mandate.maturity, "infant");
  assert.equal(health.mandate.corpus_view, "public");
  assert.equal(health.context.daemon.service, "mock-context-gateway");
  assert.equal(health.context.planner_enabled, true);
  assert.equal(health.context.semantic_retrieval.state, "unknown");
  assert.equal(health.context.provider_adapters.magistral, true);

  const healthHead = await fetch(`${mcpBase}/guide/health`, { method: "HEAD" });
  assert.equal(healthHead.status, healthResponse.status);
  assert.equal(healthHead.headers.get("content-type"), healthResponse.headers.get("content-type"));
  assert.equal(await healthHead.text(), "");

  const toolsHead = await fetch(`${mcpBase}/tools`, { method: "HEAD" });
  assert.equal(toolsHead.status, 200);
  assert.equal(toolsHead.headers.get("content-type"), "application/json");
  assert.equal(await toolsHead.text(), "");

  const streamHead = await fetch(`${mcpBase}/sse`, { method: "HEAD" });
  assert.equal(streamHead.status, 405);
  assert.equal(streamHead.headers.get("allow"), "GET");
  assert.equal(await streamHead.text(), "");

  const chat = await postJson(`${mcpBase}/guide/chat`, {
    question: "What is the FractaVolta public Guide digital twin?",
    locale: "en",
  });
  assert.equal(chat.ok, true);
  assert.equal(chat.reasoning_loop?.protocol, "cogentia.agent_john_reasoning_loop.v2");
  assert.equal(chat.reasoning_loop?.surface, "fractavolta-public-guide");
  assert.equal(chat.reasoning_loop?.governed?.capability_calls, 3);
  assert.equal(chat.mode, "conversational");
  assert.equal(chat.mandate.surface, "web-guide");
  assert.match(chat.answer, /FractaVolta/);
  assert.match(chat.answer, /\[mock:README\.md#L1-L4\]/);
  assert.doesNotMatch(chat.answer, /\[1\]/);
  assert.equal(chat.sources[0].source_id, "mock:README.md#L1-L4");
  assert.equal(seenPackQueries.length, 0, "Guide should use pack-batch, not sequential GET /pack");
  assert.ok(batchQueryIncluded("What is the FractaVolta public Guide digital twin?"));
  assert.ok(
    batchQueryIncluded("public Guide digital twin") ||
    batchQueryIncluded("personal digital twin Guide public instance") ||
    batchQueryIncluded("Agent Brief Representing Jean Hugues Noël Robert")
  );
  assert.ok(seenChatPayloads[0].messages.some(message => /Public Guide retrieval run/.test(message.content)));
  assert.ok(seenMagistralPayloads.length > 0, "Guide should route chat through configured Magistral");
  assert.ok(seenChatPayloads[0].messages.every(message => !/Previous visitor question/.test(message.content)));
  assert.equal(chat.context.guide_retrieval.strategy, "guide-retrieval-run-v1");
  assert.ok(chat.context.guide_retrieval.source_ids.includes("mock:README.md#L1-L4"));
  assert.equal(chat.context.guide_retrieval.semantic.attempted, true);
  assert.equal(chat.context.guide_retrieval.semantic.sqlite_vec, true);
  assert.equal(chat.context.guide_retrieval.attempts[0].retrieval.sqlite_vec, true);
  assert.equal(chat.context.excerpts[0].source_id, "mock:README.md#L1-L4");
  assert.equal(chat.context.excerpts[0].text, "FractaVolta public context.");

  for (const expected of [
    ["What is DHITL?", "marenostrum", "research/DHITL.md", /democratic authority/i],
    ["What is the locality principle?", "cogentia", "research/locality_principle.md", /smallest sufficient locality/i],
    ["What is control/data plane separation?", "Inox", "research/concepts.md", /control plane/i],
  ]) {
    const [question, repo, sourcePath, excerpt] = expected;
    if (question === "What is DHITL?") {
      const legacy = await postJson(`${mcpBase}/guide/chat`, {
        question,
        locale: "en",
        reasoning_loop_v2: false,
      });
      assert.equal(legacy.reasoning_loop, undefined);
      assert.notEqual(legacy.sources[0]?.repo, "marenostrum");
    }
    const anchored = await postJson(`${mcpBase}/guide/chat`, { question, locale: "en" });
    assert.ok(seenOrientationQueries.includes(question));
    assert.equal(anchored.context.guide_retrieval.orientation.ok, true);
    assert.equal(anchored.context.guide_retrieval.s7.mode, "corpus_orient");
    assert.equal(anchored.sources[0].repo, repo);
    assert.equal(anchored.sources[0].path, sourcePath);
    assert.match(anchored.context.excerpts[0].text, excerpt);
  }

  const intentCountBeforePurpose = seenMagistralPayloads.filter(p => p.response_format?.type === "json_object").length;
  const purpose = await postJson(mcpBase + "/guide/chat", { question:"PURPOSE_PROVENANCE_PROBE What motivates the author?", locale:"en" });
  assert.equal(purpose.ok,true);
  assert.equal(purpose.sources[0].path,"CONVICTIONS.md");
  assert.equal(purpose.sources[1].source_id,provenanceId);
  assert.deepEqual(new Set(observedLoads()), new Set(s7Modules), "S7 provenance mobilizes the parser, not the handoff executor");
  assert.equal(observedLoads().length, s7Modules.length);
  assert.equal(purpose.sources[1].github_url,provenanceUrl);
  assert.match(purpose.context.excerpts[1].text,/VERIFIED_ORIGINAL_DECLARATION/);
  assert.ok(purpose.warnings.includes("declared_provenance_used"));
  assert.equal(seenMagistralPayloads.filter(p=>p.response_format?.type==="json_object").length - intentCountBeforePurpose,1);
  const purposeStream = await postSse(mcpBase + "/guide/chat", { question:"PURPOSE_PROVENANCE_PROBE What motivates the author?", locale:"en", stream:true });
  const purposeStreamAnswer = purposeStream.find(event=>event.name==="guide_answer")?.data;
  assert.equal(purposeStreamAnswer?.sources?.[1]?.source_id,provenanceId);


  const observedHealth = await (await fetch(`${mcpBase}/guide/health`)).json();
  assert.equal(observedHealth.context.semantic_retrieval.state, "nominal");
  assert.equal(observedHealth.context.semantic_retrieval.sqlite_vec, true);

  const webChat = await postJson(`${mcpBase}/guide/chat`, {
    question: "What is the latest current web note about FractaVolta?",
    locale: "en",
    history: [
      { role: "user", content: "Previous visitor question" },
      { role: "assistant", content: "Previous guide answer" },
    ],
  });
  assert.equal(webChat.ok, true);
  assert.ok(webChat.sources.some(source => source.source_id === "web:1"));
  assert.equal(webChat.context.web_search.ok, true);
  assert.ok(webChat.context.excerpts.some(item => item.source_id === "web:1" && /Current FractaVolta/.test(item.text)));
  assert.ok(seenChatPayloads.at(-1).messages.some(message => /Previous visitor question/.test(message.content)));
  assert.ok(seenChatPayloads.at(-1).messages.some(message => /Public Guide web search/.test(message.content)));

  await postJson(`${mcpBase}/guide/chat`, {
    question: "Comment une commune corse peut-elle demarrer un pilote FractaVolta sobre et verifiable ?",
    locale: "fr",
  });
  assert.ok(
    batchQueryIncluded("FractaVolta autonomous commune infrastructure node") ||
    batchQueryIncluded("Comment une commune corse peut-elle demarrer un pilote FractaVolta sobre et verifiable ?") ||
    batchQueryIncluded("C.O.R.S.I.C.A. association Corte")
  );

  await postJson(`${mcpBase}/guide/chat`, {
    question: "What kind of partner should talk to FractaVolta first?",
    locale: "en",
  });
  assert.ok(batchQueryIncluded("FractaVolta partner contact"));
  assert.ok(batchQueryIncluded("FractaVolta deployment site territory"));

  await postJson(`${mcpBase}/guide/chat`, {
    question: "Explique FractaVolta a un agriculteur corse qui possede une ancienne installation solaire.",
    locale: "fr",
  });
  assert.ok(batchQueryIncluded("FractaVolta agriculteur Corse installation solaire ancienne"));
  assert.ok(batchQueryIncluded("FractaVolta Seconde Vie Corse agriculture"));
  assert.equal(batchQueryIncluded("FractaVolta first visitor"), false);

  const vague = await postJson(`${mcpBase}/guide/chat`, {
    question: "Par ou commencer ?",
    locale: "fr",
  });
  assert.ok(batchQueryIncluded("FractaVolta start here"));
  assert.ok(batchQueryIncluded("FractaVolta first steps"));
  assert.equal(vague.sources[0].source_id, "FractaVolta:README.md#L1-L8");
  assert.equal(vague.context.guide_retrieval.source_ids[0], "FractaVolta:README.md#L1-L8");

  const stream = await postSse(`${mcpBase}/guide/chat`, {
    question: "Stream the latest FractaVolta public Guide answer.",
    locale: "en",
    stream: true,
  });
  assert.ok(stream.some(event => event.name === "guide_status" && event.data.stage === "planning"));
  assert.ok(stream.some(event => event.name === "guide_retrieval_query"));
  assert.ok(stream.some(event => event.name === "guide_trace" && event.data.step === "turn.admitted"));
  const copOpened = stream.find(event => event.name === "guide_trace" && event.data.step === "cop.packet.opened");
  assert.ok(copOpened, "SSE Guide must open same COP boundary as JSON");
  assert.equal(typeof copOpened.data.accounting_available, "boolean");
  assert.ok(stream.some(event => event.name === "guide_trace" && event.data.step === "synthesis.requested"));
  assert.ok(stream.some(event => event.name === "guide_trace" && event.data.step === "synthesis.completed"));
  assert.ok(
    stream.some(event => event.name === "guide_delta" && /FractaVolta/.test(event.data.content)),
    JSON.stringify({ stream, magistral: seenMagistralPayloads.map(payload => ({ stream: payload.stream, purpose: payload.metadata?.purpose })) }),
  );
  assert.ok(stream.some(event => event.name === "guide_trace" && event.data.step === "provider.acp.session_update"));
  assert.ok(stream.some(event => event.name === "guide_web_search"));
  const streamedAnswer = stream.find(event => event.name === "guide_answer")?.data;
  assert.equal(streamedAnswer.ok, true);
  assert.equal(Boolean(streamedAnswer.cognitive_packet), copOpened.data.accounting_available,
    "SSE response must report COP only if actually opened");
  assert.equal(streamedAnswer.mode, "conversational");
  assert.match(streamedAnswer.answer, /\[mock:README\.md#L1-L4\]/);

  const providerFailureStream = await postSse(`${mcpBase}/guide/chat`, {
    question: "provider diagnostic SSE please",
    locale: "en",
    stream: true,
  });
  assert.ok(providerFailureStream.some(event => event.name === "guide_answer"));
  assert.ok(providerFailureStream.some(event => event.name === "done" && event.data.ok === true));
  assert.equal(
    providerFailureStream.some(event => event.name === "guide_delta" && /model_not_found|Model metadata for gpt-6-luna/i.test(event.data.content)),
    false,
  );
  assert.doesNotMatch(
    providerFailureStream.find(event => event.name === "guide_answer")?.data.answer || "",
    /model_not_found|Model metadata for gpt-6-luna/i,
  );

  const providerFailure = await postJson(`${mcpBase}/guide/chat`, {
    question: "provider diagnostic contract please",
    locale: "en",
  });
  assert.equal(providerFailure.ok, true);
  assert.notEqual(providerFailure.mode, "conversational");
  assert.doesNotMatch(providerFailure.answer, /model_not_found|Model metadata for gpt-6-luna/i);
  assert.ok(
    providerFailure.warnings.includes("guide_synthesis_openrouter_free_fallback")
      || providerFailure.warnings.includes("guide_chat_backend_unavailable"),
  );

  const fallback = await postJson(`${mcpBase}/guide/chat`, {
    question: "fallback please",
    locale: "en",
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.mode, "openrouter_free_fallback");
  assert.equal(fallback.mandate.instance_id, "fractavolta-public-guide");
  assert.ok(fallback.warnings.includes("guide_synthesis_openrouter_free_fallback"));
  assert.equal(fallback.sources[0].source_id, "mock:README.md#L1-L4");
  assert.ok(seenOpenRouterPayloads.some(payload => String(payload.model).endsWith(":free")));
  const incompleteFree = await postJson(`${mcpBase}/guide/chat`, {
    question: "fallback incomplete please",
    locale: "en",
  });
  assert.equal(incompleteFree.ok, true);
  assert.equal(incompleteFree.mode, "documentary_fallback");
  assert.equal(incompleteFree.synthesis_available,false);
  assert.match(incompleteFree.fallback.prompt,/corpus.fractavolta.com/);
  assert.ok(incompleteFree.fallback.passages.length);
  assert.ok(incompleteFree.warnings.includes("guide_chat_backend_unavailable"));
  assert.ok(seenEntries.filter(Boolean).every(entry => entry === "public"));

  const braveBeforeProfile = seenBrave;
  const scoped = await postJson(`${mcpBase}/guide/chat`, {
    profile: "suicide-corse",
    question: "SUICIDE_CORSE_SCOPE_PROBE",
    locale: "fr",
  });
  assert.equal(seenBrave, braveBeforeProfile);
  assert.equal(scoped.profile, "suicide-corse");
  assert.equal(scoped.mandate.instance_id, "suicide-corse-public-guide");
  assert.equal(scoped.surface, "suicide-corse-public-guide");
  assert.equal(scoped.source_scope.mode === "manifest" || scoped.source_scope.mode === "fail_closed", true);
  assert.ok(scoped.sources.some(source => source.source_id.startsWith("barons-Mariani:projects/suicide-corse/corpus.yml")));
  assert.equal(scoped.sources.some(source => /FractaVolta:README|mock:README/.test(source.source_id)), false);
  assert.equal(scoped.context.web_search, undefined);
  assert.ok(scoped.warnings.some(warning => String(warning).startsWith("profile_source_filtered:")));
  const scopedPrompt = [...seenChatPayloads].reverse().find(payload =>
    payload.messages?.some(message => /Public Guide retrieval run/.test(message.content || ""))
    && payload.messages?.some(message => /IN_SCOPE_SUICIDE_CORSE_MARKER/.test(message.content || ""))
  );
  assert.ok(scopedPrompt, "profile synthesis should see only the in-scope retrieval");
  const scopedRetrieval = scopedPrompt.messages.find(message => /Public Guide retrieval run/.test(message.content || ""));
  assert.match(scopedRetrieval.content, /IN_SCOPE_SUICIDE_CORSE_MARKER/);
  assert.doesNotMatch(scopedRetrieval.content, /FOREIGN_PUBLIC_SOURCE_MARKER/);
  assert.doesNotMatch(scopedRetrieval.content, /mock:README\.md/);

  const capableScope = await postJson(`${mcpBase}/guide/chat`, {
    profile: "capable",
    question: "CAPABLE_NO_DIRECT_CORPUS_MATCH_PROBE",
    locale: "fr",
    reasoning_loop_v2: false,
  });
  assert.equal(capableScope.profile, "capable");
  assert.ok(capableScope.sources.some(s => s.path === "projects/capable/doctrine/metaprogramme-politique-generatif.md"));
  assert.ok(capableScope.warnings.includes("profile_method_sources_fallback"));
  assert.equal(capableScope.sources.some(s => s.repo !== "barons-Mariani"), false);
  assert.equal(capableScope.grounding, "sources_available");

  const bypass = await postJson(`${mcpBase}/guide/chat`, {
    profile: "suicide-corse",
    surface: "agent-john",
    question: "SUICIDE_CORSE_SCOPE_PROBE",
    locale: "fr",
  });
  assert.equal(bypass.surface, "suicide-corse-public-guide");
  assert.equal(bypass.surface_requested, "agent-john");
  assert.equal(bypass.sources.some(source => /FractaVolta:README|mock:README/.test(source.source_id)), false);
  const bypassPrompt = [...seenChatPayloads].reverse().find(payload =>
    payload.messages?.some(message => /Never write in her voice/.test(message.content || ""))
  );
  assert.ok(bypassPrompt);
  assert.equal(bypassPrompt.messages.some(message => /You are Agent John \(also Agent JHN\)/.test(message.content || "")), false);

  const privaiAnchor = await postJson(`${mcpBase}/guide/chat`, {
    profile: "privai",
    question: "PRIVAI_ANCHOR_PROBE",
    locale: "fr",
  });
  assert.equal(privaiAnchor.profile, "privai");
  assert.equal(privaiAnchor.context.guide_retrieval.orientation.read_first[0].path, "research/ubik_reality_dislocation.md");
  assert.equal(privaiAnchor.context.guide_retrieval.orientation.read_first[0].provenance, "derived_structurally");
  assert.equal(privaiAnchor.context.guide_retrieval.s7.ok, false);
  assert.equal(privaiAnchor.context.guide_retrieval.s7.filtered_by_profile, true);
  assert.equal(privaiAnchor.context.guide_retrieval.s7.canonical_rel, "research/ubik_reality_dislocation.md");
  assert.equal(batchQueryIncluded("Ubik reality dislocation"), false);
  assert.ok(privaiAnchor.sources.some(source => source.path === "projects/privai/manuscript/n1/00-qui-restera-souverain.md"));
  assert.equal(privaiAnchor.sources.some(source => /ubik_reality_dislocation/.test(source.path || "")), false);
  const privaiPrompt = [...seenChatPayloads].reverse().find(payload =>
    payload.messages?.some(message => /IN_SCOPE_PRIVAI_SOVEREIGNTY_MARKER/.test(message.content || ""))
  );
  assert.ok(privaiPrompt, "profile synthesis should see the in-scope chapter");
  assert.equal(privaiPrompt.messages.some(message => /OUT_OF_SCOPE_UBIK/.test(message.content || "")), false);

  const explicitWeb = await postJson(`${mcpBase}/guide/chat`, {
    profile: "suicide-corse",
    question: "Verify on the web today SUICIDE_CORSE_SCOPE_PROBE",
    locale: "en",
  });
  assert.ok(seenBrave > braveBeforeProfile);
  assert.equal(explicitWeb.context.web_search.attempted, true);

  const compatible = await postJson(`${mcpBase}/guide/chat`, {
    profile: "fractavolta",
    question: "fractavolta profile compatibility probe zebra",
    locale: "en",
  });
  assert.equal(compatible.profile, "fractavolta");
  assert.equal(compatible.mandate.instance_id, "fractavolta-public-guide");
  assert.equal(compatible.sources[0].source_id, "mock:README.md#L1-L4");

  const chatsBeforeAct = seenChatPayloads.length;
  const packsBeforeAct = seenPackBatches.length;
  const braveBeforeAct = seenBrave;
  const entriesBeforeAct = seenEntries.length;
  const prepared = await postJson(`${mcpBase}/guide/prepare-act`, {
    profile: "suicide-corse",
    act: "submit-testimony",
    locale: "fr",
    context: "Je ne sais pas la date.",
    executed: true,
    history: [
      { role: "user", content: "Un ancien message qui ne doit pas partir." },
      { role: "assistant", content: "Marie-Louise a dit « je voulais partir »." },
    ],
  });
  assert.equal(prepared.prepared_act.executed, false);
  assert.equal(prepared.prepared_act.to, "institutmariani@gmail.com");
  assert.equal(prepared.cognitive_packet, undefined);
  assert.match(prepared.prepared_act.body, /Je ne sais pas la date/);
  assert.doesNotMatch(prepared.prepared_act.body, /Un ancien message/);
  assert.doesNotMatch(prepared.prepared_act.body, /je voulais partir/);
  assert.equal(seenChatPayloads.length, chatsBeforeAct);
  assert.equal(seenPackBatches.length, packsBeforeAct);
  assert.equal(seenBrave, braveBeforeAct);
  assert.equal(seenEntries.length, entriesBeforeAct);

  // A consumer which performs its own Judgment asks only for evidence.
  const inferenceBeforeDocumentary=[seenMagistralPayloads.length,seenChatPayloads.length,seenPlannerPayloads.length,seenOpenRouterPayloads.length,seenBrave];
  const documentaryRequest={question:"What is FractaVolta?",locale:"en",surface:"agent-john",synthesis_policy:"documentary_only"};
  const documentary=await postJson(mcpBase+"/guide/chat",documentaryRequest);
  assert.equal(documentary.mode,"documentary_retrieval");
  assert.equal(documentary.synthesis_available,false);
  assert.ok(documentary.sources.length>0);
  assert.ok(documentary.context.excerpts.length>0);
  assert.ok(documentary.context.excerpts.every(e=>documentary.sources.some(s=>s.source_id===e.source_id)));
  assert.equal(documentary.context.web_search.attempted,false);
  assert.ok(!documentary.warnings.includes("guide_chat_backend_unavailable"));
  assert.deepEqual([seenMagistralPayloads.length,seenChatPayloads.length,seenPlannerPayloads.length,seenOpenRouterPayloads.length,seenBrave],inferenceBeforeDocumentary);

  const foreignAct = await fetch(`${mcpBase}/guide/prepare-act`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile: "suicide-corse", act: "pilot-contact", context: "no" }),
  });
  assert.equal(foreignAct.status, 400);
  const unknownProfile = await fetch(`${mcpBase}/guide/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile: "other-guide", question: "Hello" }),
  });
  assert.equal(unknownProfile.status, 400);

  // Invalid requests are rejected before mobilizing the handoff executor.
  const refused = await fetch(mcpBase + "/cop/packet", {
    method: "POST", headers: {"Content-Type":"application/json"}, body: "{}",
  });
  assert.equal(refused.status, 400);
  assert.deepEqual(new Set(observedLoads()), new Set(s7Modules));
  const governed=await fetch(mcpBase+"/cop/packet",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({envelope:{id:"fixture",kind:"cop.work.turn/v1"},payload:{work_ref:"fixture",work_turn:{id:"fixture",kind:"act"}}})});
  assert.equal(governed.status,403);
  const noRuntime=await fetch(mcpBase+"/cop/packet",{method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer fixture-work-turn",
      "X-Cogentia-Actor":"agent:jhn","X-Cogentia-Principal":"principal:jhn",
      "X-Cogentia-Mandate":"mandate:chatgpt-corpus-coding"},
    body:JSON.stringify({envelope:{id:"fixture",kind:"cop.work.turn/v1"},payload:{work_ref:"pkt-mcp-00000000-0000-4000-8000-000000000001",work_turn:{id:"fixture",kind:"act"}}})});
  assert.equal(noRuntime.status,503);
  assert.equal((await noRuntime.json()).error,"commissioned_work_runtime_not_enabled");

  const returned=await fetch(mcpBase+"/cop/packet",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({envelope:{id:"yield-fixture",packetKind:"john.yield.handoff"},yield:{}})});
  assert.equal(returned.status,422);
  assert.deepEqual(new Set(observedLoads()),new Set(s7Modules));
  // A synthetic packet with an invalid John request produces a terminal
  // failure without invoking a model, tool, or outbound return transport.
  const failed = await postJson(mcpBase + "/cop/packet", {
    envelope: {id:"fixture-handoff",intent:"synthetic invalid request"},
    payload: {request:{}},
  });
  assert.equal(failed.ok,false);
  assert.equal(failed.status,"failed");
  assert.equal(failed.return_packet.failure.code,"invalid_request");
  assert.equal(failed.dispatch,null);
  assert.deepEqual(new Set(observedLoads()), new Set([...s7Modules,...handoffModules.slice(0,2)]));
  assert.equal(observedLoads().length,s7Modules.length+2);

  // Qualify the explicit Lean Mode across both transports, with all legacy
  // providers still configured so an accidental fallback is observable.
  for (const freeModel of ["liquid/lfm-2.5-2.6b:free","anthropic/paid-fixture"]) {
    const leanPort=await freePort(), leanBase="http://127.0.0.1:"+leanPort;
    const lean=spawn(process.execPath,["scripts/cogentia-mcp-http.js"],{
      cwd:root,env:{...process.env,PORT:String(leanPort),COGENTIA_MCP_HOST:"127.0.0.1",
        COGENTIA_MCP_VIEW:"public",COGENTIA_MCP_STANDING_MISSION_ENABLED:"0",
        COGENTIA_CPS_DURABLE_ACTIONS_ENABLED:"0",COGENTIA_DAEMON_URL:daemonBase,
        COGENTIA_GUIDE_MAGISTRAL_URL:daemonBase,MAGISTRAL_API_KEY:"mock-magistral-key",
        COGENTIA_GUIDE_AGENT_GATEWAY:"1",COGENTIA_GUIDE_PLANNER:"1",COGENTIA_GUIDE_S7_ANCHOR:"1",
        COGENTIA_REASONING_LOOP_V2:"true",COGENTIA_GUIDE_ALLOW_V2_PROBE:"true",
        COGENTIA_GUIDE_SYNTHESIS_PROVIDER:"openrouter_free",
        COGENTIA_GUIDE_OPENROUTER_FREE_FALLBACK:"1",COGENTIA_GUIDE_OPENROUTER_FREE_MODEL:freeModel,
        OPENROUTER_API_KEY:"test-openrouter-key",COGENTIA_OPENROUTER_BASE_URL:daemonBase+"/openrouter",
        COGENTIA_GUIDE_WEB_SEARCH:"1",COGENTIA_GUIDE_ENV_FILE:envFile,
        COGENTIA_GUIDE_WEB_SEARCH_URL:daemonBase+"/brave"},
      stdio:["ignore","ignore","pipe"]});
    let leanErr="";lean.stderr.on("data",b=>leanErr+=b);
    try {
      let health;
      for(let i=0;i<80;i++){
        try{const r=await fetch(leanBase+"/guide/health");if(r.ok){health=await r.json();break}}catch{}
        await new Promise(r=>setTimeout(r,100));
      }
      assert.ok(health,leanErr);assert.equal(health.context.chat.inference_policy,"openrouter_free_only");
      assert.equal(health.context.chat.last_observation,null);
      const old={mag:seenMagistralPayloads.length,chat:seenChatPayloads.length,plan:seenPlannerPayloads.length,
        or:seenOpenRouterPayloads.length,brave:seenBrave,orient:seenOrientationQueries.length};
      const good=freeModel.endsWith(":free");
      assert.equal(health.context.chat.available,good);
      const req={question:"Lean Mode qualification FractaVolta sources zebra",locale:"en",force_refresh:true,web_search:true};
      const answer=await postJson(leanBase+"/guide/chat",req);
      assert.equal(answer.mode,good?"openrouter_free_fallback":"documentary_fallback");
      const stream=await postSse(leanBase+"/guide/chat",{...req,stream:true});
      assert.equal(stream.find(x=>x.name==="guide_answer")?.data.mode,answer.mode);
      assert.equal(seenMagistralPayloads.length,old.mag);assert.equal(seenChatPayloads.length,old.chat);
      assert.equal(seenPlannerPayloads.length,old.plan);assert.equal(seenBrave,old.brave);
      assert.equal(seenOrientationQueries.length,old.orient);
      assert.equal(seenOpenRouterPayloads.length-old.or,good?2:0);
      assert.ok(seenOpenRouterPayloads.slice(old.or).every(p=>p.model===freeModel));
      const after=await (await fetch(leanBase+"/guide/health")).json();
      assert.equal(after.context.chat.last_observation?.status??null,good?"completed":null);
    } finally {lean.kill();}
  }
  // Qualify the actual HTTP entry point with a temporary service transport
  // credential and admitted Git fixture; no production credential or POST.
  const {execFileSync}=await import("node:child_process");
  const {createGuideAdmissionVerifier,GUIDE_ADMISSION_HEADER}=await import("./lib/guide-synthesis-admission.mjs");
  const fixtureRepo=path.join(envDir,"published-fractavolta");fs.mkdirSync(fixtureRepo);
  const git=(...args)=>execFileSync("git",["-C",fixtureRepo,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
  git("init","-b","main");git("remote","add","origin","https://github.com/JeanHuguesRobert/FractaVolta.git");
  fs.writeFileSync(path.join(fixtureRepo,"README.md"),"---\nvisibility: public\n---\n# FractaVolta\n\nPublic fixture evidence for an integrated energy and computation system, intended for a synthetic Guide qualification only.\n");
  git("add","README.md");git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","Public fixture");
  git("update-ref","refs/remotes/origin/main","HEAD");
  const fixtureRev=git("rev-parse","HEAD");
  fs.appendFileSync(path.join(fixtureRepo,"README.md"),"PRIVATE_WORKTREE_SENTINEL");
  const registry=path.join(envDir,"registry.json"),origins=path.join(envDir,"origins.json"),transport=path.join(envDir,"guide.key");
  fs.writeFileSync(registry,JSON.stringify({repos:[{name:"cogentia",path:root,branch:"main"},{name:"FractaVolta",path:fixtureRepo,branch:"main",visibility:"public",github:"JeanHuguesRobert/FractaVolta"}]}));
  fs.writeFileSync(origins,JSON.stringify({schema:"cogentia.public-origins/v1",verified_at:new Date().toISOString(),origins:{FractaVolta:"JeanHuguesRobert/FractaVolta"}}));
  const fixtureKey=Buffer.alloc(32,23);fs.writeFileSync(transport,fixtureKey,{mode:0o600});
  const verify=createGuideAdmissionVerifier({key:fixtureKey});
  let nativeCalls=0;
  const nativePort=await freePort();
  const nativeServer=http.createServer(async(req,res)=>{
    const payload=JSON.parse(await readBody(req)),{model,stream,...request}=payload;
    assert.equal(model,"cloudflare-free");assert.equal(stream,false);
    assert.ok(verify({request,token:req.headers[GUIDE_ADMISSION_HEADER]}));
    const input=JSON.parse(request.messages[1].content);
    assert.equal(input.question,"Qu’est-ce que FractaVolta ?");
    assert.equal(input.sources.length,1);assert.ok(input.sources[0].url.includes(fixtureRev));
    assert.match(input.sources[0].text,/Public fixture evidence/);
    assert.doesNotMatch(JSON.stringify(request),/PRIVATE_WORKTREE_SENTINEL|PRIVATE_HISTORY_SENTINEL/);
    nativeCalls++;
    const receipt="cop:event:01234567-89ab-4cde-8f01-234567890abc";
    res.setHeader("X-COP-Accounting-Receipt",receipt);
    return sendJson(res,200,{model:"@cf/zai-org/glm-4.7-flash",_cloudflare_receipt_ref:receipt,
      usage:{neurons:12,prompt_tokens:22,completion_tokens:10,total_tokens:32},
      choices:[{finish_reason:"tool_calls",message:{tool_calls:[{function:{name:"propose_guide_answer",arguments:JSON.stringify({answer:"Fixture answer [S1]"})}}]}}]});
  });
  await listen(nativeServer,nativePort);
  try { for(const selective of [false,true]){
  const residentPort=await freePort(),residentBase="http://127.0.0.1:"+residentPort;
  const resident=spawn(process.execPath,["scripts/cogentia-mcp-http.js"],{cwd:root,
    env:{...process.env,PORT:String(residentPort),COGENTIA_MCP_HOST:"127.0.0.1",COGENTIA_MCP_VIEW:"public",
      COGENTIA_MCP_STANDING_MISSION_ENABLED:"0",COGENTIA_CPS_DURABLE_ACTIONS_ENABLED:"0",COGENTIA_DAEMON_URL:daemonBase,
      COGENTIA_GUIDE_SYNTHESIS_PROVIDER:selective?"openrouter_free":"cloudflare_resident",
      ...(selective?{COGENTIA_FRACTAVOLTA_GUIDE_SYNTHESIS_PROVIDER:"cloudflare_resident"}:{}),
      COGENTIA_GUIDE_OPENROUTER_FREE_FALLBACK:"1",COGENTIA_GUIDE_OPENROUTER_FREE_MODEL:"liquid/lfm-2.5-2.6b:free",
      COGENTIA_GUIDE_MAGISTRAL_URL:"http://127.0.0.1:"+nativePort,
      MAGISTRAL_API_KEY:"fixture",COGENTIA_GUIDE_TRANSPORT_KEY_FILE:transport,
      CORPUS_PUBLIC_ORIGINS_FILE:origins,CORPUS_REGISTRY:registry,
      COGENTIA_GUIDE_AGENT_GATEWAY:"1",COGENTIA_GUIDE_PLANNER:"1",COGENTIA_GUIDE_WEB_SEARCH:"1",
      OPENROUTER_API_KEY:"test-openrouter-key",COGENTIA_OPENROUTER_BASE_URL:daemonBase+"/openrouter",
      COGENTIA_GUIDE_ENV_FILE:envFile},stdio:["ignore","ignore","pipe"]});
  let residentErr="";resident.stderr.on("data",b=>residentErr+=b);
  try{
    let health;
    for(let i=0;i<80;i++){
      try{const r=await fetch(residentBase+"/guide/health");if(r.ok){health=await r.json();break}}catch{}
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(health,residentErr);
    assert.equal(health.context.chat.inference_policy,selective?"openrouter_free_only":"cloudflare_resident_only");
    assert.equal(health.context.fractavolta_resident.selection,selective?"explicit_request":"global");
    assert.equal(health.context.fractavolta_resident.configured,true);
    const initialNative=nativeCalls;
    const old=[seenMagistralPayloads.length,seenChatPayloads.length,seenPlannerPayloads.length,seenOpenRouterPayloads.length,seenBrave];
    const q={question:"Qu’est-ce que FractaVolta ?",locale:"fr",profile:"fractavolta",...(selective?{synthesis_policy:"cloudflare_resident"}:{}),history:[{role:"user",content:"PRIVATE_HISTORY_SENTINEL"}]};
    const noConsent=await fetch(residentBase+"/guide/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(q)});
    assert.equal(noConsent.status,400);assert.equal((await noConsent.json()).error,"guide_disclosure_required");
    const wrongProfile=await fetch(residentBase+"/guide/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...q,profile:"privai",cloudflare_disclosure_confirmed:true})});
    assert.equal(wrongProfile.status,403);assert.equal(nativeCalls,initialNative);
    const answer=await postJson(residentBase+"/guide/chat",{...q,cloudflare_disclosure_confirmed:true});
    assert.equal(answer.answer,"Fixture answer [S1]");assert.equal(answer.inference.usage.neurons,12);assert.equal(answer.mode,"cloudflare_resident");
    const streamed=await postSse(residentBase+"/guide/chat",{...q,cloudflare_disclosure_confirmed:true,stream:true});
    assert.equal(streamed.find(x=>x.name==="guide_answer")?.data.answer,answer.answer);
    assert.equal(nativeCalls,initialNative+2);
    assert.deepEqual([seenMagistralPayloads.length,seenChatPayloads.length,seenPlannerPayloads.length,seenOpenRouterPayloads.length,seenBrave],old);
    if(selective){
      const defaultRequest={question:"Lean Mode qualification FractaVolta sources zebra",locale:"en",force_refresh:true};
      const defaultAnswer=await postJson(residentBase+"/guide/chat",defaultRequest);
      assert.equal(defaultAnswer.mode,"openrouter_free_fallback");
      assert.equal(nativeCalls,initialNative+2);
      assert.equal(seenOpenRouterPayloads.length,old[3]+1);
      const other=await fetch(residentBase+"/guide/chat",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...defaultRequest,profile:"privai"})});
      assert.equal(other.status,200);
      const otherBody=await other.json();
      assert.notEqual(otherBody.mode,"cloudflare_resident");
      assert.equal(nativeCalls,initialNative+2);
    }
    const notEnabled=await fetch(mcpBase+"/guide/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...q,synthesis_policy:"cloudflare_resident",cloudflare_disclosure_confirmed:true,origin:"reality_test",expectation:"expected_degradation"})});
    assert.equal(notEnabled.status,200);assert.equal((await notEnabled.json()).fallback.reason,"guide_resident_not_enabled");
    const observationId=notEnabled.headers.get("X-Guide-Observation-Id");
    const findTerminal=()=>observationLog.split("\n").filter(l=>l.startsWith("GUIDE_OBSERVATION ")).map(l=>{try{return JSON.parse(l.slice("GUIDE_OBSERVATION ".length))}catch{return null}}).find(e=>e?.id===observationId&&e.phase==="completed");
    for(let i=0;i<30&&!findTerminal();i++)await new Promise(r=>setTimeout(r,20));
    const {projectGuideObservations}=await import("./lib/guide-service-observation.mjs");
    const observed=projectGuideObservations(observationLog);
    assert.ok(observed.outcomes.documentary_leads+ (observed.outcomes.documentary_orientation||0)>0 || observed.outcomes.documentary_orientation>0);
    assert.ok(observed.reasons.guide_resident_not_enabled>=1);
    assert.match(observationId,/^[a-f0-9-]{36}$/);
    const terminal=findTerminal();
    assert.ok(terminal);assert.equal(terminal.origin,undefined);assert.equal(terminal.expectation,"not_expected");assert.equal(terminal.policy,"cloudflare-resident-disabled");
    assert.doesNotMatch(observationLog.split("\n").filter(l=>l.startsWith("GUIDE_OBSERVATION ")).join("\n"),/PRIVATE_HISTORY_SENTINEL|Qu’est-ce que FractaVolta/);
  }finally{resident.kill();}
  }}finally{nativeServer.close();}
  console.log(JSON.stringify({
    ok: true,
    guide_resident_http:true,
    guide_free_only: true,
    guide_chat: true,
    guide_stream: true,
    fallback: true,
    public_entry: true,
    pack_batches: seenPackBatches.length,
  }, null, 2));
} finally {
  child.kill();
  fs.rmSync(envDir, { recursive: true, force: true });
  daemon.close();
}

function allBatchQueries() {
  return seenPackBatches.flat();
}

function batchQueryIncluded(query) {
  return allBatchQueries().includes(query);
}

function mockPack(query) {
  const sources = mockSourcesForQuery(query);
  return {
    ok: true,
    query,
    strategy: "mock-v1",
    retrieval_policy_version: "mock-v1",
    view: "public",
    mode: "hybrid",
    retrieval: {
      requested_mode: "hybrid",
      mode: "hybrid",
      result_count: sources.length,
      ranked_result_cache: false,
      query_embedding_cache: true,
      sqlite_vec: true,
      keyword_fallback: false,
      continuation_required: false,
    },
    pack_hash: "pack_mock",
    index_hash: "index_mock",
    sources,
    context: sources.map(source => ({
      source_id: source.source_id,
      text: source.text,
    })),
    warnings: [],
  };
}

function mockSourcesForQuery(query) {
  if (/PRIVAI_ANCHOR_PROBE/.test(query)) {
    return [{
      source_id: "barons-Mariani:projects/privai/manuscript/n1/00-qui-restera-souverain.md#L45-L56",
      repo: "barons-Mariani",
      path: "projects/privai/manuscript/n1/00-qui-restera-souverain.md",
      title: "PrivAI n°1 — Qui restera souverain ?",
      start_line: 45,
      end_line: 56,
      github_url: "https://example.invalid/privai-chapter",
      text: "IN_SCOPE_PRIVAI_SOVEREIGNTY_MARKER",
    }];
  }
  if (/Ubik reality dislocation|ubik reality dislocation|ubik_reality_dislocation/.test(query)) {
    return Array.from({ length: 8 }, (_, index) => ({
      source_id: `barons-Mariani:research/ubik_reality_dislocation.md#L${index + 1}-L${index + 2}`,
      repo: "barons-Mariani",
      path: "research/ubik_reality_dislocation.md",
      title: "Ubik reality dislocation",
      start_line: index + 1,
      end_line: index + 2,
      github_url: "https://example.invalid/ubik",
      text: `OUT_OF_SCOPE_UBIK_FLOOD_${index}`,
    }));
  }
  if (/SUICIDE_CORSE_SCOPE_PROBE/.test(query)) {
    return [
      {
        source_id: "barons-Mariani:projects/suicide-corse/corpus.yml#L1-L4",
        repo: "barons-Mariani",
        path: "projects/suicide-corse/corpus.yml",
        title: "Suicide Corse corpus",
        start_line: 1,
        end_line: 4,
        github_url: "https://example.invalid/barons-Mariani/projects/suicide-corse/corpus.yml#L1-L4",
        text: "IN_SCOPE_SUICIDE_CORSE_MARKER",
      },
      {
        source_id: "FractaVolta:README.md#L9-L12",
        repo: "FractaVolta",
        path: "README.md",
        title: "Foreign public source",
        start_line: 9,
        end_line: 12,
        github_url: "https://example.invalid/FractaVolta/README.md#L9-L12",
        text: "FOREIGN_PUBLIC_SOURCE_MARKER",
      },
    ];
  }
  return [mockSourceForQuery(query)];
}

function mockSourceForQuery(query) {
  if (/métaprogramme politique génératif/i.test(query)) {
    return {
      source_id: "barons-Mariani:projects/capable/doctrine/metaprogramme-politique-generatif.md#L31-L46",
      repo: "barons-Mariani",
      path: "projects/capable/doctrine/metaprogramme-politique-generatif.md",
      title: "Capable — Métaprogramme",
      start_line: 31,
      end_line: 46,
      github_url: "https://example.invalid/barons-Mariani/projects/capable/doctrine/metaprogramme-politique-generatif.md#L31-L46",
      text: "IN_SCOPE_CAPABLE_METHOD_MARKER: hypotheses, alternatives, correction.",
    };
  }
  if (/^Par ou commencer \?$/i.test(query)) {
    return {
      source_id: "mock:research/autonomia/impunite.md#L240-L259",
      repo: "mock",
      path: "research/autonomia/impunite.md",
      title: "Broad historical context",
      start_line: 240,
      end_line: 259,
      github_url: "https://example.invalid/mock/research/autonomia/impunite.md#L240-L259",
      text: "Broad political context that mentions FractaVolta but is not a good starting point.",
    };
  }
  if (/FractaVolta (start here|first steps|public Guide orientation)/i.test(query)) {
    return {
      source_id: "FractaVolta:README.md#L1-L8",
      repo: "FractaVolta",
      path: "README.md",
      title: "FractaVolta start here",
      start_line: 1,
      end_line: 8,
      github_url: "https://example.invalid/FractaVolta/README.md#L1-L8",
      text: "FractaVolta start here orientation for visitors using the public Guide.",
    };
  }
  return {
    source_id: "mock:README.md#L1-L4",
    repo: "mock",
    path: "README.md",
    title: "Mock corpus",
    start_line: 1,
    end_line: 4,
    github_url: "https://example.invalid/mock/README.md#L1-L4",
    text: "FractaVolta public context.",
  };
}

function mockOrientationAnchor(query) {
  if (/PURPOSE_PROVENANCE_PROBE/.test(query)) {
    return {
      repo:"JeanHuguesRobert", path:"CONVICTIONS.md", title:"Convictions and purposes",
      provenance:"derived_structurally", routing_signal:"purpose_reading_path",
      text:["---","visibility: public","document_function: orientation","provenance:","  derived_from:","    - "+provenanceUrl,"---","# Orientation","This is an editorial synthesis."].join("\n"),
    };
  }
  if (/PRIVAI_ANCHOR_PROBE/.test(query)) {
    return {
      repo: "barons-Mariani",
      path: "research/ubik_reality_dislocation.md",
      title: "Ubik reality dislocation",
      provenance: "derived_structurally",
      text: "OUT_OF_SCOPE_UBIK_ANCHOR",
    };
  }
  if (/\bDHITL\b/i.test(query)) {
    return {
      repo: "marenostrum",
      path: "research/DHITL.md",
      title: "DHITL — Democratic Humans in the Loop",
      provenance: "explicit",
      text: "DHITL keeps democratic authority with living human beings.",
    };
  }
  if (/locality principle/i.test(query)) {
    return {
      repo: "cogentia",
      path: "research/locality_principle.md",
      title: "Locality Principle",
      provenance: "derived_structurally",
      text: "The locality principle seeks the smallest sufficient locality for an operation.",
    };
  }
  if (/control\/data plane separation/i.test(query)) {
    return {
      repo: "Inox",
      path: "research/concepts.md",
      title: "Control/data plane separation",
      provenance: "explicit",
      text: "The control plane is distinct from the data plane it governs.",
    };
  }
  return null;
}

function mockOrientationAnchorForRef(ref) {
  return [
    mockOrientationAnchor("PURPOSE_PROVENANCE_PROBE"),
    mockOrientationAnchor("DHITL"),
    mockOrientationAnchor("locality principle"),
    mockOrientationAnchor("control/data plane separation"),
  ].find((anchor) => anchor && `${anchor.repo}:${anchor.path}` === ref) || null;
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", chunk => { data += chunk; });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function postJson(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async response => {
    const parsed = await response.json();
    assert.equal(response.ok, true, JSON.stringify(parsed));
    return parsed;
  });
}

async function postSse(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
  });
  if (!response.ok) assert.fail(await response.text());
  assert.match(response.headers.get("content-type") || "", /text\/event-stream/);
  const text = await response.text();
  return text.trim().split(/\n\n+/).map(parseSseBlock).filter(Boolean);
}

function parseSseBlock(block) {
  let name = "message";
  const data = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("event:")) name = line.slice("event:".length).trim();
    if (line.startsWith("data:")) data.push(line.slice("data:".length).trim());
  }
  if (!data.length) return null;
  return { name, data: JSON.parse(data.join("\n")) };
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
}

async function waitForMcp() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(`${mcpBase}/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Guide HTTP server did not start: ${stderr}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}
