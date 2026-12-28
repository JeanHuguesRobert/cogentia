#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const daemon = spawn(process.execPath, ["scripts/cogentia.js", "daemon", "--host", "127.0.0.1", "--port", String(port)], {
  cwd: root,
  env: {
    ...process.env,
    COGENTIA_DAEMON_VIEW: "public",
    COGENTIA_RATE_LIMIT_MAX: "40",
    COGENTIA_AI_ROUTER_URL: "http://127.0.0.1:9",
    COGENTIA_AI_ROUTER_TIMEOUT_MS: "1000",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let daemonLog = "";
daemon.stdout.on("data", chunk => { daemonLog += chunk; });
daemon.stderr.on("data", chunk => { daemonLog += chunk; });

// Core public retrieval tools that must remain present (catalogue may grow).
const expectedMcpTools = [
  "cogentia_search",
  "cogentia_context_pack",
  "cogentia_context_pack_batch",
  "cogentia_get_lines",
  "cogentia_explain",
  "cogentia_health",
];
function assertPublicToolCatalogue(names) {
  for (const name of expectedMcpTools) {
    assert.ok(names.includes(name), `public tools must include ${name}`);
  }
  assert.ok(!names.includes("cogentia_config_hygiene_audit"), "private-read tools stay off public list");
  assert.ok(!names.includes("cogentia_continuation_emit"), "mutate tools stay off public list");
}

try {
  await waitForHealth();
  const serviceInfoResponse = await fetch(`${base}/service-info`);
  assert.equal(serviceInfoResponse.status, 200);
  assert.equal(serviceInfoResponse.headers.get("server"), "Cogentia-Context");
  assert.equal(serviceInfoResponse.headers.get("link"), '</service-info>; rel="describedby"; type="application/json"');
  const serviceInfo = await serviceInfoResponse.json();
  assert.equal(serviceInfo.protocol, "cogentia.service-identity/v1");
  assert.equal(serviceInfo.service.id, "cogentia-context");
  const serviceInfoHead = await fetch(`${base}/service-info`, { method: "HEAD" });
  assert.equal(serviceInfoHead.status, 200);
  assert.equal(serviceInfoHead.headers.get("server"), "Cogentia-Context");
  assert.equal(await serviceInfoHead.text(), "");
  const health = await getJson("/api/context/health");
  assert.equal(health.service, "cogentia-context-gateway");
  assert.equal(health.write_routes_public, false);
  assert.deepEqual(health.modes, ["keyword", "hybrid", "semantic"]);
  assert.equal(health.semantic_requires_ai_router_embeddings, false);
  assert.equal(health.semantic_requires_continuation, true);
  assert.equal(health.direct_query_embeddings_enabled, false);
  const healthResponse = await fetch(`${base}/api/context/health`, { headers: { Origin: "https://untrusted.example" } });
  assert.equal(healthResponse.headers.has("access-control-allow-origin"), false);

  const indexStatus = await getJson("/api/index/status");
  assert.equal(Object.hasOwn(indexStatus, "path"), false);
  assert.equal(Object.hasOwn(indexStatus, "registry"), false);

  const search = await getJson("/api/context/search?q=Cogentia&limit=3");
  assert.equal(search.ok, true);
  assert.ok(search.results.length > 0);
  assert.match(search.results[0].id, /^[^:]+:.+#L\d+-L\d+$/);
  assert.equal(JSON.stringify(search).includes(`${path.parse(root).root.replace(/\\/g, "\\\\")}`), false);

  const packPath = "/api/context/pack?q=Cogentia&budget=8000&limit=3";
  const firstPack = await getJson(packPath);
  const secondPack = await getJson(packPath);
  assert.equal(firstPack.pack_hash, secondPack.pack_hash);
  assert.equal(firstPack.index_hash, secondPack.index_hash);
  assert.ok(firstPack.sources.every(source => source.source_id));

  const first = search.results[0];
  const ref = `${first.repo}:${first.path}`;
  const document = await getJson(`/api/context/doc?ref=${encodeURIComponent(ref)}`);
  assert.equal(document.ok, true);
  assert.equal(Object.hasOwn(document.document, "full_path"), false);

  const lines = await getJson(`/api/context/lines?ref=${encodeURIComponent(ref)}&start=${first.start_line}&end=${Math.min(first.end_line, first.start_line + 2)}`);
  assert.equal(lines.ok, true);
  assert.match(lines.source_id, /#L\d+-L\d+$/);

  // Public facade must not run admin mutates: 403 or 404 (not in public allowlist).
  for (const [route, opts] of [
    ["/api/index/rebuild", { method: "POST" }],
    ["/api/cli/docs/inspect?ref=x", {}],
    ["/api/state", {}],
    ["/api/state?view=full", { headers: { "X-Cogentia-Entry": "public" } }],
  ]) {
    const status = await responseStatus(route, opts);
    assert.ok([403, 404].includes(status), `${route} expected 403/404, got ${status}`);
  }

  const packBatchResponse = await fetch(`${base}/api/context/pack-batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Cogentia-Entry": "public" },
    body: JSON.stringify({ queries: ["Cogentia"], mode: "keyword", limit: 2, budget: 1000 }),
  });
  const packBatch = await packBatchResponse.json();
  assert.equal(packBatchResponse.status, 200, JSON.stringify(packBatch));
  assert.equal(packBatch.strategy, "context-pack-batch-v1");
  assert.equal(packBatch.packs[0].query, "Cogentia");

  const mcp = await runMcp([
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "cogentia_health", arguments: {} } },
  ]);
  assert.equal(mcp[0].result.serverInfo.name, "cogentia-mcp");
  assertPublicToolCatalogue(mcp[1].result.tools.map(tool => tool.name));
  assert.equal(mcp[2].result.structuredContent.ok, true);

  const httpMcp = await runHttpMcp(base);
  assert.equal(httpMcp.initialize.result.serverInfo.name, "cogentia-mcp");
  assertPublicToolCatalogue(httpMcp.tools.result.tools.map(tool => tool.name));
  assert.equal(httpMcp.health.result.structuredContent.ok, true);
  assertPublicToolCatalogue(httpMcp.facadeTools.tools.map(tool => tool.name));
  assert.equal(httpMcp.guideHealth.service, "fractavolta-guide");
  assert.equal(httpMcp.guideCors, "https://fractavolta.com");
  assert.equal(httpMcp.guideChat.ok, true);
  assert.equal(httpMcp.guideChat.mode, "documentary_fallback");
  assert.ok(httpMcp.guideChat.sources.length > 0);

  const rateStatuses = [];
  for (let request = 0; request < 80; request++) rateStatuses.push(await responseStatus("/api/context/health"));
  assert.ok(rateStatuses.includes(429), `expected 429 after burst, got ${[...new Set(rateStatuses)].join(",")}`);

  console.log(JSON.stringify({ ok: true, port, search_results: search.count, pack_hash: firstPack.pack_hash, mcp_tools: expectedMcpTools.length, http_mcp: "/mcp", guide_chat: httpMcp.guideChat.mode, rate_limit: 429 }, null, 2));
} finally {
  daemon.kill();
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(`${base}/api/context/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Daemon did not start: ${daemonLog}`);
}

async function getJson(route) {
  const response = await fetch(`${base}${route}`);
  const body = await response.json();
  assert.equal(response.ok, true, JSON.stringify(body));
  return body;
}

async function responseStatus(route, options = {}) {
  return (await fetch(`${base}${route}`, options)).status;
}

async function runMcp(messages) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/cogentia-mcp.js"], {
      cwd: root,
      env: { ...process.env, COGENTIA_DAEMON_URL: base, COGENTIA_MCP_VIEW: "public" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error(`MCP exited ${code}: ${stderr}`));
      resolve(stdout.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse));
    });
    child.stdin.end(`${messages.map(message => JSON.stringify(message)).join("\n")}\n`);
  });
}

async function runHttpMcp(daemonBase) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ["scripts/cogentia-mcp-http.js"], {
    cwd: root,
    env: {
      ...process.env,
      COGENTIA_DAEMON_URL: daemonBase,
      PORT: String(port),
      COGENTIA_MCP_VIEW: "public",
      COGENTIA_CORS_ORIGIN: "https://fractavolta.com,http://localhost:*",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += chunk; });
  child.stdout.on("data", () => {});
  try {
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        const response = await fetch(`${base}/health`);
        if (response.ok) break;
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
      if (attempt === 49) throw new Error(`HTTP MCP did not start: ${stderr}`);
    }
    const initialize = await postJson(`${base}/mcp`, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } });
    const tools = await postJson(`${base}/mcp`, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const health = await postJson(`${base}/mcp`, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "cogentia_health", arguments: {} } });
    const facadeTools = await (await fetch(`${base}/tools`)).json();
    const guideHealthResponse = await fetch(`${base}/guide/health`, { headers: { Origin: "https://fractavolta.com" } });
    const guideCors = guideHealthResponse.headers.get("access-control-allow-origin");
    const guideHealth = await guideHealthResponse.json();
    const guideChat = await postJson(`${base}/guide/chat`, {
      question: "What is Cogentia?",
      locale: "en",
    });
    return { initialize, tools, health, facadeTools, guideHealth, guideCors, guideChat };
  } finally {
    child.kill();
  }
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) assert.fail(await response.text());
  return response.json();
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
