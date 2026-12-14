/** Local, bounded, read-only continuation review. No new queue or clock. */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {join} from 'node:path';
import {projectMaintenanceReview} from '../continuation-maintenance-review.js';
import {continuationDatabasePath} from '../continuation-sqlite-repository.mjs';
import {projectConditionReview,reviewCondition,RATE_LIMIT_REVIEW} from '../continuation-condition-review.js';
const STATE='/var/lib/cogentia/agent-john-whatsapp/rate-limiter-state.json';
const OPEN=['active','alive','dormant'];
export function runConfiguredContinuationReview({root,dbPath=continuationDatabasePath(root),statePath=STATE,maxWallTimeMs=1000,isIdle=()=>false,limit=500,includeCandidates=false}={}){
 const started=performance.now();let db,checked=0;const counts={},candidates=[];
 const receipt=(status,code)=>({status,code,coverage:'local_continuation_store_only',checked,counts,candidate_count:candidates.length,elapsed_ms:Math.round(performance.now()-started),...(includeCandidates?{candidates}:{})});
 const stop=()=>performance.now()-started>=Math.min(1000,maxWallTimeMs)?'review_wall_budget_exhausted':!isIdle()?'foreground_or_system_demand':null;
 if(!Number.isFinite(maxWallTimeMs)||maxWallTimeMs<=0)return receipt('deferred','review_wall_budget_exhausted');
 if(!Number.isInteger(limit)||limit<1||limit>500)return receipt('failed','invalid_review_limit');
 let reason=stop();if(reason)return receipt('deferred',reason);
 try{
  // Existing store only; never initialize schema or create a missing database.
  if(!statSync(dbPath).isFile())return receipt('failed','continuation_store_unavailable');
  db=new DatabaseSync(dbPath,{readOnly:true,timeout:100});
  const rows=db.prepare(`SELECT id, status, body_json FROM primitive_continuations WHERE status IN (?,?,?) AND kind <> 'conversation_turn' ORDER BY id LIMIT ?`).iterate(...OPEN,limit+1);
  let observation=null,attempted=false;
  const nonempty=p=>{try{const s=statSync(p);return s.isFile()&&s.size>0}catch{return false}};
  const weeklyEvidence=week=>({public_digest:nonempty(join(root,'research','sprints',`weekly_digest_${week}.md`)),private_digest:nonempty(join(root,'.cogentia','sprints',`weekly_digest_full_${week}.md`))});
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
   const now=new Date().toISOString();
   const conditional=projectConditionReview(c,observation,{now});
   const p=conditional.status==='no_condition'?(projectMaintenanceReview(c,{now,weeklyEvidence})||conditional):conditional;checked++;
   counts[p.status]=(counts[p.status]||0)+1;
   if(p.status==='review_candidate')candidates.push(p);
  }
  return receipt('completed','review_projection_completed');
 }catch(e){return receipt('failed',e?.code==='ENOENT'?'continuation_store_unavailable':'continuation_review_unavailable');}
 finally{db?.close();}
}
