#!/usr/bin/env node
/** Composable CLI for the existing authorized Core/MCP host-process surface. */
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createTabMemoryStore,tabMemoryRef,tabMemoryRefs,locateTabMemory,briefTabMemories,projectDurableBrief,projectWorkDestinations} from '../lib/navigation-assistant/tab-memory.js';
import {observeBrowserInventory,observeNavigatorConversationTurn,syncNavigatorConversationTurn,syncNavigatorBoundTurn} from '../lib/navigation-assistant/cognitive-navigator.js';
import {prepareConversationExit} from '../lib/navigation-assistant/conversation-exit.js';
import {tabSiteLabel} from '../lib/navigation-assistant/tab-location.js';
import {resolveRequestPacketContext} from '../lib/navigation-assistant/packet-context.js';
const [action,browserId='all',...args]=process.argv.slice(2);
let session;
try{
 const durable=action==='brief'&&browserId==='all';
 const archived=browserId==='all'&&['read','history'].includes(action);
 let offset=0,conversation=null,binding=null,request=null,selectedRef=null;
 // A handler can search from a supplied task description or resume its own
 // explicit semantic selection, even before a conversation is linked.
 if(durable)for(const [flag,assign] of [['--request',v=>{request=v}],['--packet',v=>{selectedRef=v}]]){
  const i=args.indexOf(flag);if(i<0)continue;
  if(i===args.length-1||args.filter(x=>x===flag).length!==1||!args[i+1].trim()||args[i+1].startsWith('--'))throw Error('invalid_'+flag.slice(2));
  assign(args[i+1]);args.splice(i,2);
 }
 if(request!==null&&selectedRef!==null)throw Error('choose_request_discovery_or_selected_packet');
 if(durable&&args.includes('--conversation')){
  const index=args.indexOf('--conversation');
  if(index===args.length-1||args.filter(x=>x==='--conversation').length!==1)throw Error('exact_conversation_url_required');
  conversation=args[index+1];args.splice(index,2);
 }
 if(durable&&args.includes('--cell')){
  const index=args.indexOf('--cell');
  if(conversation!==null||index+2>=args.length||args.filter(x=>x==='--cell').length!==1)throw Error('explicit_cell_binding_required');
  const [browser_id,cell_ref]=args.slice(index+1,index+3);
  if(!/^[A-Za-z0-9._:-]{1,128}$/.test(browser_id)||browser_id==='all'||!/^[a-f0-9]{64}$/.test(cell_ref))throw Error('explicit_cell_binding_required');
  binding={browser_id,cell_ref};args.splice(index,3);
 }
 if(durable&&args.includes('--offset')){
  if(args.length<2||args.at(-2)!=='--offset'||!/^\d+$/.test(args.at(-1)))throw Error('invalid_offset');
  offset=Number(args.pop());args.pop();
 }
 const validArgs=['turn','turn-sync'].includes(action)?args.length===1||args.length===2:durable?args.length<=1:archived&&action==='history'?args.length===1||args.length===2:args.length===({list:0,brief:0,locate:1,read:1,patch:2,history:1,'exit-prepare':2}[action]);
 if(!['list','brief','locate','read','patch','history','turn','turn-sync','exit-prepare'].includes(action)||!/^[A-Za-z0-9._:-]{1,128}$/.test(browserId||'')||!validArgs)throw Error('usage: tab-memory.mjs list [BROWSER] | brief all [EXACT_WORK_REF] [--offset N] [--conversation EXACT_URL | --cell BROWSER REF] [--request TEXT | --packet ISSUE_REF] | brief BROWSER | locate BROWSER EXACT_URL | turn BROWSER EXACT_URL [PREVIOUS_JSON] | turn-sync BROWSER EXACT_URL [WATCH_OPTIONS_JSON] | read BROWSER|all REF | patch BROWSER REF JSON | history BROWSER|all REF [BEFORE (all only)]');
 if(browserId==='all'&&['patch','exit-prepare'].includes(action))throw Error('explicit_browser_required_for_cell');
 // Owner-level archival reads need neither a browser nor a live tab.
 // They use the same private store and admitted host-process route.
 if(archived){
  const store=createTabMemoryStore(),[ref,before]=args;
  const result=action==='read'?store.read(ref):store.history(ref,before===undefined?{}:{before:Number(before)});
  console.log(JSON.stringify({ok:true,browser_id:'all',browsers:[],result,observation:'not_requested'}));
 }else{
 let inventories=[],inventoryError=null;
 try{
  session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:4000});
  inventories=await observeBrowserInventory(session,browserId);
 }catch(e){if(!durable)throw e;inventoryError=e.message;}
 if(browserId!=='all'&&inventories[0]?.status!=='connected')throw Error('browser_unavailable');
 const live=inventories.flatMap(b=>b.tabs.map(t=>({browser_id:b.browser_id,tab_id:t.id,title:String(t.title||'').slice(0,240),site:tabSiteLabel(t.url,{showLocation:false}),ref:tabMemoryRef(b.browser_id,t),refs:tabMemoryRefs(b.browser_id,t)}))).filter(t=>t.ref);
 const store=createTabMemoryStore();let result,coverage,turnSync,boundContext,workDestinations,packetContext,packetRouting;
 if(durable&&conversation!==null){
  // Optional compound operation at the agent's ordinary entry to the
  // shared space. No other tab is inspected for turn content or metadata.
  try{
   turnSync=await syncNavigatorConversationTurn(session,inventories,conversation,store);
  }catch(e){turnSync={status:'unavailable',reason:e.message,cursor_updated:false};}
 }
 if(durable&&binding!==null)boundContext=await syncNavigatorBoundTurn(session,inventories,binding,store);
 // The explicitly addressed conversation entry also resumes its declared
 // owning Issue. Ordinary unscoped briefs remain unchanged.
 if(durable&&(binding!==null||conversation!==null||request!==null||selectedRef!==null)){
  const located=conversation!==null?locateTabMemory(inventories,conversation,store):null;
  const cell=boundContext?.memory??(located?.status==='exact'?located.memory:null);
  const resolved=resolveRequestPacketContext({memory:cell,request,selectedRef});
  packetContext=!cell&&selectedRef===null&&(binding!==null||conversation!==null)?{status:'conversation_unresolved'}:resolved.packet_context;
  packetRouting=resolved.packet_routing;
 }
 if(action==='turn'){result=await observeNavigatorConversationTurn(session,inventories,args[0],args[1]?JSON.parse(args[1]):null);}
 else if(action==='turn-sync'){result=await syncNavigatorConversationTurn(session,inventories,args[0],store,args[1]?JSON.parse(args[1]):{});}
 else if(action==='locate'){result=locateTabMemory(inventories,args[0],store);}
 else if(action==='exit-prepare'){
  const [exactUrl,checkpointRef]=args;
  const all=await observeBrowserInventory(session);
  const located=locateTabMemory(all,exactUrl,store);
  if(located.status!=='exact'||located.browser_id!==browserId||
   all.flatMap(b=>b.tabs.filter(t=>tabMemoryRef(b.browser_id,t)===located.ref)).length!==1)throw Error('exit_target_unconfirmed');
  const boundary=await observeNavigatorConversationTurn(session,all,exactUrl);
  const target={browser_id:located.browser_id,tab_id:located.tab_id,exact_url:exactUrl,conversation_ref:located.ref};
  result=prepareConversationExit({memory:store,target,boundary,checkpointRef,revision:located.memory.revision});
 }
 else if(durable){
  const saved=store.brief({work_ref:args[0]??null,offset});
  const projected=projectDurableBrief(saved,live,{inventoryComplete:!inventoryError&&inventories.length>0&&inventories.every(b=>b.status==='connected')});
  const {entries,...meta}=projected;result=entries;coverage={...meta,inventory_error:inventoryError};
  if(saved.work_ref!==null)workDestinations=projectWorkDestinations(projected,live,{currentRef:binding?.cell_ref??turnSync?.conversation_ref??null});
 }else if(['list','brief'].includes(action)){const data=store.readMany(live.map(t=>t.ref));const rows=live.map(({refs,...t})=>({...t,memory:data.get(t.ref)}));result=action==='brief'?briefTabMemories(rows):rows;}
 else{const [ref,payload]=args;
  // A stable conversation can be open in two tabs; a named browser and the
  // same exact conversation key still identify one cell. Old native refs
  // remain usable on their exact original observed tab.
  if(!live.some(t=>t.refs.includes(ref)))throw Error('memory_target_not_live');
  if(action==='read')result=store.read(ref);else if(action==='history')result=store.history(ref);else result=store.patch(ref,JSON.parse(payload));}
 console.log(JSON.stringify({ok:true,browser_id:browserId,browsers:inventories.map(({tabs,...b})=>b),result,...(coverage?{coverage}:{}),...(turnSync?{turn_sync:turnSync}:{}),...(boundContext?{bound_context:boundContext}:{}),...(workDestinations?{work_destinations:workDestinations}:{}),...(packetContext?{packet_context:packetContext}:{}),...(packetRouting?{packet_routing:packetRouting}:{})}));
 }
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
finally{session?.close();}
