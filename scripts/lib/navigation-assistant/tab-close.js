/**
 * Close one already identified tab through a caller-admitted gateway session.
 * The lease coordinates peers; it does not grant authority or prevent page
 * navigation. Never retry a close whose outcome is unconfirmed.
 */
export async function closeIdentifiedTab(session, { browserInstanceId, tabId, expectedUrl, requireInactive = false, beforeClose } = {}) {
  let parsed;
  try { parsed = new URL(expectedUrl); } catch { /* use the common fail-closed path */ }
  if (typeof session?.withTabLease !== "function" ||
      typeof browserInstanceId !== "string" || !browserInstanceId.trim() || browserInstanceId.length > 200 ||
      !Number.isSafeInteger(tabId) || tabId < 1 ||
      typeof expectedUrl !== "string" || expectedUrl.length > 4096 ||
      !["http:", "https:"].includes(parsed?.protocol) || parsed.username || parsed.password) {
    throw Error("tab_close_target_invalid");
  }
  return session.withTabLease(browserInstanceId, tabId, async (peer) => {
    const params = { browser_instance_id: browserInstanceId, tabId, expectedUrl };
    const inventory = await peer.call("tabs.list", { browser_instance_id: browserInstanceId });
    const tabs = Array.isArray(inventory) ? inventory : inventory?.tabs;
    const matches = Array.isArray(tabs) ? tabs.filter((tab) => tab?.id === tabId) : [];
    if (matches.length !== 1 || matches[0].url !== expectedUrl) {
      throw Error("tab_close_target_changed");
    }
    if (requireInactive && matches[0].active !== false) throw Error("tab_close_active");
    if (beforeClose) await beforeClose(matches[0], peer);
    const receipt = await peer.call("tabs.close", params);
    if (receipt?.closedTabId !== tabId) throw Error("tab_close_unconfirmed");
    return { closedTabId: tabId };
  });
}
