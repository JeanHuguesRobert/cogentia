/** Ephemeral ownership of a tab created by this extension on this socket.
 * Not an authorization layer. No read/navigation of another browser tab.
 */
const root='https://chatgpt.com/';
const ref=/^owned-tab:[a-f0-9-]{36}$/;
const ttl=15*60*1000;
const cap=32;
const validId=id=>Number.isSafeInteger(id)&&id>0;
const safeUrl=url=>typeof url==='string'&&
  /^https:\/\/chatgpt\.com\/(?:c\/[a-f0-9-]{8,100})?$/i.test(url);

export function createOwnedChatgptTabs({tabs,now=Date.now,uuid=()=>crypto.randomUUID()}={}){
 if(!tabs?.create||!tabs?.get||!tabs?.remove)throw Error('owned_tab_transport_required');
 let epoch=0, inflightCreates=0;
 const owned=new Map();
 const ensureEpoch=(expected)=>{if(expected!==epoch)throw Error('owned_tab_connection_changed');};
 const revoked=new Map(); // transient removals during asynchronous creation
 function forget(tabId){
   owned.delete(tabId);
   if(inflightCreates>0)revoked.set(tabId,epoch);
 }
 return {
  reset(){epoch++;owned.clear();revoked.clear();},
  forget,
  assertCurrent(tabId,ownershipRef){
    const p=owned.get(tabId);
    if(!p||p.closing||p.expiresAt<=now()||p.ownershipRef!==ownershipRef)
      throw Error('owned_tab_not_current');
  },
  async create(params={}){
    if(Object.keys(params).some(k=>!['url','active'].includes(k))||
       params.url!==root||params.active!==false)throw Error('owned_tab_creation_scope');
    for(const [id,p] of owned)if(p.expiresAt<=now())owned.delete(id);
    if(owned.size+inflightCreates>=cap)throw Error('owned_tab_capacity');
    const before=epoch;
    inflightCreates++;
    try{
      const tab=await tabs.create({url:root,active:false});
      ensureEpoch(before);
      const id=tab?.id;
      if(!validId(id)||tab.active!==false||owned.has(id)||revoked.get(id)===before)
        throw Error('owned_tab_creation_unconfirmed');
      const ownershipRef='owned-tab:'+uuid();
      if(!ref.test(ownershipRef))throw Error('owned_tab_reference_invalid');
      owned.set(id,{ownershipRef,expiresAt:now()+ttl});
      return {tab:{id,active:false},ownershipRef};
    }finally{
      inflightCreates--;
      if(inflightCreates===0)revoked.clear();
    }
  },
  async close({tabId,ownershipRef}={}){
    const p=owned.get(tabId);
    if(!validId(tabId)||!ref.test(ownershipRef??'')||!p||
       p.expiresAt<=now()||p.ownershipRef!==ownershipRef)throw Error('owned_tab_not_current');
    const before=epoch;
    // Keep a tombstone until get/remove completes so onRemoved/onReplaced
    // can still invalidate the operation while it waits on the browser.
    if(p.closing)throw Error('owned_tab_close_already_started');
    p.closing=true;
    try{
      const current=await tabs.get(tabId);
      ensureEpoch(before);
      if(owned.get(tabId)!==p||current?.id!==tabId||!safeUrl(current.url)||
         (current.pendingUrl&&current.pendingUrl!==current.url))
        throw Error('owned_tab_changed');
      await tabs.remove(tabId);
      ensureEpoch(before);
      return {closedTabId:tabId};
    }finally{
      if(owned.get(tabId)===p)owned.delete(tabId);
    }
  },
 };
}
