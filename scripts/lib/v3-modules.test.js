import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { registerModule, invokeCapability, listModules } from "./v3-modules.js";

const privateRead = { lockers: { private: { read: true } } };

test("lazy registration is discoverable without loading; only admitted calls share initialization", async () => {
  let loads = 0, executions = 0, release;
  const ready = new Promise(resolve => { release = resolve; });
  registerModule({
    id: "fixture.lazy", provides: { capabilities: ["fixture.lazy"] },
    governance: { requires: [{ locker: "private", mode: "read" }] },
    load: async (...args) => {
      assert.equal(args.length, 0);
      loads++;
      await ready;
      return ({ value, auth }) => { executions++; return { value, auth }; };
    },
  });
  assert.ok(listModules().some(m => m.id === "fixture.lazy"));
  assert.equal(loads, 0);
  await assert.rejects(() => invokeCapability("fixture.lazy", {}), { error_class: "tier_forbidden" });
  assert.equal(loads, 0);
  const a = invokeCapability("fixture.lazy", { value: 1 }, { auth: privateRead });
  const other = { lockers: { private: { read: true } }, reason: "second caller" };
  const b = invokeCapability("fixture.lazy", { value: 2, auth: privateRead }, { auth: other });
  await Promise.resolve();
  assert.equal(loads, 1);
  assert.equal(executions, 0);
  release();
  assert.deepEqual(await Promise.all([a, b]), [{ value: 1, auth: privateRead }, { value: 2, auth: other }]);
  await assert.rejects(() => invokeCapability("fixture.lazy", {}), { error_class: "tier_forbidden" });
  assert.deepEqual(await invokeCapability("fixture.lazy", { value: 3 }, { auth: other }), { value: 3, auth: other });
  assert.equal(loads, 1);
  assert.equal(executions, 3);
});

test("failed initialization can be retried; execution failure does not invalidate loaded implementation", async () => {
  let loads = 0;
  registerModule({
    id: "fixture.retry", provides: { capabilities: ["fixture.retry"] },
    load: async () => {
      if (++loads === 1) throw Error("not ready");
      return ({ fail }) => { if (fail) throw Error("execution failed"); return "ok"; };
    },
  });
  const attempts = await Promise.allSettled([invokeCapability("fixture.retry", {}), invokeCapability("fixture.retry", {})]);
  assert.ok(attempts.every(r => r.status === "rejected" && r.reason.message === "not ready"));
  assert.equal(loads, 1);
  await assert.rejects(() => invokeCapability("fixture.retry", { fail: true }), /execution failed/);
  assert.equal(await invokeCapability("fixture.retry", {}), "ok");
  assert.equal(loads, 2);
  assert.throws(() => registerModule({ id: "fixture.invalid", provides: { capabilities: ["x"] }, run() {}, load() {} }), /single load/);
  registerModule({ id: "fixture.invalid-result", provides: { capabilities: ["fixture.invalid-result"] }, load: () => ({}) });
  await assert.rejects(() => invokeCapability("fixture.invalid-result", {}), /must return a function/);
});

test("actual MCP core discovery does not load the shared capture implementation", async () => {
  let loads = 0;
  const hook = registerHooks({ load(url, context, next) {
    if (url.endsWith("/agent-acquired-context-ingest.js")) loads++;
    return next(url, context);
  } });
  try {
    const { createMcpCore } = await import("./cogentia-mcp-core.js");
    const { captureMemoryForSurface } = await import("./memory-capture-surface.js");
    const core = createMcpCore({ COGENTIA_MCP_VIEW: "public" });
    await core.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    assert.ok(listModules().some(m => m.id === "memory.capture.kys-ami"));
    assert.equal(loads, 0);
    await assert.rejects(() => core.callTool("cogentia_memory_capture", { text: "synthetic" }), { error_class: "tier_forbidden" });
    assert.equal(loads, 0);
    const result = await captureMemoryForSurface({ text: "synthetic unstructured text" }, privateRead);
    assert.equal(result.raw.text, "synthetic unstructured text");
    assert.equal(loads, 1);
    await captureMemoryForSurface({ text: "another synthetic input" }, privateRead);
    assert.equal(loads, 1);
  } finally { hook.deregister(); }
});
