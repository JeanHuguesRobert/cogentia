/** #330: opt-in real transport for one harmless, explicitly commissioned probe.
 * This is transport state, not a second COP store. No worker, timer, or
 * automatic event generation. A local operator can emit exactly once per ID.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mkdirSync, lstatSync, realpathSync, openSync, closeSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createMcpEventsProbe, ownerKey, PROBE_EVENT } from './mcp-events-probe.mjs';
import { revalidateMcpEventSubscription } from './mcp-oauth-admission.js';
import { resolveCallerAuth } from './cogentia-mcp-auth.js';

export const EVENTS_PROBE_PATH='/ops/local/mcp-events/probe';
const STATE='/var/lib/cogentia/mcp-events-probe';
const pilot=e=>e?.principal_ref==='principal:jhn'&&e?.client_ref==='client:chatgpt';
const validId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(s);
const safe=(status,extra={})=>({status,...extra});
function privatePath(path,type){
 const s=lstatSync(path);if((type==='dir'?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||
  (s.mode&0o077)!==0||realpathSync(path)!==path)throw Error('events_probe_private_path_required');
}
export function openMcpEventsProbeStore(directory){
 try{mkdirSync(directory,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 privatePath(directory,'dir');const filename=join(directory,'subscriptions.sqlite');
 try{closeSync(openSync(filename,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}
 privatePath(filename,'file');const db=new DatabaseSync(filename);
 try{
  db.exec(`PRAGMA busy_timeout=1000; PRAGMA journal_mode=DELETE;
   CREATE TABLE IF NOT EXISTS subscriptions(id TEXT PRIMARY KEY, name TEXT NOT NULL, record TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS probe_receipts(id TEXT PRIMARY KEY, record TEXT NOT NULL);`);
  return {get:async id=>{const row=db.prepare('SELECT record FROM subscriptions WHERE id=?').get(id);return row?JSON.parse(row.record):undefined},
   put:async r=>{db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)').run(r.id,r.name,JSON.stringify(r))},
   delete:async id=>db.prepare('DELETE FROM subscriptions WHERE id=?').run(id).changes>0,
   async *listByName(name){for(const row of db.prepare('SELECT record FROM subscriptions WHERE name=?').all(name))yield JSON.parse(row.record)},
   receipt:id=>{const row=db.prepare('SELECT record FROM probe_receipts WHERE id=?').get(id);return row?JSON.parse(row.record):null},
   begin:(id,record)=>db.prepare('INSERT OR IGNORE INTO probe_receipts VALUES(?,?)').run(id,JSON.stringify(record)).changes===1,
   finish:(id,record)=>{if(db.prepare('UPDATE probe_receipts SET record=? WHERE id=?').run(JSON.stringify(record),id).changes!==1)throw Error('events_probe_receipt_missing')},
   close:()=>db.close()};
 }catch(e){db.close();throw e;}
}
export function loadMcpEventsSdk(root=fileURLToPath(new URL('../../deploy/mcp-events-runtime/',import.meta.url))){
 const require=createRequire(join(root,'package.json'));
 const {EventsExtension}=require('@modelcontextprotocol/server/ext/events');
 const {nodeWebhookSender}=require('@modelcontextprotocol/server/ext/events/node');
 const {McpServer,createMcpHandler}=require('@modelcontextprotocol/server');
 const {Webhook}=require('standardwebhooks');const z=require('zod/v4');
 return {EventsExtension,McpServer,createMcpHandler,Webhook,z,nodeWebhookSender};
}
export function createMcpEventsRuntime(env=process.env,{directory=STATE,sdk,fetchFn=fetch,sender}={}){
 if(env.COGENTIA_MCP_EVENTS_PROBE_ENABLED!=='1')return {enabled:false,extras:{},close(){}};
 const probeId=env.COGENTIA_MCP_EVENTS_PROBE_ID;
 if(!validId(probeId)||env.COGENTIA_MCP_OAUTH_PROFILE!=='supabase'||env.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE!=='instance_config'||
  !env.COGENTIA_MCP_OAUTH_ISSUER||!env.COGENTIA_MCP_OAUTH_RESOURCE||!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||
  !env.COGENTIA_MCP_JHN_TOKEN||env.COGENTIA_MCP_JHN_MUTATE!=='1')throw Error('events_probe_configuration_required');
 sdk=sdk||loadMcpEventsSdk();const transport=sender||sdk.nodeWebhookSender();
 const store=openMcpEventsProbeStore(directory);let adapter,active=null;
 const ownerActive=async(owner,evidence)=>pilot(evidence)&&owner===ownerKey(evidence)&&
  await revalidateMcpEventSubscription(evidence,{env,fetchFn});
 try{
  adapter=createMcpEventsProbe({sdk,webhookStore:store,ownerActive,retryDelaysMs:[500],
   webhookSender:async r=>{
    // Never use the SDK's trustedOrigins exception in production.
    let url;try{url=new URL(r.url);}catch{return {error:'connection_refused'};}
    if(r.trusted||url.protocol!=='https:'||url.username||url.password||url.hash||url.port)return {error:'connection_refused'};
    const body=JSON.parse(r.body);const observation=body.eventId===active?.eventId?active:null;
    if(observation)observation.attempts++;
    const result=await transport(r);
    if(observation){observation.last_status=Number.isInteger(result.status)?result.status:null;
     if(result.status>=200&&result.status<300)observation.accepted++;}
    return result;
   }});
 }catch(e){store.close();throw e;}
 async function candidates(){
  const result=[];
  for await(const r of store.listByName(PROBE_EVENT)){
   if(r.expiresAt<=Date.now())continue;
   if(await ownerActive(r.principal,r.admissionEvidence))result.push(r);
  }
  return result;
 }
 async function status(){
  return safe('observed',{probe_id:probeId,eligible_subscriptions:(await candidates()).length,
   receipt:store.receipt(probeId)});
 }
 async function emit(){
  const prior=store.receipt(probeId);if(prior)return safe('already_attempted',{receipt:prior});
  const eligible=await candidates();if(eligible.length!==1)return safe('not_dispatched',{eligible_subscriptions:eligible.length});
  const record=eligible[0];const eventId='evt_'+probeId;
  const initial={probe_id:probeId,event_id:eventId,state:'attempt_started',at:new Date().toISOString()};
  if(!store.begin(probeId,initial))return safe('already_attempted',{receipt:store.receipt(probeId)});
  const observation={eventId,attempts:0,accepted:0,last_status:null};active=observation;
  try{
   await adapter.emit({identity:record.admissionEvidence,admissionEvidence:record.admissionEvidence,subscriptionId:record.id,probeId,eventId});
   const receipt={...initial,state:observation.accepted===1?'callback_accepted':'delivery_unconfirmed',attempts:observation.attempts,
    accepted:observation.accepted,last_status:observation.last_status,completed_at:new Date().toISOString()};
   store.finish(probeId,receipt);return safe(receipt.state,{receipt});
  }catch{
   const receipt={...initial,state:'delivery_unconfirmed',attempts:observation.attempts,accepted:observation.accepted,
    last_status:observation.last_status};store.finish(probeId,receipt);return safe(receipt.state,{receipt});
  }finally{active=null;}
 }
 return {enabled:true,extras:{mcpEventsAdapter:adapter},status,emit,close(){void adapter.close().catch(()=>{});store.close();}};
}

// Follow the existing local-operator pattern: no forwarded ingress, no public
// MCP tool, no client-provided destination, event data, credential or probe ID.
export function createLocalMcpEventsProbeHandler({env=process.env,runtime}={}){
 return async req=>{
  const deny=(status,reason)=>({status,body:safe(reason)});
  if(!runtime?.enabled)return deny(404,'not_enabled');
  if(req.url!==EVENTS_PROBE_PATH||!['GET','POST'].includes(req.method))return deny(405,'invalid_request');
  if(!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket?.remoteAddress)||
    Object.keys(req.headers||{}).some(k=>k.toLowerCase()==='forwarded'||k.toLowerCase().startsWith('x-forwarded-')))return deny(403,'local_transport_required');
  if(req.headers?.['transfer-encoding']||Number(req.headers?.['content-length']||0)!==0)return deny(400,'empty_request_required');
  const auth=resolveCallerAuth(env,{headers:req.headers});
  if(auth.auth!=='jhn'||auth.reason!=='jhn_attested'||auth.allowMutate!==true||auth.actor!=='agent:jhn'||
   auth.principal_ref!=='principal:jhn'||auth.mandate_ref!=='mandate:chatgpt-corpus-coding')return deny(403,'not_authorized');
  try{const body=await (req.method==='GET'?runtime.status():runtime.emit());return {status:200,body};}
  catch{return deny(503,'probe_unavailable');}
 };
}
