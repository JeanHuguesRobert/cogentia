import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { verifyMcpOAuthToken } from "../lib/mcp-oauth-token.js";
import { createMcpCore } from "../lib/cogentia-mcp-core.js";

const NAME = "cogentia_fracta2_shell_probe";
const keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
const issuer = "https://issuer.example.org";
const audience = "https://mcp.example.org/mcp";
async function signedProof(changes = {}) {
  const claims = { iss: issuer, aud: audience, sub: "principal:jhn",
    exp: Math.floor(Date.now()/1000)+600, scope: "cogentia.private.read", client_id: "fixture-client", ...changes };
  const b64 = v => Buffer.from(JSON.stringify(v)).toString("base64url");
  const input = b64({alg:"ES256",kid:"fixture"})+"."+b64(claims);
  const raw = input+"."+sign("sha256",Buffer.from(input),{key:keys.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
  return verifyMcpOAuthToken(raw,{issuer:claims.iss,audience,jwksUrl:claims.iss+"/jwks",
    fetch:async()=>({ok:true,json:async()=>({keys:[{...keys.publicKey.export({format:"jwk"}),kid:"fixture",alg:"ES256"}]})})});
}

const env = {
  COGENTIA_MCP_VIEW: "public",
  COGENTIA_MCP_JHN_MUTATE: "1",
  COGENTIA_MCP_JHN_TOKEN: "test-only-jhn-token",
};

test("anonymous MCP tools/list excludes Fracta2 shell probe", async () => {
  const core = createMcpCore(env);
  const response = await core.handleJsonRpc({
    jsonrpc: "2.0", id: 1, method: "tools/list", params: {},
  }, { headers: {} });
  assert.ok(response.result);
  assert.equal(response.result.tools.some(tool => tool.name === NAME), false);
});

test("JHN-attested MCP tools/list includes Fracta2 shell probe", async () => {
  const core = createMcpCore(env);
  const response = await core.handleJsonRpc({
    jsonrpc: "2.0", id: 2, method: "tools/list", params: {},
  }, { headers: {
    authorization: "Bearer test-only-jhn-token",
    "x-cogentia-actor": "agent:jhn",
  } });
  assert.ok(response.result);
  assert.equal(response.result.tools.some(tool => tool.name === NAME), true);
});

test("invalid JHN credential does not expose Fracta2 shell probe", async () => {
  const core = createMcpCore(env);
  const response = await core.handleJsonRpc({
    jsonrpc: "2.0", id: 3, method: "tools/list", params: {},
  }, { headers: {
    authorization: "Bearer wrong",
    "x-cogentia-actor": "agent:jhn",
  } });
  assert.ok(response.result);
  assert.equal(response.result.tools.some(tool => tool.name === NAME), false);
});

test("OAuth-configured discovery advertises protected shell with oauth2 scheme but still denies unauthenticated execution", async () => {
  const core = createMcpCore({ ...env, COGENTIA_MCP_OAUTH_ISSUER: "https://issuer.example.org" });
  const listing = await core.handleJsonRpc({ jsonrpc:"2.0", id:4, method:"tools/list", params:{} }, { headers:{} });
  const tool = listing.result.tools.find(t => t.name === NAME);
  assert.ok(tool);
  assert.deepEqual(tool.securitySchemes, [{ type:"oauth2", scopes:["cogentia.private.read"] }]);
  const invoked = await core.handleJsonRpc({ jsonrpc:"2.0", id:5, method:"tools/call",
    params:{ name:NAME, arguments:{} } }, { headers:{} });
  assert.equal(invoked.result.isError, true);
  assert.match(JSON.stringify(invoked.result), /tier_forbidden/);
});

test("OAuth verified private-read principal exposes shell without granting mutation", async () => {
  const core = createMcpCore({
    ...env,
    COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS: JSON.stringify([{ issuer: "https://issuer.example.org", subject: "principal:jhn", principal: "principal:jhn" }]),
    COGENTIA_MCP_OAUTH_ISSUER: "https://issuer.example.org",
  });
  const transport = {
    headers: {},
    oauthPrincipal: await signedProof(),
  };
  const listing = await core.handleJsonRpc({ jsonrpc:"2.0", id:6, method:"tools/list", params:{} }, transport);
  assert.ok(listing.result.tools.some(t => t.name === NAME));
  const mutate = await core.handleJsonRpc({ jsonrpc:"2.0", id:7, method:"tools/call",
    params: { name:"cogentia_concepts_init", arguments:{} } }, transport);
  assert.equal(mutate.result.isError, true);
  assert.match(JSON.stringify(mutate.result), /tier_forbidden/);
});

test("unknown issuer never maps to JHN private read", async () => {
  const core = createMcpCore({
    ...env,
    COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS: JSON.stringify([
      { issuer:"https://first.example.org", subject:"same-sub", principal:"principal:jhn" },
    ]),
  });
  const response = await core.handleJsonRpc({ jsonrpc:"2.0", id:8, method:"tools/call",
    params:{name:NAME,arguments:{}} }, { headers:{}, oauthPrincipal:await signedProof({iss:"https://second.example.org",sub:"same-sub"}) });
  assert.equal(response.result.isError, true);
  assert.match(JSON.stringify(response.result), /tier_forbidden/);
});

test("forged, copied and removed-client evidence never exposes legacy private-read tools", async()=>{
  const proof=await signedProof();
  const binding={issuer,subject:"principal:jhn",principal:"principal:jhn",client_ids:["fixture-client"]};
  for(const [evidence,client_ids,allowed] of [
    [proof,["fixture-client"],true], [{...proof},["fixture-client"],false],
    [{verified:true,issuer,subject:"principal:jhn",scopes:["cogentia.private.read"]},["fixture-client"],false],
    [proof,[],false], [proof,["different-client"],false], [proof,null,false]
  ]){
    const core=createMcpCore({...env,COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS:JSON.stringify([{...binding,client_ids}])});
    const result=await core.handleJsonRpc({jsonrpc:"2.0",id:9,method:"tools/list",params:{}},{headers:{},oauthPrincipal:evidence});
    assert.equal(result.result.tools.some(t=>t.name===NAME),allowed);
  }
});
