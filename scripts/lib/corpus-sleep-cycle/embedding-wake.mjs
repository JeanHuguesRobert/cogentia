/** A coalesced, non-authorizing signal to the existing owner-enrolled Sleep
 * Cycle. The wake is not a grant, a reservation, or a second inference route.
 * Absence of the path unit means the ordinary timer remains the executor.
 */
import {openSync,closeSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export const marker='/var/lib/cogentia/.ops/sleep-embedding-wake';
const unit='cogentia-sleep-cycle-embedding.path';
const enabled=env=>env.COGENTIA_SLEEP_EMBEDDINGS_EVENT_WAKE_ENABLED==='1'&&env.COGENTIA_SLEEP_EMBEDDINGS_ENABLED==='1';
function active(){
 try{return execFileSync('systemctl',['is-active',unit],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}).trim()==='active'}
 catch{return false}
}
async function pending(){
 const {DatabaseSync}=await import('node:sqlite');
 const {selectPublicBatch}=await import('../cloudflare-public-embedding-host.mjs');
 const db=new DatabaseSync('/var/lib/cogentia/.cogentia/index/corpus.sqlite',{readOnly:true,timeout:3000});
 try{return selectPublicBatch(db,'*',1).length>0}finally{db.close()}
}
export async function requestEmbeddingWake({file=marker,isActive=active,hasPending=pending}={}){
 if(!isActive())return {ok:true,state:'not_enrolled'};
 try{
  if(!await hasPending())return {ok:true,state:'current'};
  let fd;
  try{fd=openSync(file,'wx',0o600)}catch(e){if(e.code==='EEXIST')return {ok:true,state:'coalesced'};throw e}
  closeSync(fd);
  return {ok:true,state:'requested'};
 }catch{return {ok:false,state:'deferred',reason:'embedding_wake_observation_or_signal_failed'}}
}
export function consumeEmbeddingWake({file=marker,env=process.env}={}){
 if(!enabled(env))return false;
 try{unlinkSync(file);return true}catch(e){if(e.code==='ENOENT')return false;throw e}
}
export function embeddingWakeEnvironment(env=process.env){
 if(!enabled(env))throw Error('embedding_event_wake_not_enrolled');
 return {...env,COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY:'1',
  COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES:'8',COGENTIA_SLEEP_EMBEDDINGS_BATCH_SIZE:'128'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const r=await requestEmbeddingWake();console.log(JSON.stringify(r));process.exitCode=r.ok?0:1;
}
