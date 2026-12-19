/** Local, bounded, read-only continuation review. No new queue or clock. */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {join,resolve,dirname} from 'node:path';
import {projectMaintenanceReview} from '../continuation-maintenance-review.js';
import {continuationDatabasePath} from '../continuation-sqlite-repository.mjs';
import {projectConditionReview,reviewCondition,RATE_LIMIT_REVIEW,FRACTA2_NODE_REVIEW} from '../continuation-condition-review.js';
import {createBlackboardStore,isAttractorFresh} from '../packet-attractor-blackboard.js';
const STATE='/var/lib/cogentia/agent-john-whatsapp/rate-limiter-state.json';
const BLACKBOARD='/var/lib/cogentia/.ops/blackboard.json';
export function observeFracta2Advertisement({blackboardPath=process.env.COGENTIA_BLACKBOARD_STORE||(process.env.COGENTIA_OPS_STATE_DIR?join(process.env.COGENTIA_OPS_STATE_DIR,'blackboard.json'):BLACKBOARD),now=new Date()}={}){
 try{
  const stat=statSync(blackboardPath);
  if(!stat.isFile()||stat.size>512000)return null;
  const snapshot=createBlackboardStore({storePath:blackboardPath}).snapshot({capability:'operium.node.v1',fresh:true,now});
  const candidates=snapshot.attractors.filter(a=>a.artifactType==='cop/packet-attractor'&&
   a.node?.resource_id==='resource://fracta2'&&a.node?.trust_perimeter==='owner-operated'&&
   a.matches?.verbs?.includes('node.status@v1')&&a.availability?.status==='online'&&isAttractorFresh(a,now));
  if(candidates.length!==1)return null;
  const a=candidates[0],observed_at=a.availability.last_seen;
  // Preserve heartbeat event time. Rereading a stale file never refreshes it.
  const evidence={id:a.id,node:a.node.resource_id,capability:'operium.node.v1',observed_at,ttl_seconds:a.availability.ttl_seconds,status:a.availability.status};
  return {source_ref:FRACTA2_NODE_REVIEW.source_ref,observed_at,
   evidence_ref:'sha256:'+createHash('sha256').update(JSON.stringify(evidence)).digest('hex'),
   values:{advertised_online:true}};
 }catch{return null;}
}

const OPEN=['active','alive','dormant'];
export function runConfiguredContinuationReview({root,dbPath=continuationDatabasePath(root),statePath=STATE,blackboardPath,registryPath,maxWallTimeMs=1000,isIdle=()=>false,limit=500,includeCandidates=false}={}){
 const started=performance.now();let db,checked=0,storesChecked=0;const counts={},candidates=[];
 const receipt=(status,code)=>({status,code,coverage:registryPath?'local_and_configured_registry':'local_continuation_store_only',stores_checked:storesChecked,checked,counts,candidate_count:candidates.length,elapsed_ms:Math.round(performance.now()-started),...(includeCandidates?{candidates}:{})});
 const stop=()=>performance.now()-started>=Math.min(1000,maxWallTimeMs)?'review_wall_budget_exhausted':!isIdle()?'foreground_or_system_demand':null;
 if(!Number.isFinite(maxWallTimeMs)||maxWallTimeMs<=0)return receipt('deferred','review_wall_budget_exhausted');
 if(!Number.isInteger(limit)||limit<1||limit>500)return receipt('failed','invalid_review_limit');
 let reason=stop();if(reason)return receipt('deferred',reason);
 try{
  // Both stores share the existing wall and row budget. Never create a store.
  const stores=new Map([[resolve(dbPath),root]]);
  if(registryPath){
   const configured=resolve(registryPath);
   const registryRoot=statSync(configured).isDirectory()?configured:dirname(configured);
   stores.set(resolve(continuationDatabasePath(registryRoot)),registryRoot);
  }
  let observation=null,attempted=false,advertisement=null,advertisementAttempted=false;
  const nonempty=p=>{try{const s=statSync(p);return s.isFile()&&s.size>0}catch{return false}};
  for(const [file,storeRoot] of stores){
   if((reason=stop()))return receipt('deferred',reason);
   if(!statSync(file).isFile())return receipt('failed','continuation_store_unavailable');
   db=new DatabaseSync(file,{readOnly:true,timeout:100});storesChecked++;
   const rows=db.prepare(`SELECT id, status, body_json FROM primitive_continuations WHERE status IN (?,?,?) AND kind <> 'conversation_turn' ORDER BY id LIMIT ?`).iterate(...OPEN,limit-checked+1);
   const weeklyEvidence=week=>({public_digest:nonempty(join(storeRoot,'research','sprints',`weekly_digest_${week}.md`)),private_digest:nonempty(join(storeRoot,'.cogentia','sprints',`weekly_digest_full_${week}.md`))});
   for(const row of rows){
    if(checked===limit)return receipt('PARTIAL','review_row_limit');
    if((reason=stop()))return receipt('deferred',reason);
    const body=JSON.parse(row.body_json),c=body.source_format==='json-continuation'?body.original:body;
    if(c?.id!==row.id||c.status!==row.status)return receipt('failed','continuation_identity_mismatch');
    const match=reviewCondition(c);
    if(match?.condition?.source_ref===RATE_LIMIT_REVIEW.source_ref&&!attempted){
     attempted=true;
     try{
      if(statSync(statePath).size>65536)throw Error('observation_too_large');
      const bytes=readFileSync(statePath),state=JSON.parse(bytes);
      if(typeof state.tripped==='boolean')observation={source_ref:RATE_LIMIT_REVIEW.source_ref,observed_at:new Date().toISOString(),evidence_ref:'sha256:'+createHash('sha256').update(bytes).digest('hex'),values:{tripped:state.tripped}};
     }catch{/* unavailable is unknown, never false */}
    }
    if(match?.condition?.source_ref===FRACTA2_NODE_REVIEW.source_ref&&!advertisementAttempted){
     advertisementAttempted=true;
     advertisement=observeFracta2Advertisement({blackboardPath});
    }
    const now=new Date().toISOString();
    const selected=match?.condition?.source_ref===FRACTA2_NODE_REVIEW.source_ref?advertisement:observation;
    const conditional=projectConditionReview(c,selected,{now});
    const p=conditional.status==='no_condition'?(projectMaintenanceReview(c,{now,weeklyEvidence})||conditional):conditional;checked++;
    counts[p.status]=(counts[p.status]||0)+1;
    if(p.status==='review_candidate')candidates.push(p);
   }
   db.close();db=null;
  }
  return receipt('completed','review_projection_completed');
 }catch(e){return receipt('failed',e?.code==='ENOENT'?'continuation_store_unavailable':'continuation_review_unavailable');}
 finally{db?.close();}
}
