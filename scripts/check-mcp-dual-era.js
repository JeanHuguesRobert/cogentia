#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  createMcpCore,
  PROTOCOL_VERSION,
  PROTOCOL_VERSION_MODERN,
  SUPPORTED_PROTOCOLS,
  ERR_UNSUPPORTED_PROTOCOL_VERSION,
  MCP_META,
  MUTATE_TOOLS,
  PRIVATE_READ_TOOLS,
  transportFromHttpRequest,
  ENVELOPE_KIND,
} from "./lib/cogentia-mcp-core.js";
import {
  extractCitations,
  extractContinuation,
  wrapToolResult,
  wrapToolError,
  extractCorrelation,
} from "./lib/cogentia-mcp-envelope.js";

const publicCore = createMcpCore({
  COGENTIA_DAEMON_URL: "http://127.0.0.1:8790",
  COGENTIA_MCP_VIEW: "public",
});

const init = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "dual-era-test", version: "1" },
  },
});
assert.equal(init.result.protocolVersion, PROTOCOL_VERSION);
assert.equal(init.result.serverInfo.name, "cogentia-mcp");
assert.match(init.result.instructions, /mutate_static=off/);
assert.match(init.result.instructions, /jhn_mutate_configured=/);

const discover = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 3,
  method: "server/discover",
  params: {
    _meta: {
      [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN,
      [MCP_META.clientInfo]: { name: "dual-era-test", version: "1" },
    },
  },
});
assert.equal(discover.result.resultType, "complete");
assert.ok(discover.result.supportedVersions.includes(PROTOCOL_VERSION_MODERN));
assert.ok(discover.result.supportedVersions.includes(PROTOCOL_VERSION));
assert.ok(discover.result.experimental?.skills_count >= 1);
assert.ok(["tools_first", "sep2640_and_tools_first"].includes(discover.result.experimental?.skills_delivery));
assert.ok(discover.result.capabilities?.resources);
assert.ok(discover.result.capabilities?.extensions?.["io.modelcontextprotocol/skills"]);

const modernList = await publicCore.handleJsonRpc(
  {
    jsonrpc: "2.0",
    id: 4,
    method: "tools/list",
    params: { _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN, [MCP_META.clientCapabilities]: {} } },
  },
  { protocolVersionHeader: PROTOCOL_VERSION_MODERN, mcpMethod: "tools/list" },
);
assert.equal(modernList.result.ttlMs, 3_600_000);
assert.equal(modernList.result._meta[MCP_META.protocolVersion], PROTOCOL_VERSION_MODERN);
const publicNames = modernList.result.tools.map((t) => t.name);
assert.ok(publicNames.includes("cogentia_continuation_list"));
assert.ok(publicNames.includes("cogentia_continuation_inspect"));
assert.ok(publicNames.includes("cogentia_health"));
assert.ok(publicNames.includes("cogentia_agent_start"));
assert.ok(publicNames.includes("cogentia_risk_assess"));
assert.ok(publicNames.includes("cogentia_skill_list"));
assert.ok(publicNames.includes("cogentia_skill_get"));
assert.ok(publicNames.includes("cogentia_continuation_schema"));
assert.ok(publicNames.includes("cogentia_docs_inspect"));
assert.ok(!publicNames.includes("cogentia_docs_gaps")); // operator discovery, not a dispatch restriction
assert.ok(!publicNames.includes("cogentia_corpus_privacy")); // operator discovery, not a dispatch restriction
assert.ok(!publicNames.includes("cogentia_consolidate")); // operator discovery, not a dispatch restriction
assert.ok(!publicNames.includes("cogentia_embeddings_status")); // operator discovery, not a dispatch restriction
assert.ok(publicNames.includes("cogentia_mandate_attenuation_check"));
assert.ok(!publicNames.includes("cogentia_config_hygiene_audit"));
assert.ok(!publicNames.includes("cogentia_vault_list"));
assert.ok(!publicNames.includes("cogentia_vault_describe"));
assert.match(init.result.instructions, /cogentia_skill_get/);
for (const name of MUTATE_TOOLS) {
  assert.ok(!publicNames.includes(name), `public tools/list must hide ${name}`);
}
for (const name of PRIVATE_READ_TOOLS) {
  assert.ok(!publicNames.includes(name), `public tools/list must hide ${name}`);
}
assert.equal(modernList.result._cogentia?.allowMutate, false);
assert.equal(modernList.result._cogentia?.view, "public");

// Phase 2 skills (no daemon required)
const skillList = await publicCore.callTool("cogentia_skill_list");
assert.equal(skillList.ok, true);
assert.ok(skillList.count >= 1);
assert.ok(skillList.skills.some((s) => s.slug === "continuation-handling"));
const skillGet = await publicCore.callTool("cogentia_skill_get", { id: "continuation-handling" });
assert.equal(skillGet.ok, true);
assert.ok(String(skillGet.body_markdown || "").includes("continuation"));
const skillMissing = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 61,
  method: "tools/call",
  params: { name: "cogentia_skill_get", arguments: { id: "does-not-exist-skill" } },
});
assert.equal(skillMissing.result.isError, true);
assert.equal(skillMissing.result.structuredContent?.error_class, "skill_not_found");
assert.equal(skillMissing.result.structuredContent?.envelope?.kind, ENVELOPE_KIND);

// Phase 3 envelope unit checks (no daemon)
const sampleSearch = {
  ok: true,
  results: [
    {
      id: "cogentia:research/x.md#L1-L2",
      repo: "cogentia",
      path: "research/x.md",
      start_line: 1,
      end_line: 2,
    },
  ],
};
const cites = extractCitations(sampleSearch);
assert.equal(cites.length, 1);
assert.equal(cites[0].source_id, "cogentia:research/x.md#L1-L2");
const cont = extractContinuation("cogentia_continuation_list", {
  ok: true,
  count: 1,
  continuations: [{ id: "ctn_test", status: "active", question: "Q?", kind: "judgment" }],
});
assert.equal(cont.id, "ctn_test");
const wrapped = wrapToolResult("cogentia_search", sampleSearch, {
  protocolEra: "modern",
  view: "public",
  correlation: { traceparent: "00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01" },
});
assert.equal(wrapped.envelope.kind, ENVELOPE_KIND);
assert.equal(wrapped.citations.length, 1);
assert.equal(wrapped.skill_hint, "corpus-evidence-retrieval");
assert.equal(wrapped.correlation.traceparent.startsWith("00-"), true);
const errWrap = wrapToolError("cogentia_continuation_emit", new Error("tier_forbidden: no"), {
  protocolEra: "legacy",
  view: "public",
});
assert.equal(errWrap.error_class, "tier_forbidden");
// Failure projection must preserve causal metadata without copying protected
// payloads, actor identifiers, commands, or arbitrary stack traces.
const hostError=Object.assign(new Error("host operation failed"),{
  error_class:"remote_host_probe_failed",
  diagnostic:{phase:"host_attestation",system_code:"ENOENT",execution_outcome:"not_dispatched",elapsed_ms:17,stdout:"PRIVATE_OUTPUT"},
  trace:{protocol:"cogentia.host_capability_trace/v1",trace_id:"hct_fixture",status:"error",effect_observation:"not_dispatched",
    actor:"PRIVATE_ACTOR",mandate:"PRIVATE_MANDATE",provider_receipt:null,verification:{ok:false,accounting_complete:false}}
});
const privateFailure=wrapToolError("cogentia_host_process_run",hostError,{view:"full",allowMutate:true});
assert.equal(privateFailure.error.diagnostic.phase,"host_attestation");
assert.equal(privateFailure.error.diagnostic.system_code,"ENOENT");
assert.equal(privateFailure.error.diagnostic.execution_outcome,"not_dispatched");
assert.equal(privateFailure.error.trace.trace_id,"hct_fixture");
assert.equal(privateFailure.error.trace.effect_observation,"not_dispatched");
assert.doesNotMatch(JSON.stringify(privateFailure),/PRIVATE_OUTPUT|PRIVATE_ACTOR|PRIVATE_MANDATE/);
const publicFailure=wrapToolError("cogentia_host_process_run",hostError,{view:"public"});
assert.equal(publicFailure.error.diagnostic,undefined);
assert.equal(publicFailure.error.trace,undefined);

assert.equal(extractCorrelation({ traceparent: "00-aa-bb-01" }).traceparent, "00-aa-bb-01");

const bad = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 5,
  method: "tools/list",
  params: { _meta: { [MCP_META.protocolVersion]: "1900-01-01" } },
});
assert.equal(bad.error.code, ERR_UNSUPPORTED_PROTOCOL_VERSION);

const transport = transportFromHttpRequest({
  headers: {
    "mcp-protocol-version": PROTOCOL_VERSION_MODERN,
    "mcp-method": "tools/call",
    "mcp-name": "cogentia_search",
  },
});
assert.equal(transport.protocolVersionHeader, PROTOCOL_VERSION_MODERN);
assert.ok(SUPPORTED_PROTOCOLS.has(PROTOCOL_VERSION_MODERN));

// Test John CLI MCP projection (issue #112 / Option A)
const johnCall = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 60,
  method: "tools/call",
  params: {
    name: "cogentia_john_run",
    arguments: {
      prompt: "Hello from MCP test",
      capability: "john.converse",
      handler: { id: "mock.echo", kind: "mock" },
    },
  },
});
assert.equal(johnCall.result.isError, undefined);
const johnData = johnCall.result.structuredContent.data;
assert.equal(johnData.ok, true);
assert.equal(johnData.status, "completed");
assert.equal(johnData.text, "Mock handler received: Hello from MCP test");
assert.ok(johnData.packet_id.startsWith("urn:cop:packet:john:"));
assert.equal(johnData.accounting.observed_steps, 1);
assert.equal(johnData.odyssey.lifecycle.isReturned, true);

// Mutate gate without daemon round-trip
const mutateDenied = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 6,
  method: "tools/call",
  params: {
    name: "cogentia_continuation_emit",
    arguments: { question: "should be blocked" },
  },
});
assert.equal(mutateDenied.result.isError, true);
assert.match(mutateDenied.result.content[0].text, /tier_forbidden/);
assert.equal(mutateDenied.result.structuredContent?.error_class, "tier_forbidden");
assert.equal(mutateDenied.result.structuredContent?.ok, false);

const privateReadDenied = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 63,
  method: "tools/call",
  params: { name: "cogentia_config_hygiene_audit", arguments: {} },
});
assert.equal(privateReadDenied.result.isError, true);
assert.equal(privateReadDenied.result.structuredContent?.error_class, "tier_forbidden");

for (const name of ["cogentia_vault_list", "cogentia_vault_describe"]) {
  const denied = await publicCore.handleJsonRpc({jsonrpc:"2.0",id:161,
    method:"tools/call",params:{name,arguments:name.endsWith("describe") ? {key:"cloudflare_api_key"} : {}}});
  assert.equal(denied.result.isError,true,`${name} must reject anonymous requests`);
  assert.equal(denied.result.structuredContent?.error_class,"tier_forbidden");
}

// Phase 5: JHN attestation unlocks mutate tools without full admin view
const jhnCore = createMcpCore({
  COGENTIA_DAEMON_URL: "http://127.0.0.1:8790",
  COGENTIA_MCP_VIEW: "public",
  COGENTIA_MCP_JHN_MUTATE: "1",
  COGENTIA_MCP_JHN_TOKEN: "test-jhn-token",
});
assert.equal(jhnCore.jhnMutateConfigured, true);
const jhnList = await jhnCore.handleJsonRpc(
  {
    jsonrpc: "2.0",
    id: 62,
    method: "tools/list",
    params: {
      _meta: {
        "cogentia.actor": "agent:jhn.subagent:elf-a",
        "cogentia.jhn_token": "test-jhn-token",
      },
    },
  },
  { headers: { authorization: "Bearer test-jhn-token", "x-cogentia-actor": "agent:jhn.subagent:elf-a" } }
);
const jhnNames = jhnList.result.tools.map((t) => t.name);
for (const name of MUTATE_TOOLS) {
  if (["operium_calendar_schedule", "cogentia_mandate_delegate"].includes(name)) {
    assert.ok(!jhnNames.includes(name), "unconfigured or root-only tool must not be exposed: " + name);
    continue;
  }
  assert.ok(jhnNames.includes(name), `JHN tools/list must include ${name}`);
}
for (const name of PRIVATE_READ_TOOLS) {
  if (["cogentia_work_observe", "cogentia_jhn_interactions_list", "cogentia_jhn_interactions_get"].includes(name)) {
    assert.ok(!jhnNames.includes(name), "unconfigured or root-only tool must not be exposed: " + name);
    continue;
  }
  assert.ok(jhnNames.includes(name), `JHN tools/list must include ${name}`);
}
assert.equal(jhnList.result._cogentia.auth, "jhn");

const fullCore = createMcpCore({
  COGENTIA_DAEMON_URL: "http://127.0.0.1:8790",
  COGENTIA_MCP_VIEW: "full",
  COGENTIA_ADMIN_TOKEN: "test-admin-token",
  COGENTIA_MCP_ALLOW_MUTATE: "1",
});
assert.equal(fullCore.view, "full");
assert.equal(fullCore.allowMutate, true);
const fullList = await fullCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 7,
  method: "tools/list",
  params: {},
});
const fullNames = fullList.result.tools.map((t) => t.name);
for (const name of MUTATE_TOOLS) {
  if (["operium_calendar_schedule", "cogentia_mandate_delegate"].includes(name)) {
    assert.ok(!fullNames.includes(name), "unconfigured or root-only tool must not be exposed: " + name);
    continue;
  }
  assert.ok(fullNames.includes(name), `full+mutate tools/list must include ${name}`);
}
for (const name of PRIVATE_READ_TOOLS) {
  if (["cogentia_work_observe", "cogentia_jhn_interactions_list", "cogentia_jhn_interactions_get"].includes(name)) {
    assert.ok(!fullNames.includes(name), "unconfigured or root-only tool must not be exposed: " + name);
    continue;
  }
  assert.ok(fullNames.includes(name), `full tools/list must include ${name}`);
}

// Explicit test of cogentia_john_run via JSON-RPC tools/call
const johnRpcResult = await publicCore.handleJsonRpc({
  jsonrpc: "2.0",
  id: 88,
  method: "tools/call",
  params: {
    name: "cogentia_john_run",
    arguments: {
      prompt: "Synthesize anti-capture principles",
      handler: { id: "mock.echo", kind: "mock" },
      capability: "john.research",
      principal_id: "user:auditor",
      mandate_id: "mandate:audit",
      budget_id: "budget:test",
      exposure: "bounded",
      max_steps: 2,
    },
  },
});
assert.equal(johnRpcResult.result.isError, undefined);
const johnWrapped = JSON.parse(johnRpcResult.result.content[0].text);
const johnPayload = johnWrapped.data;
assert.equal(johnPayload.ok, true);
assert.ok(johnPayload.packet_id.startsWith("urn:cop:packet:john:"));
assert.equal(johnPayload.status, "completed");
assert.equal(johnPayload.odyssey.lifecycle.status, "returned");
assert.ok(johnPayload.yield.semantic_yield);
assert.equal(johnPayload.odyssey.lifecycle.isReturned, true);
assert.equal(johnPayload.odyssey.journey.hopsCount, 3);
assert.equal(johnPayload.accounting.ithaca_returned, true);

// Optional live daemon checks (P1 routes) + Phase 3 envelope via tools/call
let live = { daemon: false };
try {
  const health = await publicCore.callTool("cogentia_health");
  live.daemon = true;
  live.health_ok = health?.ok !== false;

  const list = await publicCore.callTool("cogentia_continuation_list", { status: "alive" });
  assert.equal(list.ok, true);
  assert.ok(Array.isArray(list.continuations));
  assert.equal(list.skill_hint, "continuation-handling");
  assert.equal(list.protocol, "cogentia.continuation.v2");
  live.continuation_list = true;
  live.continuation_count = list.count ?? list.continuations.length;

  const enveloped = await publicCore.handleJsonRpc({
    jsonrpc: "2.0",
    id: 90,
    method: "tools/call",
    params: {
      name: "cogentia_search",
      arguments: { query: "continuation", limit: 2 },
      _meta: {
        [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN,
        [MCP_META.clientCapabilities]: {},
        traceparent: "00-11111111111111111111111111111111-2222222222222222-01",
      },
    },
  }, { protocolVersionHeader: PROTOCOL_VERSION_MODERN });
  const envBody = enveloped.result.structuredContent;
  assert.equal(envBody.envelope.kind, ENVELOPE_KIND);
  assert.equal(envBody.tool, "cogentia_search");
  assert.equal(envBody.protocol_era, "modern");
  assert.ok(Array.isArray(envBody.citations));
  assert.equal(envBody.correlation.traceparent.includes("1111"), true);
  assert.equal(enveloped.result._meta?.traceparent.includes("1111"), true);
  live.envelope_search = true;

  const listEnv = await publicCore.handleJsonRpc({
    jsonrpc: "2.0",
    id: 91,
    method: "tools/call",
    params: { name: "cogentia_continuation_list", arguments: { status: "alive" } },
  });
  const listBody = listEnv.result.structuredContent;
  assert.equal(listBody.tool, "cogentia_continuation_list");
  if (listBody.data?.count > 0) {
    assert.ok(listBody.continuation?.id);
    assert.equal(listBody.skill_hint, "continuation-handling");
  }
  live.envelope_continuation_list = true;

  try {
    const gaps = await publicCore.callTool("cogentia_docs_gaps", { limit: 5 });
    assert.equal(gaps.protocol, "cogentia.docs_gaps.v1");
    assert.ok(typeof gaps.total === "number");
    live.docs_gaps = true;
  } catch (e) {
    live.docs_gaps_error = e.message;
  }
  try {
    const privacy = await publicCore.callTool("cogentia_corpus_privacy");
    assert.equal(privacy.protocol, "cogentia.corpus_privacy.v1");
    assert.ok(typeof privacy.leak_count === "number");
    live.corpus_privacy = true;
  } catch (e) {
    live.corpus_privacy_error = e.message;
  }
  try {
    const cons = await publicCore.callTool("cogentia_consolidate", {});
    assert.equal(cons.protocol, "cogentia.consolidate.v1");
    assert.equal(cons.read_only, true);
    live.consolidate = true;
  } catch (e) {
    live.consolidate_error = e.message;
  }
  try {
    const emb = await publicCore.callTool("cogentia_embeddings_status");
    assert.equal(emb.protocol, "cogentia.embeddings_status.v1");
    assert.ok(!("path" in emb) || emb.path == null);
    live.embeddings_status = true;
  } catch (e) {
    live.embeddings_status_error = e.message;
  }

  try {
    const schema = await publicCore.callTool("cogentia_continuation_schema");
    assert.equal(schema.ok, true);
    assert.equal(schema.protocol, "cogentia.continuation.v2");
    live.continuation_schema = true;
  } catch (e) {
    live.continuation_schema_error = e.message;
  }
  try {
    const agentStart = await publicCore.callTool("cogentia_agent_start");
    assert.equal(agentStart.protocol, "cogentia.agent_start.v1");
    assert.ok(Array.isArray(agentStart.mcp_playbook));
    live.agent_start = true;
  } catch (e) {
    live.agent_start_error = e.message;
  }

  if (list.continuations.length) {
    const id = list.continuations[0].id;
    const inspected = await publicCore.callTool("cogentia_continuation_inspect", { id });
    assert.equal(inspected.ok, true);
    assert.equal(inspected.continuation.id, id);
    assert.ok(!inspected.continuation.requester, "public inspect must not expose requester");
    live.continuation_inspect = true;
  } else {
    const missing = await publicCore.handleJsonRpc({
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "cogentia_continuation_inspect", arguments: { id: "does-not-exist-p1" } },
    });
    // daemon returns HTTP 404 → tool error text, or structured ok:false depending on path
    assert.ok(missing.result.isError === true || missing.result.content?.[0]?.text);
    live.continuation_inspect_missing = true;
  }
} catch (error) {
  live.daemon_error = error.message;
}

// FBF 2026-11-23: modern request metadata and removed legacy methods.
const modernPing = await publicCore.handleJsonRpc({
  jsonrpc: "2.0", id: 801, method: "ping",
  params: { _meta: {
    [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN,
    [MCP_META.clientCapabilities]: {},
  } },
});
assert.equal(modernPing.error?.code, -32601);
const missingCapabilities = await publicCore.handleJsonRpc({
  jsonrpc: "2.0", id: 802, method: "tools/list",
  params: { _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN } },
});
assert.equal(missingCapabilities.error?.code, -32602);
const headerMismatch = await publicCore.handleJsonRpc({
  jsonrpc: "2.0", id: 803, method: "tools/list",
  params: { _meta: {
    [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN,
    [MCP_META.clientCapabilities]: {},
  } },
}, { protocolVersionHeader: PROTOCOL_VERSION_MODERN, mcpMethod: "tools/call" });
assert.equal(headerMismatch.error?.code, -32020);

console.log(JSON.stringify({
  ok: true,
  dual_era: true,
  legacy_initialize: PROTOCOL_VERSION,
  modern_discover: PROTOCOL_VERSION_MODERN,
  supported: [...SUPPORTED_PROTOCOLS],
  public_tool_count: publicNames.length,
  full_mutate_tool_count: fullNames.length,
  mutate_tools: [...MUTATE_TOOLS],
  live,
}, null, 2));

