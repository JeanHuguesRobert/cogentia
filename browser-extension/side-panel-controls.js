/** Native close where supported; older Chromium can disable the default panel.
 * Opening the popup re-enables it before the user's explicit open gesture.
 */
export async function hidePanel(api,windowId){
  if(typeof api.close==='function'){
    try{await api.close({windowId});return 'native';}
    catch(error){if(typeof api.setOptions!=='function')throw error;}
  }
  if(typeof api.setOptions!=='function')throw Error('Fermeture du panneau non disponible.');
  await api.setOptions({enabled:false});
  return 'disabled';
}
export async function enablePanel(api){
  const options=await api.getOptions({});
  if(options.enabled===false)await api.setOptions({enabled:true});
}

// The already deployed Navigator Web address is local to its browser host.
export const NAVIGATOR_URL='http://127.0.0.1:41593/';
export function isNavigatorUrl(value){
 try{const u=new URL(value);return u.origin==='http://127.0.0.1:41593'&&u.pathname==='/'&&!u.search&&!u.username&&!u.password;}catch{return false;}
}
export function navigatorPanelSender(sender,id){
 return sender?.id===id&&sender.frameId===0&&isNavigatorUrl(sender.url)&&
  Number.isSafeInteger(sender.tab?.windowId)&&isNavigatorUrl(sender.tab?.url);
}
// Open synchronously from the runtime message that carries the click gesture.
export async function showPanel(api,windowId){
 if(typeof api?.open!=='function')throw Error('Ouverture du panneau indisponible.');
 try{await api.open({windowId});}
 catch(e){if(typeof api.getOptions!=='function'||typeof api.setOptions!=='function'||(await api.getOptions({})).enabled!==false)throw e;
  await api.setOptions({enabled:true});await api.open({windowId});}
}
// Prefer the exact existing local Navigator tab. Never interpret another
// machine's loopback as the hosted service.
export async function openExtendedNavigator(browser,{browserId,windowId,source}){
 if(!Number.isSafeInteger(windowId))throw Error('Fenêtre native indisponible.');
 const tabs=await browser.tabs.query({});
 const candidates=tabs.filter(t=>isNavigatorUrl(t.url)&&!t.pendingUrl&&t.title==='Navigator — Core');
 const local=candidates.filter(t=>t.windowId===windowId);
 const selected=local.length===1?local[0]:local.length>1?null:candidates.length===1?candidates[0]:null;
 if(!selected&&candidates.length)throw Error('Plusieurs vues étendues : sélection ambiguë.');
 if(!selected&&browserId!=='fracta2-hosted')throw Error('Vue étendue non observée dans ce navigateur ; le service hébergé ne correspond pas à son adresse locale.');
 // A pending or failed existing Navigator tab is not a reason to duplicate it.
 if(!selected&&tabs.some(t=>isNavigatorUrl(t.url)||isNavigatorUrl(t.pendingUrl)))throw Error('Vue étendue présente mais non confirmée ; vérifiez cet onglet.');
 let url=selected?.url||NAVIGATOR_URL;
 if(source&&Number.isSafeInteger(source.id)&&typeof browserId==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(browserId)&&!isNavigatorUrl(source.url)){
  const current=await browser.tabs.get(source.id);
  if(current.url===source.url&&current.windowId===source.windowId&&!current.pendingUrl){
   const u=new URL(url);u.hash=new URLSearchParams({browser:browserId,tab:String(source.id)}).toString();url=u.href;
  }
 }
 if(!selected){const tab=await browser.tabs.create({windowId,url,active:true});return {created:true,tabId:tab.id};}
 const current=await browser.tabs.get(selected.id);
 if(current.url!==selected.url||current.windowId!==selected.windowId||current.pendingUrl)throw Error('tab_changed');
 await browser.tabs.update(selected.id,{active:true,...(url!==current.url?{url}:{})});
 await browser.windows.update(selected.windowId,{focused:true});return {created:false,tabId:selected.id};
}
