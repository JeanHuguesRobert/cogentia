/** Native tab inventory projection; no page content, no remote calls. */
const order=['ready','waiting','deferred','unknown','other'];
const alphabetical=new Intl.Collator('fr',{sensitivity:'base',numeric:true});
export function projectTabs(tabs,hints,{mode='native',search=''}={}){
 const query=search.trim().toLocaleLowerCase();
 const counts=new Map();for(const t of tabs)counts.set(t.url,(counts.get(t.url)||0)+1);
 const rows=tabs.filter(t=>Number.isSafeInteger(t.id)).map(tab=>{
  const hint=counts.get(tab.url)===1&&!tab.pendingUrl?hints.find(h=>h.url===tab.url):null;
  return {tab,label:hint?.label||tab.title||'Nouvel onglet',state:hint?.state||'other',ref:hint?.ref||null};
 }).filter(r=>!query||[r.label,r.tab.title,r.ref].some(x=>String(x||'').toLocaleLowerCase().includes(query)));
 rows.sort((a,b)=>(mode==='alphabetical'?alphabetical.compare(a.label,b.label):mode==='cognitive'?order.indexOf(a.state)-order.indexOf(b.state):0)||a.tab.windowId-b.tab.windowId||a.tab.index-b.tab.index);
 return rows;
}
// Both Core and the native panel use actual physical neighbors, not display order.
export function physicalNeighbor(tabs,tab,direction){
 if(!['up','down'].includes(direction)||!Number.isInteger(tab.index)||!Number.isInteger(tab.groupId)||typeof tab.pinned!=='boolean')return null;
 const n=tabs.find(t=>t.windowId===tab.windowId&&t.index===tab.index+(direction==='up'?-1:1));
 return n&&n.pinned===tab.pinned&&n.groupId===tab.groupId?n:null;
}
export async function tabAction(browser,action,target,{neighborId}={}){
 if(!['activate','close','pin','up','down'].includes(action))throw Error('invalid_tab_action');
 const tab=await browser.tabs.get(target.id);
 if(tab.url!==target.url||tab.pendingUrl||tab.windowId!==target.windowId)throw Error('tab_changed');
 if(action==='activate'){await browser.tabs.update(tab.id,{active:true});return browser.windows.update(tab.windowId,{focused:true});}
 if(action==='close')return browser.tabs.remove(tab.id);
 if(tab.pinned!==target.pinned)throw Error('tab_changed');
 if(action==='pin')return browser.tabs.update(tab.id,{pinned:!target.pinned});
 if(tab.index!==target.index||tab.groupId!==target.groupId)throw Error('tab_changed');
 const tabs=await browser.tabs.query({windowId:tab.windowId});
 const current=tabs.find(t=>t.id===tab.id),neighbor=current&&physicalNeighbor(tabs,current,action);
 if(!current||current.url!==target.url||current.pendingUrl||current.index!==target.index||current.groupId!==target.groupId||current.pinned!==target.pinned)throw Error('tab_changed');
 if(!neighbor)throw Error('tab_move_boundary');
 if(neighborId!==undefined&&neighbor.id!==neighborId)throw Error('tab_changed');
 return browser.tabs.move(tab.id,{index:neighbor.index});
}
