#!/usr/bin/env node
/** Composable CLI for the existing authorized Core/MCP host-process surface. */
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createTabMemoryStore,tabMemoryRef} from '../lib/navigation-assistant/tab-memory.js';
import {observeBrowserInventory} from '../lib/navigation-assistant/cognitive-navigator.js';
import {tabSiteLabel} from '../lib/navigation-assistant/tab-location.js';
const [action,browserId='all',...args]=process.argv.slice(2);
let session;
try{
 if(!['list','read','patch','history'].includes(action)||!/^[A-Za-z0-9._:-]{1,128}$/.test(browserId||'')||args.length!==({list:0,read:1,patch:2,history:1}[action]))throw Error('usage: tab-memory.mjs list BROWSER | read BROWSER REF | patch BROWSER REF JSON | history BROWSER REF');
 session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:4000});
 if(browserId==='all'&&action!=='list')throw Error('explicit_browser_required_for_cell');
 const inventories=await observeBrowserInventory(session,browserId);
 if(browserId!=='all'&&inventories[0]?.status!=='connected')throw Error('browser_unavailable');
 const live=inventories.flatMap(b=>b.tabs.map(t=>({browser_id:b.browser_id,tab_id:t.id,title:String(t.title||'').slice(0,240),site:tabSiteLabel(t.url,{showLocation:false}),ref:tabMemoryRef(b.browser_id,t)}))).filter(t=>t.ref);
 const store=createTabMemoryStore();let result;
 if(action==='list'){const data=store.readMany(live.map(t=>t.ref));result=live.map(t=>({...t,memory:data.get(t.ref)}));}
 else{const [ref,payload]=args;if(live.filter(t=>t.ref===ref).length!==1)throw Error('memory_target_not_live');
  if(action==='read')result=store.read(ref);else if(action==='history')result=store.history(ref);else result=store.patch(ref,JSON.parse(payload));}
 console.log(JSON.stringify({ok:true,browser_id:browserId,browsers:inventories.map(({tabs,...b})=>b),result}));
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
finally{session?.close();}
