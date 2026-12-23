/** Local, operator-authored navigation hints, never authoritative work state. */
export const KEY='cogentia.cognitive-switch.v1';
export const STATES=['unknown','waiting','ready','deferred'];
const MAX=100;
export function validLocation(value){
  if(typeof value!=='string'||value.length>4096)return false;
  try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password;}catch{return false;}
}
export function validRef(ref){
  return typeof ref==='string'&&ref.length<=500&&(/^[a-zA-Z0-9._:-]+$/.test(ref)&&ref.startsWith('pkt-')||/^packet:[^\s]+$/.test(ref)||/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[1-9][0-9]*$/.test(ref));
}
function validRecord(r){return r&&validLocation(r.url)&&validRef(r.ref)&&typeof r.label==='string'&&r.label.length>0&&r.label.length<=120&&STATES.includes(r.state)&&Number.isSafeInteger(r.order)&&r.order>=0;}
export function loadHints(storage){
  const raw=storage.getItem(KEY);if(raw===null)return [];
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>MAX||!records.every(validRecord)||new Set(records.map(r=>r.url)).size!==records.length)throw Error('invalid_local_hints');
  return records;
}
export function saveHints(storage,records){
  if(!Array.isArray(records)||records.length>MAX||!records.every(validRecord)||new Set(records.map(r=>r.url)).size!==records.length)throw Error('invalid_local_hints');
  storage.setItem(KEY,JSON.stringify(records));return records;
}
export function associate(records,{url,ref,label,state='unknown'}){
  const next={url,ref:ref.trim(),label:label.trim(),state,order:Math.max(-1,...records.map(r=>r.order))+1};
  if(!validRecord(next))throw Error('invalid_work_association');
  const old=records.find(r=>r.url===url);
  if(!old&&records.length>=MAX)throw Error('too_many_associations');
  return [...records.filter(r=>r.url!==url),{...next,order:old?.order??next.order}];
}
export function setState(records,url,state){
  if(!STATES.includes(state)||!records.some(r=>r.url===url))throw Error('invalid_hint_state');
  return records.map(r=>r.url===url?{...r,state}:r);
}
export function projectHints(records,tabs){
  return records.map(r=>{const matches=tabs.filter(t=>t.url===r.url&&!t.pendingUrl&&Number.isSafeInteger(t.id));
    return {...r,availability:matches.length===1?'available':matches.length?'ambiguous':'missing',tab:matches.length===1?matches[0]:null};
  }).sort((a,b)=>a.order-b.order);
}
export function nextReady(rows,currentTabId){
  const i=rows.findIndex(r=>r.tab?.id===currentTabId);
  const ordered=i<0?rows:[...rows.slice(i+1),...rows.slice(0,i)];
  return ordered.find(r=>r.state==='ready'&&r.availability==='available'&&r.tab.id!==currentTabId)||null;
}
/** Only invoked by a local user gesture; no page/DOM access or remote calls. */
export async function activateHint(browser,row){
  if(row.availability!=='available'||!row.tab)throw Error('tab_unavailable');
  const tab=await browser.tabs.get(row.tab.id);
  if(tab.url!==row.url||tab.pendingUrl||tab.windowId!==row.tab.windowId)throw Error('tab_changed');
  const active=await browser.tabs.update(tab.id,{active:true});
  if(active.url!==row.url||active.active!==true||active.windowId!==tab.windowId)throw Error('activation_unconfirmed');
  await browser.windows.update(tab.windowId,{focused:true});
  return active;
}
