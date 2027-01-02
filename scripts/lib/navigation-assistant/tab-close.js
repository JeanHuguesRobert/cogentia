/**
 * Close one already identified tab through a caller-admitted gateway session.
 * The lease coordinates peers; it does not grant authority or prevent page
 * navigation. Never retry a close whose outcome is unconfirmed.
 */
export function supportsExactTabClose(version) {
  const v = /^\d+\.\d+\.\d+$/.test(version || '') ? version.split('.').map(Number) : null;
  return !!v && (v[0] > 1 || v[0] === 1 && (v[1] > 0 || v[1] === 0 && v[2] >= 39));
}
export function isWebTabUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password; } catch { return false; }
}
export async function closeIdentifiedTab(session, { browserInstanceId, tabId, expectedUrl, requireInactive = false, beforeClose } = {}) {
  if (typeof session?.withTabLease !== "function" ||
      typeof browserInstanceId !== "string" || !browserInstanceId.trim() || browserInstanceId.length > 200 ||
      !Number.isSafeInteger(tabId) || tabId < 1 ||
      !isWebTabUrl(expectedUrl)) {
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
