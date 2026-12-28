// #124/#338 — one bounded consumer of the existing admitted Cloudflare host.
// No credentials are loaded from another process; the service must already
// have its own configured JHN identity and the canonical standing runtime.
import {statfsSync} from 'node:fs';
import {CF_EMBEDDING_MAX_BATCH} from '../cloudflare-governed-embedding-provider.js';
import {resolveCallerAuth,isResolvedCallerAuth} from '../cogentia-mcp-auth.js';
import {STANDING_TRANSPORT_LABEL} from '../john-standing-host-policy.js';

const MIN_TIME_MS=15000;
const MAX_TIME_MS=60000;
const BACKFILL_TIME_MS=110000;
const MIN_DISK_BYTES=2*1024**3;
const INDEX_DIR='/var/lib/cogentia/.cogentia/index';
const phase='public_embedding_fill';
async function pendingEligible(repo,batchSize){
 const {DatabaseSync}=await import('node:sqlite');
 const {selectPublicBatch}=await import('../cloudflare-public-embedding-host.mjs');
 const db=new DatabaseSync(INDEX_DIR+'/corpus.sqlite',{readOnly:true,timeout:5000});
 try{return selectPublicBatch(db,repo,batchSize).length>0;}finally{db.close();}
}
const report=(status,code,extra={})=>({status,code,phase,...extra});
const safePerformance=m=>Object.fromEntries(
 ['selection','source_load','pool_resolution','persistence','batch'].flatMap(key=>{
  const v=m?.[key];
  return Number.isFinite(v?.wall_ms)&&v.wall_ms>=0&&Number.isFinite(v?.node_cpu_ms)&&v.node_cpu_ms>=0
    ?[[key,{wall_ms:v.wall_ms,node_cpu_ms:v.node_cpu_ms}]]:[];
 }));
const safeCode=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)?x:'embedding_fill_failed';
const earlyFailureCodes=new Set(['public_embedding_not_admitted','standing_authority_changed','public_embedding_runtime_error']);
const safeDiagnostic=d=>{
 const out={};
 for(const k of ['phase','exception_kind','error_code'])
  if(typeof d?.[k]==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(d[k]))out[k]=d[k];
 if(Number.isSafeInteger(d?.sqlite_errcode)&&d.sqlite_errcode>=0&&d.sqlite_errcode<=65535)out.sqlite_errcode=d.sqlite_errcode;
 return out;
};

function diskAvailable(){
 try{const s=statfsSync(INDEX_DIR);return s.bavail*s.bsize>=MIN_DISK_BYTES;}catch{return false;}
}
export async function runConfiguredEmbeddings({
 env=process.env,maxWallTimeMs=MAX_TIME_MS,isIdle=()=>false,
 hasDisk=diskAvailable,hasPending=pendingEligible,
 openRuntime=async (env,options)=>(await import('../cogentia-mcp-standing-mission-runtime.js')).createMcpStandingMissionRuntime(env,options),
 createRouter=async options=>(await import('../host-capability-router.js')).createHostCapabilityRouter(options),
}={}){
 if(env.COGENTIA_SLEEP_EMBEDDINGS_ENABLED!=='1')return report('skipped','not_configured');
 const repo=env.COGENTIA_SLEEP_EMBEDDINGS_REPO||'*';
 const max_batches=Number(env.COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES||4);
 const batch_size=Number(env.COGENTIA_SLEEP_EMBEDDINGS_BATCH_SIZE||8);
 if(!/^(?:\*|[a-zA-Z0-9._-]{1,100})$/.test(repo)||!Number.isSafeInteger(max_batches)||max_batches<1||max_batches>16||
    !Number.isSafeInteger(batch_size)||batch_size<1||batch_size>CF_EMBEDDING_MAX_BATCH)
  return report('failed','invalid_embedding_configuration');
 if(!Number.isFinite(maxWallTimeMs)||maxWallTimeMs<MIN_TIME_MS)return report('deferred','wall_time_budget_exhausted');
 const cap=env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY==='1'?BACKFILL_TIME_MS:MAX_TIME_MS;
 const deadline=Date.now()+Math.min(cap,Math.floor(maxWallTimeMs));
 const resourceGate=()=>!isIdle()?'foreground_or_system_demand':!hasDisk()?'disk_headroom':null;
 const initial=resourceGate();
 if(initial)return report('deferred',initial);
 // A completed catch-up must not spend further standing host Steps
 // just to observe an empty eligible queue on the temporary fast timer.
 if(env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY==='1'){
  try{
   if(!await hasPending(repo,batch_size))
    return report('completed','eligible_corpus_complete',{repo,batch_size,stored:0,reused:0,neurons:0,complete_eligible:true,batches:[]});
  }catch{return report('failed','embedding_backlog_unavailable');}
 }

 if(env.COGENTIA_MCP_JHN_MUTATE!=='1'||!env.COGENTIA_MCP_JHN_TOKEN?.trim())
  return report('failed','sleep_embedding_service_identity_unconfigured');
 const auth=resolveCallerAuth(env,{view:'public',headers:{authorization:'Bearer '+env.COGENTIA_MCP_JHN_TOKEN},
  meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':STANDING_TRANSPORT_LABEL}});
 if(!isResolvedCallerAuth(auth)||auth.auth!=='jhn'||!auth.allowMutate||auth.actor!=='agent:jhn'||auth.principal_ref!=='principal:jhn'||auth.mandate_ref!==STANDING_TRANSPORT_LABEL)
  return report('failed','sleep_embedding_service_identity_refused');
 let runtime,router;
 try{
  runtime=await openRuntime(env,{embeddingBackgroundGate:resourceGate});
  if(!runtime?.enabled||typeof runtime.extras?.missionAuthorityResolver!=='function'||typeof runtime.extras?.resolveAdmittedRecipe!=='function')
   return report('failed','sleep_embedding_standing_runtime_unconfigured');
  router=await createRouter({env,cacheKey:'sleep-embedding',missionAuthorityResolver:runtime.extras.missionAuthorityResolver,
   resolveAdmittedRecipe:runtime.extras.resolveAdmittedRecipe});
  const timeout_ms=deadline-Date.now();
  if(timeout_ms<MIN_TIME_MS)return report('deferred','wall_time_budget_exhausted');
  const current=resourceGate();
  if(current)return report('deferred',current);
  const result=await router.invoke('host.process.run',{
   command:'cogentia-internal public-embedding-fill-v1 '+JSON.stringify({repo,max_batches,batch_size}),
   execution_mode:'normal',timeout_ms,
  },{auth,trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,mandate:auth.mandate_ref,
   target:'node:fracta2',provider:'unix-process'});
  const trace_id=result?.trace?.trace_id??null;
  if(result?.trace?.verification?.accounting_complete!==true)
   return report('failed','embedding_cop_accounting_unconfirmed',{trace_id});
  let progress;
  try{progress=JSON.parse(result.stdout);}catch{return report('failed','embedding_receipt_invalid',{trace_id});}
  if(!progress||typeof progress!=='object'||Array.isArray(progress)||result.output_truncated===true)
   return report('failed','embedding_receipt_invalid',{trace_id});
  // A typed early refusal or exception is not a successful progress receipt.
  // Preserve its actual code, without asserting zero work after an uncertain effect.
  if(result.upstream_tool==='cloudflare.public-embedding'&&result.ok===false&&progress.ok===false&&
     ['refused','uncertain'].includes(progress.outcome)&&earlyFailureCodes.has(progress.code)&&
     !Object.hasOwn(progress,'stored')&&!Object.hasOwn(progress,'batches'))
   return report('failed',progress.code,{trace_id,effect_outcome:progress.outcome,complete_eligible:false,
    diagnostic:safeDiagnostic(progress.diagnostic)});
  if(!Number.isSafeInteger(progress.stored)||progress.stored<0||!Array.isArray(progress.batches)||
     !progress.batches.every(b=>b&&typeof b==='object'&&!Array.isArray(b)))
   return report('failed','embedding_receipt_invalid',{trace_id});
  const extra={trace_id,repo,batch_size,stored:progress.stored,reused:progress.reused??0,
   prompt_tokens:progress.prompt_tokens??0,neurons:progress.neurons??0,
   complete_eligible:progress.complete_eligible===true,batches:progress.batches.map(b=>({
    ok:b.ok===true,stored:b.stored??0,attempt_ref:b.attempt_ref??null,
    reservation_id:b.accounting?.reservation_id??null,code:b.ok===true?null:safeCode(b.code??b.outcome),
    performance:safePerformance(b.performance),
   }))};
  // Never downgrade an exception to preemption, even if an earlier batch paused.
  if(progress.ok===false&&progress.outcome==='uncertain'&&earlyFailureCodes.has(progress.code))
   return report('failed',progress.code,{...extra,complete_eligible:false,effect_outcome:'uncertain',
    diagnostic:safeDiagnostic(progress.diagnostic)});
  const reason=progress.paused??progress.code;
  if(['foreground_or_system_demand','disk_headroom','foreground_headroom','deadline','daily_quota_exhausted'].includes(reason))
   return report('deferred',reason,extra);
  if(!result.ok||!progress.ok)return report('failed',safeCode(reason),extra);
  return report('completed',progress.complete_eligible?'eligible_corpus_complete':'bounded_increment',extra);
 }catch(e){
  const code=safeCode(e?.error_class??'sleep_embedding_runtime_unavailable');
  // A hard, unspent budget admission refusal is expected preemption.
  // Never downgrade an uncertain accounting outcome or provider failure.
  if(code==='budget_exhausted'&&!e?.canonical_accounting_error&&
     e?.trace?.authorization_id===null&&e?.trace?.provider_receipt==null)
   return report('deferred','standing_budget_exhausted',{trace_id:e.trace.trace_id??null,complete_eligible:false});
  return report('failed',code,{trace_id:e?.trace?.trace_id??null});
 }
 finally{try{await router?.stop();}finally{runtime?.close();}}
}
