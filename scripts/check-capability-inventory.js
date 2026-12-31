import assert from "node:assert/strict";
import { createMcpCore, PROTOCOL_VERSION_MODERN, MCP_META } from "./lib/cogentia-mcp-core.js";
import {
  buildCapabilityInventory,
  assertCliMcpCoverage,
  CLI_COMMANDS,
  contractFingerprint,
} from "./lib/capability-inventory.js";

import { createRegistryAwareMcpCore, REGISTRY_TOOLS } from "./lib/cogentia-mcp-registries.js";
import { MULTIMCP_SURFACE_TOOLS } from "./lib/multimcp-mcp-surface.mjs";

const offlineCore = createRegistryAwareMcpCore();
const inventory = buildCapabilityInventory({mcpSurface:offlineCore.describeMcpSurface()});
assert.throws(() => buildCapabilityInventory(), /mcp_surface_snapshot_required/);
assert.equal(inventory.ok, true);
assert.ok(inventory.mcp_tool_count >= 40, `expected many MCP tools, got ${inventory.mcp_tool_count}`);
assert.ok(inventory.skills.length >= 1);
assert.ok(inventory.patterns.length >= 1);
assert.ok(inventory.prompts.length >= 1);
assert.ok(inventory.mcp_resources.includes("cogentia://cli/catalog"));
assert.ok(inventory.mcp_resources.some((u) => u.startsWith("skill://cogentia/")));
assert.ok(inventory.mcp_resources.some((u) => u.includes("pattern/")));

const coverage = assertCliMcpCoverage(inventory);
assert.equal(coverage.ok, true, `CLI missing MCP projection: ${coverage.missing.join(", ")}`);
assert.ok(CLI_COMMANDS.some((c) => c.mcp_tool === "cogentia_grep"));

const core = createMcpCore({ COGENTIA_MCP_VIEW: "public" });

const discover = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 1,
  method: "server/discover",
  params: { _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN, [MCP_META.clientCapabilities]: {} } },
});
assert.ok(discover.result.capabilities.resources);
assert.ok(discover.result.capabilities.prompts);
assert.ok(discover.result.capabilities.completions);
assert.ok(discover.result.capabilities.extensions["io.modelcontextprotocol/skills"]);
assert.equal(discover.result.experimental.skills_delivery, "sep2640_and_tools_first");

const resources = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 2,
  method: "resources/list",
  params: { _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN, [MCP_META.clientCapabilities]: {} } },
});
assert.ok(resources.result.resources.length >= 5);
assert.equal(resources.result.ttlMs, 3_600_000);

const skillUri = resources.result.resources.find((r) => r.uri?.includes("continuation-handling/SKILL.md"));
assert.ok(skillUri, "skill resource missing");
const skillRead = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 3,
  method: "resources/read",
  params: { uri: skillUri.uri, _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN, [MCP_META.clientCapabilities]: {} } },
});
assert.ok(String(skillRead.result.contents?.[0]?.text || "").includes("continuation"));

const prompts = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 4,
  method: "prompts/list",
  params: {},
});
assert.ok(prompts.result.prompts.some((p) => p.name === "continuation_user_prompt"));

const skillsList = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 5,
  method: "skills/list",
  params: { _meta: { [MCP_META.protocolVersion]: PROTOCOL_VERSION_MODERN, [MCP_META.clientCapabilities]: {} } },
});
assert.ok(skillsList.result.skills.length >= 1);
assert.ok(skillsList.result.skills[0].resources?.length >= 1);

const patterns = await core.callTool("cogentia_pattern_list");
assert.equal(patterns.ok, true);
assert.ok(patterns.count >= 1);
const one = await core.callTool("cogentia_pattern_get", { id: "capability-symmetry" });
assert.equal(one.ok, true);
assert.equal(one.pattern.slug, "capability-symmetry");

const catalog = await core.callTool("cogentia_cli_catalog");
assert.equal(catalog.ok, true);
assert.ok(catalog.mcp_tool_count >= 40);

const publicList = await core.handleJsonRpc({ jsonrpc: "2.0", id: 6, method: "tools/list", params: {} });
const names = publicList.result.tools.map((t) => t.name);
for (const name of ["cogentia_health", "cogentia_grep", "cogentia_pattern_list", "cogentia_docs_query", "cogentia_repos"]) {
  assert.ok(names.includes(name), `public tools/list missing ${name}`);
}
assert.ok(publicList.result.tools.every((t) => t.annotations && typeof t.annotations.readOnlyHint === "boolean"));

const complete = await core.handleJsonRpc({
  jsonrpc: "2.0",
  id: 7,
  method: "completion/complete",
  params: { ref: { type: "ref/prompt" }, argument: { name: "name", value: "cont" } },
});
assert.ok(complete.result.completion.values.some((v) => String(v).includes("continuation")));

// Compare the actual RPC contracts, not only minimum cardinalities.
const token = "fixture-only-jhn-token";
const configuredEnv = {
  COGENTIA_MCP_VIEW: "public",
  COGENTIA_MCP_JHN_MUTATE: "1",
  COGENTIA_MCP_JHN_TOKEN: token,
  COGENTIA_JHN_WORK_COMMISSION_STORE: "/fixture/work",
  COGENTIA_JHN_CANONICAL_STORE_PATH: "/fixture/canonical",
};
const program = { tools: MULTIMCP_SURFACE_TOOLS };
const tasks = {
  durable: true,
  shouldCreate: () => { throw Error("inventory must not invoke a task"); },
  create: () => { throw Error("inventory must not create a task"); },
  get: () => { throw Error("inventory must not read a task"); },
  update: () => { throw Error("inventory must not update a task"); },
  cancel: () => { throw Error("inventory must not cancel a task"); },
};
const jhnMeta = {
  "cogentia.actor": "agent:jhn",
  "cogentia.principal_ref": "principal:jhn",
  "cogentia.jhn_token": token,
};
const profileResults = [];
for (const fixture of [
  { name: "bare", core, exposed: [], absent: ["multimcp_search", "cogentia_work_observe"] },
  { name: "registry/public", core: createRegistryAwareMcpCore({COGENTIA_MCP_VIEW:"public"}),
    exposed: REGISTRY_TOOLS.filter(t=>!t.name.startsWith("cogentia_jhn_interactions_") && t.name!=="cogentia_registries_check").map(t=>t.name), absent: ["multimcp_search", "cogentia_work_observe", "cogentia_jhn_interactions_list", "cogentia_jhn_interactions_get"] },
  { name: "registry/legacy-oauth", core: createRegistryAwareMcpCore({...configuredEnv,COGENTIA_MCP_OAUTH_ISSUER:"https://fixture.invalid"}),
    exposed: ["cogentia_identity"], absent: ["operium_calendar_schedule","cogentia_agent_mail_provision"] },
  { name: "program/no-task-adapter", core: createRegistryAwareMcpCore(configuredEnv,{mcpProgramSurface:program}),
    meta:jhnMeta, exposed:["multimcp_search","multimcp_describe","cogentia_work_observe"], absent:["multimcp_program_execute"] },
  { name: "program/anonymous", core: createRegistryAwareMcpCore(configuredEnv,{mcpProgramSurface:program,mcpTasksAdapter:tasks}),
    exposed:["multimcp_search","multimcp_describe"], absent:["multimcp_program_execute","cogentia_work_observe","cogentia_agent_mail_provision"] },
  { name: "program/jhn", core: createRegistryAwareMcpCore(configuredEnv,{mcpProgramSurface:program,mcpTasksAdapter:tasks,scheduleOperiumCalendar:()=>{throw Error("inventory must not schedule");}}),
    meta:jhnMeta, exposed:["multimcp_program_execute","cogentia_work_observe","cogentia_agent_mail_provision","operium_calendar_schedule"], absent:[] },
  { name: "full/admin", core: createRegistryAwareMcpCore({COGENTIA_MCP_VIEW:"full",COGENTIA_ADMIN_TOKEN:"fixture-admin",COGENTIA_MCP_ALLOW_MUTATE:"1"}),
    exposed:["cogentia_agent_mail_provision"], absent:["cogentia_work_observe","multimcp_program_execute"] },
]) {
  const request = async (method,params={}) => {
    const reply = await fixture.core.handleJsonRpc({jsonrpc:"2.0",id:9,method,params:{
      ...params,_meta:{[MCP_META.protocolVersion]:PROTOCOL_VERSION_MODERN,[MCP_META.clientCapabilities]:{},...fixture.meta}
    }});
    assert.ok(reply.result && !reply.result.isError, JSON.stringify(reply));
    return reply.result;
  };
  const getTool = async name => (await request("tools/call",{name,arguments:{}})).structuredContent.data;
  const listed = (await request("tools/list")).tools;
  const resourceList = (await request("resources/list")).resources;
  const inv = await getTool("cogentia_cli_catalog");
  const projection = inv.mcp_surface;
  const listing = await request("tools/list");
  assert.deepEqual(inv.mutate_tools, listing._cogentia.mutate_tools, fixture.name);
  assert.deepEqual(inv.private_read_tools, listing._cogentia.private_read_tools, fixture.name);
  assert.ok(projection, fixture.name);
  const names = listed.map(t=>t.name).sort();
  assert.deepEqual(projection.tools.filter(t=>t.exposed).map(t=>t.name), names, fixture.name);
  assert.equal(projection.exposed_count, listed.length);
  assert.equal(projection.catalogue_role, listing._cogentia.catalogue_role);
  if(projection.catalogue_role==="usage")assert.ok(projection.tools.every(t=>!t.exposed||t.catalogue_role==="usage"),fixture.name);
  assert.equal(projection.declared_count, inv.mcp_tool_count);
  for (const t of listed) {
    const row = projection.tools.find(x=>x.name===t.name);
    assert.equal(row.active,true);
    assert.equal(row.exposed_contract_sha256,contractFingerprint(t));
    assert.equal(row.tested,null);
  }
  for(const name of fixture.exposed) assert.ok(names.includes(name), fixture.name+" missing "+name);
  for(const name of fixture.absent) assert.ok(!names.includes(name), fixture.name+" unexpectedly exposed "+name);
  assert.equal(projection.exposed_contract_sha256,contractFingerprint([...listed].sort((a,b)=>a.name.localeCompare(b.name))));
  assert.equal(projection.resource_contract_sha256,contractFingerprint([...resourceList].sort((a,b)=>a.uri.localeCompare(b.uri))));
  assert.deepEqual(inv.mcp_resources,resourceList.map(r=>r.uri));
  const resource = await request("resources/read",{uri:"cogentia://capability/catalog"});
  assert.deepEqual(JSON.parse(resource.contents[0].text).mcp_surface,projection,fixture.name+" resource");
  assert.deepEqual((await getTool("cogentia_symmetry_audit")).mcp_surface,projection,fixture.name+" audit");
  profileResults.push({profile:fixture.name,declared:projection.declared_count,active:projection.active_count,exposed:projection.exposed_count});
}
assert.equal(contractFingerprint({b:2,a:1}),contractFingerprint({a:1,b:2}));
assert.notEqual(contractFingerprint({inputSchema:{type:"string"}}),contractFingerprint({inputSchema:{type:"number"}}));

console.log(JSON.stringify({
  ok: true,
  test: "capability_inventory_mcp_surface",
  mcp_tools: inventory.mcp_tool_count,
  skills: inventory.skills.length,
  patterns: inventory.patterns.length,
  resources: resources.result.resources.length,
  sep2640_skills: skillsList.result.skills.length,
  profiles: profileResults,
}, null, 2));
