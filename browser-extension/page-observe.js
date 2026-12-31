// Isolated-world observer: does not wait for a TUI context probe or debugger.
const MARK = "data-cogentia-observed";
const ARIA_ATTRIBUTES = [
  "aria-label", "aria-labelledby", "aria-describedby", "aria-description",
  "aria-controls", "aria-owns", "aria-expanded", "aria-pressed",
  "aria-selected", "aria-checked", "aria-current", "aria-disabled",
  "aria-readonly", "aria-required", "aria-multiline", "aria-haspopup",
  "aria-live", "aria-busy", "aria-modal",
];

function textByIds(value) {
  if (!value) return "";
  return value.split(/\s+/).map((id) => {
    const node = document.getElementById(id);
    return node?.innerText?.trim() || node?.textContent?.trim() || "";
  }).filter(Boolean).join(" ").slice(0, 240);
}

function elementSignature(element) {
  if (!(element instanceof Element)) return null;
  const aria = Object.fromEntries(ARIA_ATTRIBUTES.map((name) => [name, element.getAttribute(name)]).filter(([, value]) => value !== null));
  const nativeLabel = element.labels ? [...element.labels].map((label) => label.innerText?.trim() || label.textContent?.trim() || "").filter(Boolean).join(" ") : "";
  const ancestors = [];
  let parent = element.parentElement;
  while (parent && ancestors.length < 4) {
    const role = parent.getAttribute("role");
    const ariaLabel = parent.getAttribute("aria-label");
    const testid = parent.getAttribute("data-testid");
    if (role || ariaLabel || testid || /^(FORM|DIALOG|MAIN|NAV|ASIDE|HEADER|FOOTER)$/i.test(parent.tagName)) {
      ancestors.push({ tag: parent.tagName, role, ariaLabel, testid });
    }
    parent = parent.parentElement;
  }
  return {
    tag: element.tagName,
    role: element.getAttribute("role"),
    id: element.id || null,
    name: element.getAttribute("name"),
    testid: element.getAttribute("data-testid"),
    ariaLabel: element.getAttribute("aria-label"),
    aria,
    accessibleName: aria["aria-label"] || textByIds(aria["aria-labelledby"]) || nativeLabel || element.getAttribute("alt") || element.getAttribute("title") || element.getAttribute("placeholder") || "",
    placeholder: element.getAttribute("placeholder"),
    inputType: element.getAttribute("type"),
    contentEditable: Boolean(element.isContentEditable),
    ancestors,
  };
}

function isEditable(element) {
  return Boolean(element && (["INPUT", "TEXTAREA"].includes(element.tagName) || element.isContentEditable));
}

function pageContext() {
  const active = document.activeElement;
  return {
    url: location.href,
    title: document.title,
    selection: "",
    activeElement: elementSignature(active instanceof Element ? active : null),
  };
}

function emit(type, extra = {}) {
  const event = { type, context: pageContext(), ...extra };
  try {
    chrome.runtime.sendMessage({ type: "cogentia.page.event", event }).catch(() => {});
  } catch {
    /* extension context invalidated */
  }
}

function start() {
  const root = document.documentElement;
  if (!root || root.hasAttribute(MARK)) return;
  root.setAttribute(MARK, "content");

  document.addEventListener("focusin", (event) => {
    emit("focusChanged", { relatedTarget: elementSignature(event.relatedTarget), target: elementSignature(event.target) });
  }, true);

  let selectionAt = 0;
  document.addEventListener("selectionchange", () => {
    const now = Date.now();
    if (now - selectionAt < 400) return;
    selectionAt = now;
    emit("selectionChanged");
  });

  window.addEventListener("pageshow", () => emit("pageShown"));

  document.addEventListener("click", (event) => {
    if (typeof event.button === "number" && event.button !== 0) return;
    emit("click", { target: elementSignature(event.target), modified: Boolean(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) });
  }, true);

  let inputTimer = 0;
  document.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !isEditable(target)) return;
    clearTimeout(inputTimer);
    const signature = elementSignature(target);
    const inputType = typeof event.inputType === "string" ? event.inputType : "input";
    inputTimer = setTimeout(() => {
      emit("fieldInput", { inputType, editable: true, target: signature });
    }, 400);
  }, true);

  emit("observing", { via: "content-script" });
}

if (document.documentElement) start();
else document.addEventListener("DOMContentLoaded", start, { once: true });

// The Core button is enabled only by the installed extension. A page script
// cannot simulate the native click: only a trusted, top-level gesture is sent.
if(location.origin==='http://127.0.0.1:41593'&&location.pathname==='/'&&!location.search&&window===window.top){
 const button=document.getElementById('navigator-side-panel');
 if(button){
  button.hidden=false;
  button.addEventListener('click',event=>{
   if(!event.isTrusted||button.disabled)return;
   button.disabled=true;
   const status=document.getElementById('navigator-panel-status');
   chrome.runtime.sendMessage({type:'cogentia.navigator.open-panel'}).then(reply=>{
    if(!reply?.ok)throw Error(reply?.error||'Ouverture non confirmée.');
    if(status)status.textContent='Panneau latéral ouvert.';
   }).catch(e=>{if(status)status.textContent='Ouverture non confirmée : '+e.message;}).finally(()=>{button.disabled=false;});
  });
 }
}


// Observe duplicate ChatGPT conversations in this browser profile only.
// Refresh on focus and periodically while visible; no content is transmitted.
if(['chatgpt.com','chat.openai.com'].includes(location.hostname)&&location.protocol==='https:'){
  let banner=null,lastSignature='',checking=false;
  function showPeers(peers){
    const signature=JSON.stringify(peers);
    if(signature===lastSignature&&(!peers.length||banner?.isConnected))return;
    lastSignature=signature;
    banner?.remove();banner=null;
    if(!peers.length)return;
    banner=document.createElement('div');
    banner.setAttribute('data-cogentia-conversation-concurrency','');
    Object.assign(banner.style,{position:'fixed',top:'64px',right:'12px',zIndex:'2147483646',maxWidth:'min(340px,90vw)'});
    const shadow=banner.attachShadow({mode:'closed'});
    const card=document.createElement('div');
    Object.assign(card.style,{font:'13px/1.4 system-ui,sans-serif',padding:'8px 12px',borderRadius:'8px',border:'1px solid #b7791f',background:'#fffbeb',color:'#78350f',boxShadow:'0 2px 6px #0002'});
    card.setAttribute('role','status');
    const active=peers.some(p=>p.relation==='active'),different=peers.some(p=>p.relation==='different');
    const label=document.createElement('div');
    label.textContent=different?'Cogentia — Risque de fork : repères de messages différents.':active?'Cogentia — Activité observée dans un autre onglet.':'Cogentia — Cette conversation est ouverte dans plusieurs onglets.';
    card.append(label);
    peers.forEach((peer,i)=>{
      const button=document.createElement('button');
      button.type='button';button.textContent='Rejoindre '+(peers.length===1?'l’autre onglet':'l’onglet '+(i+1));
      Object.assign(button.style,{display:'inline-block',margin:'4px 4px 0 0',padding:'3px 6px',border:'1px solid #b7791f',borderRadius:'4px',background:'#fff',color:'#78350f',cursor:'pointer',font:'inherit'});
      button.addEventListener('click',async event=>{
        if(!event.isTrusted)return;
        try{const result=await chrome.runtime.sendMessage({type:'cogentia.conversation.activate-peer',targetId:peer.id});if(!result?.ok)void checkPeers();}
        catch{void checkPeers();}
      });
      card.append(button);
    });
    shadow.append(card);
    document.documentElement.append(banner);
  }
  async function checkPeers(){
    if(checking||document.visibilityState!=='visible')return;
    if(!/^\/c\/[^/]+\/?$/.test(location.pathname)){showPeers([]);return;}
    checking=true;const url=location.href;
    try{
      const result=await chrome.runtime.sendMessage({type:'cogentia.conversation.peers'});
      if(location.href===url&&result?.ok)showPeers(result.peers||[]);
      else showPeers([]);
    }catch{showPeers([]);}finally{checking=false;}
  }
  window.addEventListener('focus',checkPeers);
  window.addEventListener('pageshow',checkPeers);
  document.addEventListener('visibilitychange',checkPeers);
  setInterval(checkPeers,5000);
  void checkPeers();
}
