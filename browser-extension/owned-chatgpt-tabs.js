/** Ephemeral typed ownership of a tab created by this extension on this socket.
 * Not an authorization layer. No read/navigation of another browser tab.
 */
const root='https://chatgpt.com/';
const ref=/^owned-tab:[a-f0-9-]{36}$/;
const ttl=15*60*1000;
const cap=32;
const validId=id=>Number.isSafeInteger(id)&&id>0;
const documentaryUrl=url=>{
 try{const u=new URL(url);return typeof url==='string'&&url.length<=4096&&u.protocol==='https:'&&!u.username&&!u.password?u.href:null}
 catch{return null}
};
const safeUrl=url=>typeof url==='string'&&
  /^https:\/\/chatgpt\.com\/(?:c\/[a-f0-9-]{8,100})?$/i.test(url);

export function createOwnedChatgptTabs({tabs,now=Date.now,uuid=()=>crypto.randomUUID()}={}){
 if(!tabs?.create||!tabs?.get||!tabs?.remove)throw Error('owned_tab_transport_required');
 let epoch=0, inflightCreates=0;
 const owned=new Map();
 const ensureEpoch=(expected)=>{if(expected!==epoch)throw Error('owned_tab_connection_changed');};
 const revoked=new Map(); // transient removals during asynchronous creation
 const activated=new Set(); // transient activation while an owned documentary tab is being created
 function forget(tabId){
   owned.delete(tabId);
   if(inflightCreates>0)revoked.set(tabId,epoch);
 }
 return {
  reset(){epoch++;owned.clear();revoked.clear();activated.clear();},
  relinquishDocument(tabId){
    if(owned.get(tabId)?.kind==='documentary')owned.delete(tabId);
    if(inflightCreates>0)activated.add(tabId);
  },
  forget,
  assertCurrent(tabId,ownershipRef){
    const p=owned.get(tabId);
    if(!p||p.kind!=='chatgpt'||p.closing||p.expiresAt<=now()||p.ownershipRef!==ownershipRef)
      throw Error('owned_tab_not_current');
  },
  async create(params={}){
    const kind=params.kind===undefined?'chatgpt':params.kind;
    const url=kind==='documentary'?documentaryUrl(params.url):kind==='chatgpt'&&params.url===root?root:null;
    if(Object.keys(params).some(k=>!['url','active','kind'].includes(k))||
       !url||params.active!==false)throw Error('owned_tab_creation_scope');
    for(const [id,p] of owned)if(p.expiresAt<=now())owned.delete(id);
    if(owned.size+inflightCreates>=cap)throw Error('owned_tab_capacity');
    const before=epoch;
    inflightCreates++;
    try{
      const tab=await tabs.create({url,active:false});
      ensureEpoch(before);
      const id=tab?.id;
      if(!validId(id)||tab.active!==false||owned.has(id)||revoked.get(id)===before||(kind==='documentary'&&activated.has(id)))
        throw Error('owned_tab_creation_unconfirmed');
      const ownershipRef='owned-tab:'+uuid();
      if(!ref.test(ownershipRef))throw Error('owned_tab_reference_invalid');
      owned.set(id,{kind,url,ownershipRef,expiresAt:now()+ttl});
      return {tab:{id,active:false},ownershipRef};
    }finally{
      inflightCreates--;
      if(inflightCreates===0){revoked.clear();activated.clear();}
    }
  },
  async close(params={}){
    const {tabId,ownershipRef,kind='chatgpt',expectedUrl}=params;
    const p=owned.get(tabId);
    if(!validId(tabId)||!ref.test(ownershipRef??'')||!p||p.kind!==kind||
       p.expiresAt<=now()||p.ownershipRef!==ownershipRef)throw Error('owned_tab_not_current');
    if(kind==='documentary'&&(Object.keys(params).some(k=>!['tabId','ownershipRef','kind','expectedUrl'].includes(k))||
       documentaryUrl(expectedUrl)!==p.url||expectedUrl!==p.url))throw Error('owned_tab_document_target_invalid');
    const before=epoch;
    // Keep a tombstone until get/remove completes so onRemoved/onReplaced
    // can still invalidate the operation while it waits on the browser.
    if(p.closing)throw Error('owned_tab_close_already_started');
    p.closing=true;
    try{
      const current=await tabs.get(tabId);
      ensureEpoch(before);
      if(owned.get(tabId)!==p||current?.id!==tabId||
         (kind==='documentary'?(current.url!==p.url||current.active!==false):!safeUrl(current.url))||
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
