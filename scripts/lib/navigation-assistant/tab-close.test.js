import test from "node:test";
import assert from "node:assert/strict";
import { closeIdentifiedTab } from "./tab-close.js";

const target = { browserInstanceId: "fracta2-hosted", tabId: 17, expectedUrl: "https://example.org/pilot" };
const fixture = ({ tabs = [{ id: 17, url: target.expectedUrl, active: false }], receipt = { closedTabId: 17 }, error } = {}) => {
  const calls = [];
  const session = {
    async withTabLease(browserId, tabId, act) {
      calls.push(["lease", browserId, tabId]);
      try {
        return await act({ async call(method, params) {
          calls.push([method, params]);
          if (method === "tabs.list") return { tabs };
          if (error) throw error;
          return receipt;
        } });
      } finally { calls.push(["release", browserId, tabId]); }
    },
  };
  return { calls, session };
};

test("closes only the pinned tab, even inactive, without changing focus", async () => {
  const { calls, session } = fixture({ tabs: [
    { id: 16, url: target.expectedUrl, active: true },
    { id: 17, url: target.expectedUrl, active: false },
  ] });
  assert.deepEqual(await closeIdentifiedTab(session, target), { closedTabId: 17 });
  assert.deepEqual(calls, [
    ["lease", "fracta2-hosted", 17],
    ["tabs.list", { browser_instance_id: "fracta2-hosted" }],
    ["tabs.close", { browser_instance_id: "fracta2-hosted", tabId: 17, expectedUrl: target.expectedUrl }],
    ["release", "fracta2-hosted", 17],
  ]);
});

test("halts when the tab moved, vanished, or appears more than once", async () => {
  for (const tabs of [[], [{ id: 17, url: "https://example.org/other" }],
    [{ id: 17, url: target.expectedUrl }, { id: 17, url: target.expectedUrl }]]) {
    const { calls, session } = fixture({ tabs });
    await assert.rejects(closeIdentifiedTab(session, target), /tab_close_target_changed/);
    assert.deepEqual(calls.map(([m]) => m), ["lease", "tabs.list", "release"]);
  }
});

test("rejects unsafe or incomplete targets before using the gateway", async () => {
  for (const change of [{ tabId: 0 }, { browserInstanceId: "" },
    { expectedUrl: "chrome://settings" }, { expectedUrl: "https://user@example.org/" }]) {
    const { calls, session } = fixture();
    await assert.rejects(closeIdentifiedTab(session, { ...target, ...change }), /tab_close_target_invalid/);
    assert.equal(calls.length, 0);
  }
});

test("does not claim success or retry on a mismatched receipt or timeout", async () => {
  for (const settings of [{ receipt: { closedTabId: 16 } }, { error: Error("gateway_timeout") }]) {
    const { calls, session } = fixture(settings);
    await assert.rejects(closeIdentifiedTab(session, target), /tab_close_unconfirmed|gateway_timeout/);
    assert.equal(calls.filter(([m]) => m === "tabs.close").length, 1);
    assert.equal(calls.at(-1)[0], "release");
  }
});
