/** Private, durable lightweight park registry. No transcript or page execution.
 * All browser effects use the existing explicitly admitted caller session.
 * The record precedes the effect; uncertain outcomes are never retried blindly.
 */
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {closeIdentifiedTab} from './tab-close.js';

const schema='cogentia.parked-tab/v1';
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
function webUrl(url){
 if(typeof url!=='string'||url.length>4096)throw Error('park_url_invalid');
 const u=new URL(url);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('park_url_invalid');
 return u;
}
function privateDir(dir){
 const s=fs.lstatSync(dir);
 if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)
  throw Error('park_registry_not_private');
}
function syncDir(dir){const fd=fs.openSync(dir,'r');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}}
export function createParkRegistry(root){
 if(!path.isAbsolute(root))throw Error('park_registry_absolute_root_required');
 privateDir(root);
 const dir=path.join(root,'parked-tabs');
 try{fs.mkdirSync(dir,{mode:0o700});syncDir(root)}catch(e){if(e.code!=='EEXIST')throw e}
 privateDir(dir);
 const file=id=>{if(!validId(id))throw Error('park_id_invalid');return path.join(dir,id+'.json')};
 const read=id=>{
  const fd=fs.openSync(file(id),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
   const s=fs.fstatSync(fd);
   if(!s.isFile()||s.uid!==process.getuid()||s.mode&0o077||s.size>16384)throw Error('park_record_invalid');
   const r=JSON.parse(fs.readFileSync(fd,'utf8'));
   if(r.schema!==schema||r.id!==id)throw Error('park_record_invalid');
   webUrl(r.url);return r;
  }finally{fs.closeSync(fd)}
 };
 function write(record){
  const target=file(record.id),tmp=target+'.'+randomUUID()+'.tmp';
  const fd=fs.openSync(tmp,'wx',0o600);
  try{fs.writeFileSync(fd,JSON.stringify(record)+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  try{fs.renameSync(tmp,target);syncDir(dir)}finally{try{fs.unlinkSync(tmp)}catch(e){if(e.code!=='ENOENT')throw e}}
  return record;
 }
 function list(){return fs.readdirSync(dir).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n)).map(n=>read(n.slice(0,-5)))}
 return {read,list,write,async locked(fn){
  // One operation at a time; a crashed holder leaves a visible lock for
  // explicit reconciliation, never an automatic retry of an unknown effect.
  const lock=path.join(dir,'.operation.lock');
  fs.mkdirSync(lock,{mode:0o700});
  try{return await fn()}finally{fs.rmdirSync(lock)}
 }};
}
const stamp=()=>new Date().toISOString();
async function inventory(session,browserInstanceId){
 const result=await session.call('tabs.list',{browser_instance_id:browserInstanceId});
 if(!Array.isArray(result?.tabs))throw Error('park_inventory_unavailable');
 return result.tabs;
}
export async function parkTab(session,registry,{browserInstanceId,tabId,expectedUrl,guard,reason='memory-reserve'}){
 return registry.locked(async()=>{
  const tabs=await inventory(session,browserInstanceId);
  const matches=tabs.filter(t=>t.id===tabId);
  if(matches.length!==1||matches[0].active!==false)throw Error('park_target_not_inactive');
  const url=matches[0].url,u=webUrl(url);
  if(expectedUrl!==undefined&&url!==expectedUrl)throw Error('park_target_changed');
  const earlier=registry.list().some(r=>r.browser_instance_id===browserInstanceId&&
   r.tab_id===tabId&&r.url===url&&['prepared','close_unknown'].includes(r.state));
  if(earlier)throw Error('park_previous_outcome_unknown');
  let r;
  try{
   await closeIdentifiedTab(session,{browserInstanceId,tabId,expectedUrl:url,requireInactive:true,
    async beforeClose(tab,peer){
     if(guard && !await guard(tab,peer))throw Error('park_activity_not_quiescent');
     r=registry.write({schema,id:randomUUID(),browser_instance_id:browserInstanceId,tab_id:tabId,
       url,reason,mode:'cooperative',state:'prepared',created_at:stamp(),
       snapshot_due:['chatgpt.com','chat.openai.com','claude.ai','chat.mistral.ai','gemini.google.com'].includes(u.hostname)});
    }});
  }catch(e){
   if(r)registry.write({...r,state:'close_unknown',updated_at:stamp()});
   throw Error(r?'park_close_outcome_unknown':'park_preparation_failed');
  }
  return registry.write({...r,state:'closed',updated_at:stamp()});
 });
}
export async function resumeTab(session,registry,id,browserInstanceId){
 return registry.locked(async()=>{
  const r=registry.read(id);
  if(r.browser_instance_id!==browserInstanceId||
    !['closed','close_unknown','prepared','wake_prepared','wake_unknown'].includes(r.state))throw Error('park_resume_not_admitted');
  const tabs=await inventory(session,browserInstanceId);
  const existing=tabs.find(t=>t.url===r.url&&Number.isSafeInteger(t.id));
  if(existing)return registry.write({...r,state:'reopened',reopened_tab_id:existing.id,updated_at:stamp()});
  if(['wake_prepared','wake_unknown'].includes(r.state))throw Error('park_wake_reconciliation_required');
  const pending=registry.write({...r,state:'wake_prepared',updated_at:stamp()});
  try{
   const result=await session.call('tabs.create',{browser_instance_id:browserInstanceId,url:r.url,active:false});
   const tabId=result?.tab?.id;
   if(!Number.isSafeInteger(tabId)||tabs.some(t=>t.id===tabId))throw Error('park_wake_unconfirmed');
   let verified=false;
   for(let i=0;i<5;i++){
    const after=await inventory(session,browserInstanceId);
    if(after.some(t=>t.id===tabId&&t.url===r.url)){verified=true;break}
    if(i<4)await new Promise(resolve=>setTimeout(resolve,250));
   }
   if(!verified)throw Error('park_wake_unconfirmed');
   return registry.write({...pending,state:'reopened',reopened_tab_id:tabId,updated_at:stamp()});
  }catch{registry.write({...pending,state:'wake_unknown',updated_at:stamp()});throw Error('park_wake_outcome_unknown')}
 });
}
export function summarizePark(r,{includeUrl=false}={}){
 return {id:r.id,state:r.state,tab_id:r.tab_id,origin:webUrl(r.url).origin,
   created_at:r.created_at,snapshot_due:r.snapshot_due,...(includeUrl?{url:r.url}:{})};
}
