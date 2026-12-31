import assert from "node:assert/strict";
import { prepareCommunicationSend } from "./lib/communication-send.js";
import { createMcpCore } from "./lib/cogentia-mcp-core.js";

const prepared = prepareCommunicationSend({ to: ["ext@example.invalid"], subject: "Hello", body: "exact body" });
assert.equal(prepared.phase, "EXPOSE");
assert.equal(prepared.exposed_message.body, "exact body");
assert.match(prepared.note, /no message sent or draft saved/);
assert.equal(prepared.packet, undefined, "preview must not emit a continuation asking for a grant");
assert.match(prepared.payload_hash, /^sha256:[a-f0-9]{64}$/);
const core = createMcpCore({ COGENTIA_MCP_VIEW: "full", COGENTIA_ADMIN_TOKEN: "admin-test", COGENTIA_MCP_ALLOW_MUTATE: "1" });
assert.equal(core.tools.some(t => t.name === "cogentia_communication_send"), false);
const exposed = await core.callTool("cogentia_communication_prepare", { to: ["ext@example.invalid"], subject: "MCP", body: "preview only" });
assert.equal(exposed.exposed_message.body, "preview only");
assert.equal(core.tools.some(t => t.name === "cogentia_communication_send"), false);
const publicCore = createMcpCore({ COGENTIA_MCP_VIEW: "public" });
assert.equal(publicCore.tools.some(t => ["cogentia_communication_send", "cogentia_communication_prepare"].includes(t.name)), false);
console.log(JSON.stringify({ ok: true, test: "communication_preview_and_non_emission", send_route_absent: true }));
