#!/usr/bin/env node

import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { createRegistryAwareMcpCore, REGISTRY_TOOLS } from "./lib/cogentia-mcp-registries.js";

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/api/registries/list") {
    return res.end(JSON.stringify({ ok: true, count: 1, registries: [{ id: "registry:test", name: "Test" }] }));
  }
  if (url.pathname === "/api/registries/check") {
    return res.end(JSON.stringify({ ok: true, registry_count: 1, relation_count: 0, issues: [], warnings: [] }));
  }
  if (url.pathname === "/api/registries/show") {
    return res.end(JSON.stringify({ ok: true, registry: { id: url.searchParams.get("id"), name: "Test" } }));
  }
  if (url.pathname === "/api/registries/related") {
    return res.end(JSON.stringify({ ok: true, id: url.searchParams.get("id"), direction: url.searchParams.get("direction") || "both", relations: [] }));
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ ok: false, error: "not_found" }));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");

try {
  const address = server.address();
  const core = createRegistryAwareMcpCore({ COGENTIA_DAEMON_URL: `http://127.0.0.1:${address.port}` });

  const listed = await core.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  const names = listed.result.tools.map(t => t.name);
  const privateNames=REGISTRY_TOOLS.filter(t=>t.name.startsWith("cogentia_jhn_interactions_")).map(t=>t.name);
  for (const tool of REGISTRY_TOOLS) assert.equal(names.includes(tool.name),!privateNames.includes(tool.name) && tool.name!=="cogentia_registries_check");
  let queries=0;
  const fixtureEnv={COGENTIA_DAEMON_URL:`http://127.0.0.1:${address.port}`,COGENTIA_MCP_JHN_MUTATE:"1",COGENTIA_MCP_JHN_TOKEN:"fixture-only"};
  const fixture=createRegistryAwareMcpCore(fixtureEnv,{queryJhnInteractions:()=>{queries++;return {ok:true,fixture:true};}});
  const rpc=(c,method,params={},headers={})=>c.handleJsonRpc({jsonrpc:"2.0",id:9,method,params},{headers});
  for(const name of privateNames){
    const args=name.endsWith("get")?{packet_id:"synthetic"}:{};
    for(const headers of [{},{"x-cogentia-actor":"agent:jhn"},{authorization:"Bearer invalid"}]){
      const denied=await rpc(fixture,"tools/call",{name,arguments:args},headers);
      assert.equal(denied.result.isError,true);assert.equal(denied.result.structuredContent.error_class,"tier_forbidden");
    }
    await assert.rejects(fixture.callTool(name,args),/tier_forbidden/);
    assert.equal(queries,0);
  }
  const h={authorization:"Bearer fixture-only"};
  const listedPrivate=await rpc(fixture,"tools/list",{},h);
  for(const name of privateNames)assert.ok(listedPrivate.result.tools.some(t=>t.name===name));
  for(const name of privateNames){const allowed=await rpc(fixture,"tools/call",{name,arguments:{}},h);assert.equal(allowed.result.structuredContent.data.fixture,true);}
  assert.equal(queries,2);
  const full=createRegistryAwareMcpCore({...fixtureEnv,COGENTIA_MCP_VIEW:"full",COGENTIA_ADMIN_TOKEN:"fixture-admin",COGENTIA_MCP_ALLOW_MUTATE:"1"},{queryJhnInteractions:()=>{queries++;return {ok:true,fixture:true};}});
  for(const name of privateNames){const denied=await rpc(full,"tools/call",{name,arguments:{}});assert.equal(denied.result.isError,true);}
  assert.equal(queries,2);

  const call = await core.handleJsonRpc({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "cogentia_registry_show", arguments: { id: "registry:test" } },
  });
  assert.equal(call.result.isError, undefined);
  assert.equal(call.result.structuredContent.data.registry.id, "registry:test");

  const direct = await core.callTool("cogentia_registries_check", {});
  assert.equal(direct.ok, true);
  assert.equal(direct.registry_count, 1);

  console.log(JSON.stringify({ ok: true, status: "passed", tools: REGISTRY_TOOLS.map(t => t.name) }, null, 2));
} finally {
  server.close();
}
