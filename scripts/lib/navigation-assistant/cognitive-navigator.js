/** Core-owned projection and bounded operator activation over existing bridge. */
import {tabSiteLabel} from './tab-location.js';
import {tabMemoryRef} from './tab-memory.js';
export const MODES=['windows','sites','works'];
const exactIssue=url=>/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[1-9][0-9]*$/.test(url||'');
export function projectNavigator(tabs,{mode='windows',query=''}={}){
 if(!MODES.includes(mode)||typeof query!=='string'||query.length>200)throw Error('invalid_projection');
 const q=query.trim().toLocaleLowerCase();const groups=new Map();
 for(const t of tabs){
  if(!Number.isSafeInteger(t.id)||!Number.isSafeInteger(t.windowId))continue;
  const site=tabSiteLabel(t.url,{showLocation:false});const title=String(t.title||site||'Onglet').slice(0,240);
  const work=exactIssue(t.url)?t.url:null;
  if(q&&![title,site,work].some(x=>String(x||'').toLocaleLowerCase().includes(q)))continue;
  const group=mode==='windows'?`Fenêtre ${t.windowId}`:mode==='sites'?site:work?'Références de travaux GitHub':'Autres onglets';
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push({id:t.id,title,site,windowId:t.windowId,active:!!t.active,work_ref:work});
 }
 return [...groups].map(([label,tabs])=>({label,tabs}));
}
export function createNavigator({browserId,connect,memory=null}){
 if(!/^[A-Za-z0-9._:-]{1,128}$/.test(browserId||'')||typeof connect!=='function')throw Error('explicit_browser_required');
 let snapshot=new Map(),sequence=0;
 async function session(fn){const s=await connect();try{
  const x=await s.call('browser.instances');const matches=x.browsers?.filter(b=>b.registered&&b.browser_instance_id===browserId&&!b.provider);
  if(matches?.length!==1||!matches[0].extension_version)throw Error('browser_unavailable');
  return await fn(s,matches[0]);
 }finally{s.close();}}
 async function tabs(s){const x=await s.call('tabs.list',{browser_instance_id:browserId});if(!Array.isArray(x.tabs)||x.tabs.length>500)throw Error('invalid_inventory');return x.tabs;}
 return {async observe(options={}){return session(async(s,peer)=>{
  const observed=await tabs(s);const groups=projectNavigator(observed,options);
  if(memory){const refs=new Map(observed.map(t=>[t.id,tabMemoryRef(browserId,t)]));const values=memory.readMany([...new Set([...refs.values()].filter(Boolean))]);
   for(const g of groups)for(const t of g.tabs){t.memory_ref=refs.get(t.id)||null;t.memory=t.memory_ref?values.get(t.memory_ref):null;}}
  const visible=new Set(groups.flatMap(g=>g.tabs.map(t=>t.id)));
  snapshot=new Map(observed.filter(t=>visible.has(t.id)).map(t=>[t.id,{url:t.url,windowId:t.windowId}]));const revision=++sequence;
  return {browser_id:browserId,extension_version:peer.extension_version,revision,total:observed.length,groups,as_of:new Date().toISOString()};
 });},async activate({revision,tabId}){
  if(revision!==sequence||!Number.isSafeInteger(tabId)||!snapshot.has(tabId))throw Error('stale_selection');
  const expected=snapshot.get(tabId);snapshot.delete(tabId); // single-use selection, no automatic retry
  return session(async s=>s.withTabLease(browserId,tabId,async()=>{
   const t=(await tabs(s)).find(t=>t.id===tabId);
   if(!t||t.url!==expected.url||t.windowId!==expected.windowId)throw Error('tab_changed');
   const x=await s.call('tabs.activate',{browser_instance_id:browserId,tabId});
   if(x.tab?.id!==tabId||x.tab.url!==expected.url||x.tab.windowId!==expected.windowId)throw Error('activation_unconfirmed');
   return {ok:true,tabId};
  },10000));
 }};
}
