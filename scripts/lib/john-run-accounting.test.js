import test from "node:test";
import assert from "node:assert/strict";
import { createCapabilityRegistry, createGovernedHarness } from "./agent-jhn-whatsapp/governed-harness.js";
import { runJohnRequest } from "./john-run.js";

test("governed harness enforces the configured internal effect count", async () => {
  let executions = 0;
  let next = 0;
  const harness = createGovernedHarness({
    registry: createCapabilityRegistry([{
      name: "workspace.write",
      risk: "internal_recoverable",
      execute: async () => { executions += 1; return { ok: true }; },
    }]),
    reasoner: {
      nextStep: async () => {
        next += 1;
        return { kind: "capability_call", capability: "workspace.write", input: { path: "notes.txt" } };
      },
    },
  });
  const result = await harness.run({}, { allowedCapabilities: ["workspace.write"] }, {
    maxSteps: 4,
    maxCapabilityCalls: 3,
    maxInternalEffects: 1,
  });
  assert.equal(result.stopReason, "internal_effect_budget");
  assert.equal(result.internalEffects, 1);
  assert.equal(executions, 1);
});

test("John records a redacted write request and links its COP receipt", async () => {
  const request = {
    version: "john.request.v1",
    request_id: "jhn-write-accounting-test",
    principal: { id: "principal:jhn" },
    mandate: { id: "mandate:test", version: "1" },
    budget: { id: "budget:test" },
    execution_budget: {
      max_steps: 3, max_tool_calls: 2, max_subagents: 0,
      max_elapsed_ms: 5000, max_external_effects: 0, max_internal_effects: 1,
    },
    exposure: "bounded",
    capability: "john.converse",
    input: { prompt: "edit the file" },
    handler: { id: "test.reasoner", kind: "governed_reasoner", allowed_capabilities: ["workspace.write"] },
  };
  let step = 0;
  const events = await runJohnRequest(request, {
    allowedCapabilities: ["workspace.write"],
    maxInternalEffects: 1,
    capabilities: [{
      name: "workspace.write", risk: "internal_recoverable",
      execute: async () => ({
        ok: true, accounting_complete: true, authorization_id: "sea_test",
        effect_receipt: { ok: true, status: "success", operation: "workspace.write", sha: "sha256:next", id: "notes.txt" },
        cop_spend: { ok: true, durable: true, packet_id: "urn:cop:packet:effect:test", spend_id: "effect:sea_test" },
      }),
    }],
    reasoner: { nextStep: async () => {
      step += 1;
      return step === 1
        ? { kind: "capability_call", capability: "workspace.write", input: { path: "notes.txt", expected_sha256: "sha256:old", content: "private file content" } }
        : { kind: "answer", answer: "Updated notes.txt." };
    } },
  });
  const requested = events.find((event) => event.type === "john.tool.requested");
  const receipt = events.find((event) => event.type === "john.tool.receipt");
  const settled = events.find((event) => event.type === "john.accounting.settled");
  assert.equal(requested.data.input.content, undefined);
  assert.equal(requested.data.input.content_bytes, Buffer.byteLength("private file content"));
  assert.equal(receipt.data.authorization_id, "sea_test");
  assert.equal(receipt.data.cop_spend.packet_id, "urn:cop:packet:effect:test");
  assert.equal(settled.data.internal_effects, 1);
});
