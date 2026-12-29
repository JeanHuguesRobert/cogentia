import assert from "node:assert/strict";
import { grantSideEffectAuthorization, resetAuthorizationStore, authorizationFromUtterance } from "./lib/side-effect-authorization.js";
import { prepareCommunicationSend } from "./lib/communication-send.js";
import { createMcpCore } from "./lib/cogentia-mcp-core.js";

resetAuthorizationStore();
assert.equal(authorizationFromUtterance("On va lui envoyer ce document.").granted, false);
const prepared = prepareCommunicationSend({ to: ["ext@example.invalid"], subject: "Hello", body: "exact body" });
assert.equal(prepared.phase, "EXPOSE");
assert.equal(prepared.exposed_message.body, "exact body");
assert.match(prepared.note, /no message sent or draft saved/);
assert.equal(prepared.packet, undefined, "preview must not emit a continuation asking for a grant");
assert.match(prepared.payload_hash, /^sha256:[a-f0-9]{64}$/);
assert.throws(() => grantSideEffectAuthorization({
  principal: "principal:test", action_class: "gmail.send", target: prepared.target, payload: prepared.payload,
  direct_send_exception: { approved_by_principal: true, payload_hash: prepared.payload_hash, justification: "caller claim", approval_reference: "caller claim" },
}), (e) => e.error_class === "explicit_send_exception_required");
const core = createMcpCore({ COGENTIA_MCP_VIEW: "full", COGENTIA_ADMIN_TOKEN: "admin-test", COGENTIA_MCP_ALLOW_MUTATE: "1" });
assert.equal(core.tools.some(t => t.name === "cogentia_communication_send"), false);
const exposed = await core.callTool("cogentia_communication_prepare", { to: ["ext@example.invalid"], subject: "MCP", body: "preview only" });
assert.equal(exposed.exposed_message.body, "preview only");
await assert.rejects(() => core.callTool("cogentia_communication_send", { prepared: exposed, side_effect_authorization: null }));
const publicCore = createMcpCore({ COGENTIA_MCP_VIEW: "public" });
assert.equal(publicCore.tools.some(t => ["cogentia_communication_send", "cogentia_communication_prepare"].includes(t.name)), false);
console.log(JSON.stringify({ ok: true, test: "communication_preview_and_non_emission", send_route_absent: true }));
