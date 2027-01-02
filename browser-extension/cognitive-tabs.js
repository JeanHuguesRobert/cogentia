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
export async function tabAction(browser,action,target){
 if(!['activate','close','pin','up','down'].includes(action))throw Error('invalid_tab_action');
 const tab=await browser.tabs.get(target.id);
 if(tab.url!==target.url||tab.pendingUrl||tab.windowId!==target.windowId)throw Error('tab_changed');
 if(action==='activate'){await browser.tabs.update(tab.id,{active:true});return browser.windows.update(tab.windowId,{focused:true});}
 if(action==='close')return browser.tabs.remove(tab.id);
 if(action==='pin')return browser.tabs.update(tab.id,{pinned:!tab.pinned});
 const tabs=await browser.tabs.query({windowId:tab.windowId});const index=tab.index+(action==='up'?-1:1);
 const neighbor=tabs.find(t=>t.index===index);
 if(!neighbor||neighbor.pinned!==tab.pinned||neighbor.groupId!==tab.groupId)throw Error('tab_move_boundary');
 return browser.tabs.move(tab.id,{index});
}
