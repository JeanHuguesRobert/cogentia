/** Independent cold audit on residual capacity, never an admission or repair. */
import {performance} from 'node:perf_hooks';
import {openExistingJohnCopStore} from '../john-cop-existing-store.js';
const ROOT='/var/lib/cogentia/cop/john-root-v1.sqlite';
export async function runConfiguredBudgetAudit({
 env=process.env,maxWallTimeMs=10000,isIdle=()=>false,
 openStore=openExistingJohnCopStore,
}={}){
 const phase='cop_budget_integrity';
 const start=performance.now(),usage=process.cpuUsage();
 let topics_checked=0,events_checked=0,topics_total=null;
 const receipt=(status,code)=>{const u=process.cpuUsage(usage);return {phase,status,code,topics_checked,events_checked,topics_total,
  node_cpu_ms:(u.user+u.system)/1000,elapsed_ms:Math.round(performance.now()-start)};};
 if(env.COGENTIA_MCP_STANDING_MISSION_ENABLED!=='1')return receipt('skipped','not_configured');
 if(env.COGENTIA_JHN_CANONICAL_STORE_PATH!==ROOT)return receipt('failed','canonical_budget_audit_path_unconfigured');
 const cap=Math.min(10000,maxWallTimeMs);
 const reason=()=>performance.now()-start>=cap?'audit_wall_budget_exhausted':!isIdle()?'foreground_or_system_demand':null;
 if(!Number.isFinite(cap)||cap<=0)return receipt('deferred','audit_wall_budget_exhausted');
 let stop=reason();if(stop)return receipt('deferred',stop);
 let attached;
 try{
  attached=await openStore(ROOT);
  if(!attached?.ok)return receipt('failed','canonical_budget_audit_unavailable');
  const topics=attached.store.listBudgetTopics();topics_total=topics.length;
  if(!topics.length)return receipt('failed','canonical_budget_topics_missing');
  const canContinue=()=>{stop=reason();return !stop;};
  for(const topic of topics){
   if(!canContinue())return receipt('deferred',stop);
   const audit=attached.store.auditTopicCommitment(topic,{canContinue});
   if(audit.preempted)return receipt('deferred',stop||'audit_preempted');
   topics_checked++;events_checked+=audit.events;
   if(!audit.ok)return receipt('failed','budget_history_unverified');
  }
  return receipt('completed','full_budget_history_verified');
 }catch{return receipt('failed','canonical_budget_audit_unavailable');}
 finally{attached?.close?.();}
}
