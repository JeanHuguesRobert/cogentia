#!/usr/bin/env node
// Owner-local explicit one-tab pilot; no scheduler or implicit auto-closure.
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createParkRegistry,parkTab,resumeTab,summarizePark} from '../lib/navigation-assistant/tab-park.js';
const [action,arg,...extra]=process.argv.slice(2);
const browserInstanceId='fracta2-hosted';
const root='/srv/cogentia/state';
let session;
try{
 if(!['plan','list','park','resume'].includes(action)||extra.length||
    (['plan','list'].includes(action)&&arg&&!(action==='list'&&arg==='--urls'))||
    (action==='park'&&!/^[1-9][0-9]*$/.test(arg||''))||(action==='resume'&&!arg))
  throw Error('usage: park-hosted-tab.js plan | list [--urls] | park TAB_ID | resume RECORD_ID');
 if(action==='list'){
  console.log(JSON.stringify(createParkRegistry(root).list().map(r=>summarizePark(r,{includeUrl:arg==='--urls'})),null,2));
 }else{
  session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:4000});
  if(action==='plan'){
   const x=await session.call('tabs.list',{browser_instance_id:browserInstanceId});
   if(!Array.isArray(x?.tabs))throw Error('park_inventory_unavailable');
   const candidates=x.tabs.flatMap(t=>{
    try{const u=new URL(t.url);return t.active===false&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?[{tab_id:t.id,origin:u.origin}]:[]}catch{return []}
   });
   console.log(JSON.stringify({total:x.tabs.length,review_only:candidates},null,2));
  }else{
   const registry=createParkRegistry(root);
   const r=action==='park'?await parkTab(session,registry,{browserInstanceId,tabId:Number(arg)}):await resumeTab(session,registry,arg,browserInstanceId);
   console.log(JSON.stringify(summarizePark(r)));
  }
 }
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
finally{session?.close()}
