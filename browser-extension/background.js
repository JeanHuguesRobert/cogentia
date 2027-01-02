import {projectDocumentTitlePrefix} from './title-projection.js';
import {navigatorPanelSender,showPanel} from './side-panel-controls.js';
import {activateHint} from './cognitive-switch.js';
import { createOwnedChatgptTabs } from "./owned-chatgpt-tabs.js";
import {safeFormFocusCode,safeFormFocusUidCode,validFormText} from "./form-field-focus.js";
import { selectTargetTab, ensureExpectedUrl } from "./tab-target.js";
import { reconnectDelayMs, nextFailureCount, OPEN_TIMEOUT_MS } from "./reconnect-policy.js";
// Minimal bridge: the extension initiates the WebSocket (it cannot listen).
const DEFAULT_ENDPOINT = "ws://127.0.0.1:8765/ws";
let ENDPOINT = DEFAULT_ENDPOINT;
let BROWSER_INSTANCE_ID = null;
let socket = null;
let retry = 0;
let retryTimer = null;
let heartbeatTimer = null;
let connectTimeout = null;
let openedAt = 0;
let registrationTimer = null;
const REGISTRATION_ID = "browser-registration";
let currentAttachedTabId = null;
let desiredTabId = null;
const ownedChatgptTabs = createOwnedChatgptTabs({tabs:chrome.tabs});

async function ensureAttached(tabId) {
  desiredTabId = tabId;
  if (currentAttachedTabId === tabId) return;
  if (currentAttachedTabId !== null) await chrome.debugger.detach({ tabId: currentAttachedTabId }).catch(() => {});
  try {
    await chrome.debugger.attach({ tabId }, "1.3");
  } catch (error) {
    // A service-worker restart can lose currentAttachedTabId while Chromium
    // keeps this extension's prior attachment. Detach only our own stale
    // session, then retry once; if detaching fails, preserve any other
    // debugger's attachment rather than taking it over.
    if (!/Another debugger is already attached/i.test(error.message || "")) throw error;
    try {
      await chrome.debugger.detach({ tabId });
      currentAttachedTabId = null;
      trace("info", "stale-debugger-detached", { tabId });
    } catch {
      throw error;
    }
    await chrome.debugger.attach({ tabId }, "1.3");
    trace("info", "debugger-reattached", { tabId });
  }
  await chrome.debugger.sendCommand({ tabId }, "Runtime.enable");
  await chrome.debugger.sendCommand({ tabId }, "Runtime.addBinding", { name: "CogentiaBridgeEvent" });
  currentAttachedTabId = tabId;
}

async function ensureSameDocumentTarget(tab, params = {}) {
  const current = await chrome.tabs.get(tab.id);
  if(params.ownershipRef!==undefined)ownedChatgptTabs.assertCurrent(tab.id,params.ownershipRef);
  ensureExpectedUrl(current, { expectedUrl: params.expectedUrl ?? tab.url });
  return current;
}

async function announceActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return;
  desiredTabId = tab.id;
  emit({ jsonrpc: "2.0", method: "page.activeChanged", params: {
    tab: { id: tab.id, title: tab.title || "", url: tab.url || "", windowId: tab.windowId, status: tab.status || "" },
    attached: currentAttachedTabId === tab.id,
    currentAttachedTabId,
    desiredTabId,
  } });
}

function notify(method, params) { emit({ jsonrpc: "2.0", method, params }); }

function emit(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ channel: "control", ...message }));
}

function trace(level, event, details = {}) {
  emit({ jsonrpc: "2.0", method: "bridge.trace", params: { level, event, ...details } });
}

function scheduleReconnect() {
  retryTimer = setTimeout(() => { retryTimer = null; connect(); }, reconnectDelayMs(retry));
}

function connect() {
  if (socket || retryTimer) return;
  // WebSocket cannot listen inside an extension: the extension is always the client.
  let ws;
  try { ws = new WebSocket(ENDPOINT); }
  catch { retry = nextFailureCount(retry, 0); scheduleReconnect(); return; }
  ownedChatgptTabs.reset();
  socket = ws;
  openedAt = 0;
  connectTimeout = setTimeout(() => {
    if (socket === ws && ws.readyState === WebSocket.CONNECTING) {
      // WebSocket.close() may reject while CONNECTING; bound the attempt and retry.
      try { ws.close(); } catch { /* failure is accounted for below */ }
      if (socket === ws) {
        socket = null;
        retry = nextFailureCount(retry, 0);
        scheduleReconnect();
      }
    }
  }, OPEN_TIMEOUT_MS);
  let registered = false;
  const managed = new URL(ENDPOINT).pathname === '/extension';
  function ready() {
    registered = true;
    openedAt = Date.now();
    emit({ type: "bridge.hello", extensionVersion: chrome.runtime.getManifest().version, protocolVersion: 2, reloadSupported: true });
    trace("info", "socket-open", { endpoint: ENDPOINT });
    announceActiveTab().catch((error) => trace("error", "active-tab-read-failed", { error: error.message }));
    clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => emit({ jsonrpc: "2.0", method: "bridge.ping", params: {} }), 20000);
  }
  ws.onopen = () => {
    if (socket !== ws) { ws.close(); return; }
    clearTimeout(connectTimeout);
    connectTimeout = null;
    if (!managed) {
      if (BROWSER_INSTANCE_ID) emit({jsonrpc:'2.0',method:'browser.register',params:{browser_instance_id:BROWSER_INSTANCE_ID}});
      ready(); return;
    }
    if (!BROWSER_INSTANCE_ID) { ws.close(); return; }
    registrationTimer = setTimeout(() => { if (socket === ws && !registered) ws.close(); }, OPEN_TIMEOUT_MS);
    emit({jsonrpc:'2.0',id:REGISTRATION_ID,method:'browser.register',params:{browser_instance_id:BROWSER_INSTANCE_ID}});
  };
  ws.onmessage = async (event) => {
    if (socket !== ws) return;
    try {
      const message = JSON.parse(event.data);
      if (!registered) {
        if (message.id !== REGISTRATION_ID) return;
        clearTimeout(registrationTimer); registrationTimer = null;
        if (message.result?.registered !== true || message.result.browser_instance_id !== BROWSER_INSTANCE_ID) { ws.close(); return; }
        ready(); return;
      }
      await handleCommand(message);
    }
    catch (error) { emit({ type: "bridge.error", message: error.message }); }
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    ownedChatgptTabs.reset();
    clearTimeout(connectTimeout);
    connectTimeout = null;
    clearTimeout(registrationTimer);
    registrationTimer = null;
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    socket = null;
    retry = nextFailureCount(retry, openedAt ? Date.now() - openedAt : 0);
    openedAt = 0;
    scheduleReconnect();
  };
  ws.onerror = () => ws.close();
}

async function handleCommand(message) {
  if (message.jsonrpc === "2.0" && message.method === "extension.reload" && message.id !== undefined) {
    const expected = message.params?.expected_version;
    try {
      if (typeof expected !== "string" || !/^[0-9]{1,5}(?:\.[0-9]{1,5}){0,3}$/.test(expected))
        throw Error("invalid_expected_version");
      // Only local unpacked extension files, never a remote URL or code.
      const response = await fetch(chrome.runtime.getURL("manifest.json"), {cache:"no-store"});
      if (!response.ok || (await response.json()).version !== expected)
        throw Error("installed_extension_version_unconfirmed");
      if (expected === chrome.runtime.getManifest().version)
        throw Error("extension_already_current");
    } catch (error) {
      emit({jsonrpc:"2.0",id:message.id,error:{code:-32028,message:error.message}});
      return;
    }
    emit({jsonrpc:"2.0",id:message.id,result:{status:"reload_requested",expected_version:expected}});
    chrome.runtime.reload();
    return;
  }

  if (message.jsonrpc === "2.0" && message.method === "tabs.discard" && message.id !== undefined) {
    try {
      const {tabId,expectedUrl}=message.params||{};
      if(!Number.isSafeInteger(tabId)||typeof expectedUrl!=="string")throw Error("explicit_tab_required");
      let tab=ensureExpectedUrl(await chrome.tabs.get(tabId),{expectedUrl});
      if(tab.active||tab.audible||tab.pendingUrl)throw Error("tab_not_inactive");
      if(!tab.discarded){
        if(currentAttachedTabId===tabId){await chrome.debugger.detach({tabId});currentAttachedTabId=null;}
        tab=ensureExpectedUrl(await chrome.tabs.get(tabId),{expectedUrl});
        if(tab.active||tab.audible||tab.pendingUrl)throw Error("tab_not_inactive");
        tab=await chrome.tabs.discard(tabId);
      }
      tab=ensureExpectedUrl(await chrome.tabs.get(tab.id),{expectedUrl});
      if(tab.discarded!==true)throw Error("discard_unconfirmed");
      emit({jsonrpc:"2.0",id:message.id,result:{previousTabId:tabId,tab:{id:tab.id,url:tab.url,discarded:true}}});
    }catch(error){emit({jsonrpc:"2.0",id:message.id,error:{code:-32010,message:error.message}});}
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "tabs.list" && message.id !== undefined) {
    try {
      const tabs=await chrome.tabs.query({});
      emit({jsonrpc:"2.0",id:message.id,result:{tabs:tabs.map(tab=>({id:tab.id,title:tab.title||"",url:tab.url||"",windowId:tab.windowId,active:Boolean(tab.active),discarded:tab.discarded,frozen:tab.frozen,pinned:tab.pinned,audible:tab.audible,lastAccessed:tab.lastAccessed}))}});
    }catch(error){emit({jsonrpc:"2.0",id:message.id,error:{code:-32010,message:error.message}});}
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "tabs.activate" && message.id !== undefined) {
    const tabId = Number(message.params?.tabId);
    if (!Number.isInteger(tabId)) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "tabs.activate requires an integer tabId" } });
      return;
    }
    try {
      const tab = await chrome.tabs.get(tabId);
      if(message.params?.expectedUrl!==undefined)ensureExpectedUrl(tab,message.params);
      if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
      if(message.params?.expectedUrl!==undefined)await ensureSameDocumentTarget(tab,message.params);
      const active = await chrome.tabs.update(tabId, { active: true });
      await announceActiveTab();
      trace("info", "tab-activated", { tab: { id: active.id, title: active.title || "", url: active.url || "" } });
      emit({ jsonrpc: "2.0", id: message.id, result: { tab: { id: active.id, title: active.title || "", url: active.url || "", windowId: active.windowId } } });
    } catch (error) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32010, message: error.message } });
    }
    return;
  }
  if (message.jsonrpc === "2.0" && message.id !== undefined &&
      ["tabs.createOwned", "tabs.closeOwned"].includes(message.method)) {
    const currentSocket = socket;
    try {
      const result = await (message.method === "tabs.createOwned"
        ? ownedChatgptTabs.create(message.params)
        : ownedChatgptTabs.close(message.params));
      if (currentSocket === socket) emit({jsonrpc:"2.0",id:message.id,result});
    } catch (error) {
      if (currentSocket === socket) emit({jsonrpc:"2.0",id:message.id,
        error:{code:-32028,message:error.message}});
    }
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "tabs.create" && message.id !== undefined) {
    const url = String(message.params?.url || "");
    if (!/^https?:\/\//i.test(url)) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "tabs.create requires an http(s) URL" } });
      return;
    }
    try {
      const tab = await chrome.tabs.create({ url, active: message.params?.active !== false });
      if (tab.active) await announceActiveTab();
      trace("info", "tab-created", { tab: { id: tab.id, title: tab.title || "", url: tab.url || "" }, active: Boolean(tab.active) });
      emit({ jsonrpc: "2.0", id: message.id, result: { tab: { id: tab.id, title: tab.title || "", url: tab.url || "", windowId: tab.windowId, active: Boolean(tab.active) } } });
    } catch (error) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32011, message: error.message } });
    }
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "tabs.close" && message.id !== undefined) {
    const tabId = Number(message.params?.tabId);
    if (!Number.isInteger(tabId)) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "tabs.close requires an integer tabId" } });
      return;
    }
    try {
      if(message.params?.expectedUrl!==undefined){
        const tab=ensureExpectedUrl(await chrome.tabs.get(tabId),message.params);
        if(tab.pendingUrl)throw Error("Target tab navigation pending");
      }
      await chrome.tabs.remove(tabId);
      trace("info", "tab-closed", { tabId });
      emit({ jsonrpc: "2.0", id: message.id, result: { closedTabId: tabId } });
    } catch (error) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32012, message: error.message } });
    }
    return;
  }
  // A small declarative native execution mode for a document title. No
  // provider/work semantics, arbitrary source, debugger attachment or wake.
  // Keep the existing page.evaluate RPC so the gateway's lease guard applies.
  if(message.jsonrpc==="2.0"&&message.method==="page.evaluate"&&message.id!==undefined&&message.params?.nativeTitlePrefix!==undefined){
    const socketAtStart=socket;
    try{
      const {tabId,expectedUrl,nativeTitlePrefix:v,code}=message.params;
      if(code!==undefined||!Number.isSafeInteger(tabId)||typeof expectedUrl!=="string"||!v||
         typeof v.prefix!=="string"||v.prefix.length<1||v.prefix.length>32||
         typeof v.enabled!=="boolean"||typeof v.protectedPrefix!=="string"||v.protectedPrefix.length>120)
        throw Error("invalid_native_title_projection");
      const tab=ensureExpectedUrl(await chrome.tabs.get(tabId),{expectedUrl});
      if(!/^https?:\/\//i.test(tab.url)||tab.discarded!==false||tab.frozen===true||tab.pendingUrl)throw Error("document_not_resident");
      const result=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},world:"MAIN",func:projectDocumentTitlePrefix,args:[expectedUrl,v.prefix,v.enabled,v.protectedPrefix]});
      const current=await ensureSameDocumentTarget(tab,message.params);
      if(socket===socketAtStart)emit({jsonrpc:"2.0",id:message.id,result:{value:result?.[0]?.result??null,tab:{id:current.id,url:current.url,title:current.title}}});
    }catch(error){if(socket===socketAtStart)emit({jsonrpc:"2.0",id:message.id,error:{code:-32003,message:error.message}});}
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "page.evaluate" && message.id !== undefined && typeof message.params?.code === "string") {
    const tabs = await chrome.tabs.query({});
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const available = tabs.map((candidate) => ({ ...candidate, lastFocusedWindow: candidate.id === activeTab?.id }));
    let tab;
    try { tab = ensureExpectedUrl(selectTargetTab(available, message.params), message.params); }
    catch (error) { emit({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: error.message } }); return; }
    if (!tab?.id || !tab.url || /^(chrome|brave|edge|about):\/\//i.test(tab.url)) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32001, message: "No executable active web tab" } });
      return;
    }
    try {
      trace("info", "evaluate-start", { id: message.id, tab: { id: tab.id, title: tab.title || "", url: tab.url || "" }, codeLength: message.params.code.length });
      if(message.params.ownershipRef!==undefined)
        ownedChatgptTabs.assertCurrent(tab.id,message.params.ownershipRef);
      await ensureAttached(tab.id);
      await ensureSameDocumentTarget(tab, message.params);
      const result = await chrome.debugger.sendCommand({ tabId: tab.id }, "Runtime.evaluate", { expression: message.params.code, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) {
        const exception = result.exceptionDetails;
        const details = { text: exception.text, description: exception.exception?.description, lineNumber: exception.lineNumber, columnNumber: exception.columnNumber, url: exception.url };
        trace("error", "evaluate-exception", { id: message.id, tabId: tab.id, exception: details });
        emit({ jsonrpc: "2.0", id: message.id, error: { code: -32002, message: exception.exception?.description || exception.text || "Page evaluation failed", data: details } });
      } else {
        trace("info", "evaluate-complete", { id: message.id, tabId: tab.id });
        emit({ jsonrpc: "2.0", id: message.id, result: { value: result.result?.value ?? null, tab: { id: tab.id, title: tab.title, url: tab.url } } });
      }
    } catch (error) {
      trace("error", "evaluate-failed", { id: message.id, tabId: tab.id, error: error.message });
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32003, message: error.message } });
    } finally { /* Keep the desired active tab attached for the next request. */ }
    return;
  }
  // Generic, non-secret form assistance: one extension operation, not two
  // independently routable focus/insert RPCs. Never echoes input text.
  if (message.jsonrpc === "2.0" && message.method === "page.form.fill" && message.id !== undefined) {
    const index = message.params?.fieldIndex;
    const target = message.params?.elementTarget;
    const value = message.params?.text;
    const targetMode = target !== undefined;
    if ((targetMode ? (!target || target.frame_id !== "top" || typeof target.document_epoch !== "string" || typeof target.uid !== "string") : (!Number.isInteger(index) || index < 0 || index > 79)) ||
        !validFormText(value) ||
        typeof message.params?.expectedUrl !== "string" ||
        !message.params.expectedUrl.startsWith("https://") ||
        !Number.isInteger(message.params?.tabId)) {
      emit({jsonrpc:"2.0",id:message.id,error:{code:-32602,message:"Invalid bounded form fill"}});
      return;
    }
    let tab;
    try {
      const tabs=await chrome.tabs.query({});
      tab=ensureExpectedUrl(selectTargetTab(tabs,message.params),message.params);
      await ensureAttached(tab.id);
      await ensureSameDocumentTarget(tab,message.params);
      const focused=await chrome.debugger.sendCommand({tabId:tab.id},"Runtime.evaluate",
        {expression:targetMode?safeFormFocusUidCode(target):safeFormFocusCode(index),returnByValue:true,awaitPromise:false});
      if(focused.exceptionDetails||focused.result?.value?.ok!==true)
        throw new Error("Target field not focusable");
      // Revalidate document identity before inserting; never submit/click.
      await ensureSameDocumentTarget(tab,message.params);
      await chrome.debugger.sendCommand({tabId:tab.id},"Input.insertText",{text:value});
      trace("info","form-fill-complete",{tabId:tab.id,fieldIndex:index,targetMode,insertedLength:value.length});
      emit({jsonrpc:"2.0",id:message.id,result:{ok:true,insertedLength:value.length,tabId:tab.id,fieldIndex:index,elementTarget:targetMode?target:undefined,submitted:false}});
    } catch(error) {
      trace("error","form-fill-failed",{tabId:tab?.id||null});
      emit({jsonrpc:"2.0",id:message.id,error:{code:-32028,message:"Bounded form fill failed"}});
    }
    return;
  }
  if (message.jsonrpc === "2.0" && message.method === "page.insertText" && message.id !== undefined && typeof message.params?.text === "string") {
    const tabs = await chrome.tabs.query({});
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const available = tabs.map((candidate) => ({ ...candidate, lastFocusedWindow: candidate.id === activeTab?.id }));
    let tab;
    try { tab = ensureExpectedUrl(selectTargetTab(available, message.params), message.params); }
    catch (error) { emit({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: error.message } }); return; }
    if (!tab?.id || !tab.url || /^(chrome|brave|edge|about):\/\//i.test(tab.url)) {
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32001, message: "No executable active web tab" } });
      return;
    }
    try {
      if(message.params.ownershipRef!==undefined)
        ownedChatgptTabs.assertCurrent(tab.id,message.params.ownershipRef);
      await ensureAttached(tab.id);
      await ensureSameDocumentTarget(tab, message.params);
      await chrome.debugger.sendCommand({ tabId: tab.id }, "Input.insertText", { text: message.params.text });
      trace("info", "native-text-inserted", { id: message.id, tabId: tab.id, textLength: message.params.text.length });
      emit({ jsonrpc: "2.0", id: message.id, result: { insertedLength: message.params.text.length, tab: { id: tab.id, title: tab.title, url: tab.url } } });
    } catch (error) {
      trace("error", "native-text-insert-failed", { id: message.id, tabId: tab.id, error: error.message });
      emit({ jsonrpc: "2.0", id: message.id, error: { code: -32004, message: error.message } });
    }
    return;
  }
  if (message.channel !== "control" || message.type !== "execute" || !message.requestId || typeof message.code !== "string") return;
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs[0];
  if (!tab?.id || !tab.url || /^(chrome|brave|edge|about):\/\//i.test(tab.url)) {
    emit({ type: "execute.result", requestId: message.requestId, ok: false, error: "No executable active web tab." });
    return;
  }
  try {
    await ensureAttached(tab.id);
    const result = await chrome.debugger.sendCommand({ tabId: tab.id }, "Runtime.evaluate", { expression: message.code, returnByValue: true, awaitPromise: true });
    emit({ type: "execute.result", requestId: message.requestId, ok: !result.exceptionDetails, value: result.result?.value ?? null, error: result.exceptionDetails?.text || null });
  } catch (error) {
    emit({ type: "execute.result", requestId: message.requestId, ok: false, error: error.message });
  } finally { /* Keep the desired active tab attached for the next request. */ }
}

async function loadEndpoint() {
  try {
    const data = await fetch(chrome.runtime.getURL("endpoint.json")).then((r) => r.json());
    if (typeof data.endpoint === "string" && /^wss?:\/\//i.test(data.endpoint)) return data;
  } catch { /* packed default */ }
  return { endpoint: DEFAULT_ENDPOINT };
}

// All wake paths share the same initialization. In particular a startup
// or alarm must not connect to the default endpoint before endpoint.json
// has been read in a newly awakened MV3 worker.
const endpointReady = loadEndpoint().then((config) => {
  ENDPOINT = config.endpoint;
  BROWSER_INSTANCE_ID = typeof config.browser_instance_id === "string" ? config.browser_instance_id : null;
});
function wakeConnection() {
  void endpointReady.then(connect);
}
async function restorePageObserver(tabId){
  try{
    const tab=await chrome.tabs.get(tabId);
    if(!/^https?:\/\//i.test(tab.url||'')||tab.pendingUrl||tab.discarded||tab.frozen)return;
    await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['page-observe.js']});
  }catch{/* internal, unavailable or navigating document */}
}
async function restoreActiveObservers(){
  const tabs=await chrome.tabs.query({active:true});
  await Promise.all(tabs.map(t=>restorePageObserver(t.id)));
}
chrome.runtime.onStartup.addListener(()=>void restoreActiveObservers());
chrome.runtime.onInstalled.addListener(()=>void restoreActiveObservers());
void restoreActiveObservers().catch(()=>{});
chrome.runtime.onStartup.addListener(wakeConnection);
chrome.runtime.onInstalled.addListener(wakeConnection);
wakeConnection();
chrome.tabs.onActivated.addListener(({tabId}) => { void restorePageObserver(tabId); ownedChatgptTabs.relinquishDocument(tabId); announceActiveTab().catch((error) => emit({ type: "bridge.error", message: error.message })); });
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.discarded!==undefined) notify("page.discardChanged",{tab:{id:tabId,title:tab.title||"",url:tab.url||"",discarded:changeInfo.discarded}});
  if (changeInfo.status) notify(`page.navigation${changeInfo.status === "loading" ? "Started" : "Completed"}`, { tab: { id: tabId, title: tab.title || "", url: tab.url || "" } });
});
chrome.tabs.onReplaced.addListener((_newTab,oldTab)=>ownedChatgptTabs.forget(oldTab));
chrome.tabs.onRemoved.addListener((tabId) => {
  ownedChatgptTabs.forget(tabId);
  if (tabId === currentAttachedTabId) currentAttachedTabId = null;
  if (tabId === desiredTabId) desiredTabId = null;
  notify("page.tabRemoved", { tabId, currentAttachedTabId, desiredTabId });
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  notify("page.windowFocusChanged", { windowId });
  if (windowId !== chrome.windows.WINDOW_ID_NONE) announceActiveTab().catch((error) => trace("error", "active-tab-read-failed", { error: error.message }));
});
chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId === currentAttachedTabId) currentAttachedTabId = null;
  notify("page.debuggerDetached", { tabId: source.tabId, reason });
});
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (method !== "Runtime.bindingCalled" || params.name !== "CogentiaBridgeEvent") return;
  try { notify("page.event", { tabId: source.tabId, event: JSON.parse(params.payload), via: "debugger" }); }
  catch { notify("page.event", { tabId: source.tabId, event: { type: "invalid", payload: params.payload }, via: "debugger" }); }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "cogentia.page.event" || !message.event) return;
  const tabId = sender.tab?.id;
  if (!tabId) return;
  notify("page.event", { tabId, event: message.event, via: "content-script" });
});

// MV3 may terminate an idle service worker during prolonged disconnects.
// Alarms wake it again; the active WebSocket itself is kept alive by 20s pings.
const RECONNECT_ALARM = "cogentia-navigation-reconnect";
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RECONNECT_ALARM && !socket && !retryTimer) wakeConnection();
});
chrome.alarms.create(RECONNECT_ALARM, { periodInMinutes: 0.5 });

// Popup-local gesture only. No WebSocket command or content-script entrypoint.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=='cognitive-switch.activate')return false;
  if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('cognitive-switch.html')||sender.tab){reply({ok:false,error:'popup_required'});return false;}
  const {url,tabId,windowId}=message;
  if(typeof url!=='string'||!Number.isSafeInteger(tabId)||!Number.isSafeInteger(windowId)){reply({ok:false,error:'invalid_target'});return false;}
  activateHint(chrome,{url,availability:'available',tab:{id:tabId,windowId}}).then(()=>reply({ok:true}),e=>reply({ok:false,error:String(e.message)}));
  return true;
});

// Local Navigator Web gesture only; no new WebSocket or external-message method.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message?.type!=='cogentia.navigator.open-panel')return false;
 if(!navigatorPanelSender(sender,chrome.runtime.id)){reply({ok:false,error:'navigator_sender_required'});return false;}
 showPanel(chrome.sidePanel,sender.tab.windowId).then(()=>reply({ok:true}),e=>reply({ok:false,error:String(e.message)}));
 return true;
});
