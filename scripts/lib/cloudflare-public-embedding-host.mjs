/** #338: bounded public index batches through the existing standing host
 * and its shared Cloudflare native pool. No new authority or credential path.
 */
import {createHash} from 'node:crypto';
import {hostname,userInfo} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {createCloudflareNativePoolGate,cloudflareQuantity} from './cloudflare-native-pool.mjs';
import {createSqliteCloudflareEmbeddingProjection,runCloudflareEmbeddingBatch,requestCloudflareSearchVectors,CF_EMBEDDING_MODEL,CF_EMBEDDING_DIMENSIONS,CF_EMBEDDING_POLICY,CF_EMBEDDING_MAX_BATCH,CF_EMBEDDING_MAX_INPUT_BYTES,CF_EMBEDDING_DOCUMENT_PREFIX,embeddingInputBytes} from './cloudflare-governed-embedding-provider.js';

import {queryEmbeddingHash,storeQueryEmbedding,normalizeEmbeddingQuery} from './query-embedding-cache.js';
import {validSearchVector} from './exact-semantic-retrieval.js';
import {searchSemanticSnapshot} from './qualified-semantic-vec.js';

const PREFIX='cogentia-internal public-embedding-';
const VERSION=PREFIX+'v1 ';
const FILL=PREFIX+'fill-v1 ';
const QUERY=PREFIX+'query-v1 ';
const SEARCH=PREFIX+'search-v1 ';
// Explicit disclosure by the authenticated Principal's agent, not a
// classifier, anonymous HTTP input, or implicit permission from a public view.
function parseSearch(command){
 if(!command.startsWith(SEARCH)||command.length>8192)return null;
 try{
  const a=JSON.parse(command.slice(SEARCH.length));
  if(!a||Object.keys(a).some(k=>!['query','disclosure','repo','limit'].includes(k))||
    a.disclosure!=='public' || typeof a.query!=='string'||a.query.length>2000||
    typeof a.repo!=='string'||!/^(?:all|[a-zA-Z0-9._-]{1,100})$/.test(a.repo)||
    !Number.isSafeInteger(a.limit)||a.limit<1||a.limit>20)return null;
  const query=normalizeEmbeddingQuery(a.query);
  return query?{query,repo:a.repo,limit:a.limit}:null;
 }catch{return null}
}
const QUERY_SOURCE='governed-public-query-v1';

export const PUBLIC_EMBEDDING_QUERY_FIXTURES=Object.freeze({
 'fractavolta-packets':'Comment FractaVolta applique-t-elle la commutation de paquets à l’énergie ?',
});
const PROFILE=Object.freeze({model:CF_EMBEDDING_MODEL,dimensions:CF_EMBEDDING_DIMENSIONS,policy:CF_EMBEDDING_POLICY});
const RESERVED_FOREGROUND_NEURONS=2000;
function parseFill(command){
 if(!command.startsWith(FILL)||command.length>300)return null;
 try{
  const args=JSON.parse(command.slice(FILL.length));
  if(!args||Object.keys(args).some(k=>!['repo','max_batches','batch_size'].includes(k))||typeof args.repo!=='string'||
    !/^(?:\*|[a-zA-Z0-9._-]{1,100})$/.test(args.repo)||!Number.isSafeInteger(args.max_batches)||
    args.max_batches<1||args.max_batches>16)return null;
  const batch_size=Object.hasOwn(args,'batch_size')?args.batch_size:8;
  if(!Number.isSafeInteger(batch_size)||batch_size<1||batch_size>CF_EMBEDDING_MAX_BATCH)return null;
  return {...args,batch_size};
 }catch{return null;}
}
export function selectPublicBatch(db,repo,batchSize){
 const hasPolicy=db.prepare("PRAGMA table_info(embeddings)").all().some(c=>c.name==='policy');
 const policyExpr=hasPolicy?'e.policy':'NULL';
 const rows=db.prepare(`SELECT c.id AS chunk_id,c.content_hash,length(c.text) AS chars,length(CAST(c.text AS BLOB)) AS bytes
    FROM chunks c WHERE c.searchable_public=1 AND (c.repo=? OR ?='*') AND length(c.text) BETWEEN 1 AND 7000
    AND NOT EXISTS(SELECT 1 FROM embeddings e WHERE e.chunk_id=c.id AND e.content_hash=c.content_hash
      AND e.provider='cloudflare' AND e.model_name=? AND e.dimensions=? AND ${policyExpr}=?)
    ORDER BY c.id LIMIT ?`).all(repo,repo,PROFILE.model,PROFILE.dimensions,PROFILE.policy,batchSize);
 let chars=0,bytes=0;
 const refs=[];
 for(const r of rows){
  const nextBytes=r.bytes+Buffer.byteLength(CF_EMBEDDING_DOCUMENT_PREFIX);
  if((batchSize<=8&&chars+r.chars>24000)||bytes+nextBytes>CF_EMBEDDING_MAX_INPUT_BYTES)break;
  chars+=r.chars;bytes+=nextBytes;refs.push({chunk_id:r.chunk_id,content_hash:r.content_hash});
 }
 return refs;
}
const SOURCE='https://github.com/JeanHuguesRobert/cogentia/issues/338';
const fail=code=>({ok:false,outcome:'refused',code});
// Bounded diagnostics: never emit exception messages, stack, input or secrets.
const failureCodes=new Set(['ERR_SQLITE_ERROR','SQLITE_BUSY','SQLITE_LOCKED','SQLITE_READONLY',
 'SQLITE_FULL','SQLITE_CORRUPT','SQLITE_IOERR','SQLITE_CONSTRAINT','ENOSPC','EACCES','ENOENT',
 'ABORT_ERR','ETIMEDOUT','ECONNRESET','ERR_INVALID_ARG_TYPE']);
const exceptionKinds=new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','AbortError','TimeoutError']);
function runtimeFailure(error,state){
 const {progress,phase}=state;
 const {paused,complete_eligible,...completed}=progress??{};
 return {...completed,ok:false,outcome:'uncertain',code:'public_embedding_runtime_error',
  diagnostic:{phase,exception_kind:exceptionKinds.has(error?.name)?error.name:'unknown',
   ...(failureCodes.has(error?.code)?{error_code:error.code}:{}),
   ...(Number.isSafeInteger(error?.errcode)&&error.errcode>=0&&error.errcode<=65535?{sqlite_errcode:error.errcode}:{})}};
}

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const publicEmbeddingRecipeCommand=refs=>VERSION+JSON.stringify(refs);
function parse(command){
 if(!command.startsWith(VERSION)||command.length>2048)return null;
 try{
  const refs=JSON.parse(command.slice(VERSION.length));
  if(!Array.isArray(refs)||!refs.length||refs.length>8||refs.some(r=>
    !r||Object.keys(r).length!==2||!Number.isSafeInteger(r.chunk_id)||r.chunk_id<=0||
    typeof r.content_hash!=='string'||!/^[a-zA-Z0-9:_-]{8,128}$/.test(r.content_hash))||
    new Set(refs.map(r=>r.chunk_id)).size!==refs.length)return null;
  return refs.map(r=>({chunk_id:r.chunk_id,content_hash:r.content_hash})).sort((a,b)=>a.chunk_id-b.chunk_id);
 }catch{return null;}
}
export function createCloudflarePublicEmbeddingHost({store,verifyIssuer,getVault,
 openIndex=({allowExtension=false}={})=>new DatabaseSync('/var/lib/cogentia/.cogentia/index/corpus.sqlite',{timeout:5000,allowExtension}),
 fetchImpl=fetch,backgroundGate=()=>null}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||typeof getVault!=='function')
  throw TypeError('trusted_public_embedding_host_required');
 return async function resolveRecipe({command,capability,target,provider,executionMode,missionAuthority,callerAuth,packetRef,timeoutMs}={}){
  if(typeof command!=='string'||!command.startsWith(PREFIX))return null;
  const refs=parse(command);
  const fill=parseFill(command);
  const queryId=command.startsWith(QUERY)?command.slice(QUERY.length):null;
  const search=parseSearch(command);
  const query=search?.query??(queryId&&Object.hasOwn(PUBLIC_EMBEDDING_QUERY_FIXTURES,queryId)?PUBLIC_EMBEDDING_QUERY_FIXTURES[queryId]:null);
  async function run(state){
   if((!refs&&!fill&&!query)||capability!=='host.process.run'||target!=='node:fracta2'||provider!=='unix-process'||executionMode!=='normal'||
     packetRef!=null||!isResolvedCallerAuth(callerAuth)||callerAuth.auth!=='jhn'||callerAuth.actor!=='agent:jhn'||
     callerAuth.principal_ref!=='principal:jhn'||callerAuth.allowMutate!==true||
     missionAuthority?.canonical_cop!==true||typeof missionAuthority.beforeDispatch!=='function'||
     typeof missionAuthority.authority_id!=='string'||!/^v[1-9][0-9]*$/.test(missionAuthority.mandate_version||'')||
     !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)return fail('public_embedding_not_admitted');
   const deadline=AbortSignal.timeout(timeoutMs);
   const start=performance.now();
   const live=async()=>!deadline.aborted&&await missionAuthority.beforeDispatch()===true;
   if(!await live())return fail('standing_authority_changed');
   state.phase='index_open';
   const db=openIndex({allowExtension:Boolean(search)});
   try{
    state.phase='projection_open';
    const profile=PROFILE;
    const projection=createSqliteCloudflareEmbeddingProjection(db);
    let vault;
    async function withPool({wireHash,attempt_ref,foreground=false},work){
      if(!await live())return fail('standing_authority_changed');
      try{vault??=await getVault();}catch{return fail('vault_unavailable');}
      const pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async input=>
        input.packet_ref===SOURCE&&input.attempt_ref===attempt_ref&&input.consumer==='embedding'&&
        input.request_hash===wireHash&&input.max_billable_usd==='0'&&await live()});
      if(!pool.ok)return {ok:false,outcome:pool.outcome??'refused',code:pool.code??pool.error};
      // Check foreground headroom only after acquiring the shared provider
      // slot; an active Judgment may temporarily reserve the entire balance.
      const gate=createCloudflareNativePoolGate({...pool.context,packet_ref:SOURCE,attempt_ref,consumer:'embedding',
        reserveQuantity:cloudflareQuantity(50),minRemaining:foreground?0:RESERVED_FOREGROUND_NEURONS*10000,
        signal:deadline,fetchImpl});
      const result=gate.result(await work(gate));
      const accounting=gate.accounting();
      return {...result,...profile,attempt_ref,accounting:accounting?.ok===true?
        {...(accounting.observation_id?{observation_id:accounting.observation_id}:{reservation_id:accounting.reservation_id}),measurement:accounting.measurement}:accounting};
    }
    // Per-lot process CPU (excludes ssh-keygen child CPU), elapsed wall
    // and synchronous SQL persistence. No credentials or input text.
    const clock=()=>({t:performance.now(),cpu:process.cpuUsage()});
    const elapsed=started=>{const u=process.cpuUsage(started.cpu);return {
      wall_ms:Math.round(performance.now()-started.t),node_cpu_ms:(u.user+u.system)/1000};};
    async function batch(refs,bulk=false,metrics={}){
      state.phase='source_load';
      const loaded=clock();
      const chunks=await projection.loadPublicChunks(refs);
      metrics.source_load=elapsed(loaded);
      if(chunks.some((c,i)=>!c||c.id!==refs[i].chunk_id||c.content_hash!==refs[i].content_hash||
        c.searchable_public!==1||c.incompatible_embedding_space||typeof c.text!=='string'||!c.text.length||c.text.length>7000)||
        (!bulk&&chunks.reduce((n,c)=>n+c.text.length,0)>24000)||
        embeddingInputBytes(chunks.map(c=>CF_EMBEDDING_DOCUMENT_PREFIX+c.text))>CF_EMBEDDING_MAX_INPUT_BYTES)return fail('public_embedding_source_invalid');
      const pending=chunks.filter(c=>!c.existing_valid_embedding);
      if(!pending.length)return {ok:true,stored:0,reused:chunks.length,usage:null,...profile};
      const wireHash=hash(JSON.stringify({input:pending.map(c=>CF_EMBEDDING_DOCUMENT_PREFIX+c.text)}));
      const attempt_ref='public-embedding-v1:'+hash({refs,profile});
      state.phase='pool_resolution';
      const admitted=clock();
      const result=await withPool({wireHash,attempt_ref},async gate=>{
        state.phase='provider_batch';
        metrics.pool_resolution=elapsed(admitted);
        return runCloudflareEmbeddingBatch({...projection,chunkRefs:refs,bulk,vault,fetchImpl:gate.fetch,
          persist:async rows=>{state.phase='persistence';const started=clock();try{return await projection.persist(rows);}
            finally{metrics.persistence=elapsed(started);}}});
      });
      return result;
    }
    if(query){
      state.phase='query';
      const query_hash=queryEmbeddingHash(query);
      // Do not mistake a generic externally imported query vector for
      // evidence of this provider-specific transport.
      const hasCache=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='query_embeddings'").get();
      const existing=hasCache&&db.prepare("SELECT embedding,source FROM query_embeddings WHERE query_hash=? AND provider='cloudflare' AND model_name=? AND dimensions=? AND policy=?")
        .get(query_hash,profile.model,profile.dimensions,profile.policy);
      let vecLoaded=false;
      if(search&&db.prepare("SELECT 1 FROM sqlite_master WHERE name='semantic_vec_projections' AND type='table'").get()){
        try{(await import('sqlite-vec')).load(db);vecLoaded=true;}catch{}
      }
      const rank=vector=>{
        if(!search)return {ok:true};
        const selected=searchSemanticSnapshot(db,vector,{provider:'cloudflare',model_name:profile.model,dimensions:profile.dimensions,
          policy:profile.policy,repo:search.repo,publicOnly:true,limit:search.limit},{accelerate:vecLoaded});
        if(!selected.ok)return fail(selected.error);
        const {rows,...evidence}=selected;
        return {...evidence,repo:search.repo,results:rows.map(({chunk_id,text,...row})=>({
          ...row,id:row.repo+':'+row.path+'#L'+row.start_line+'-L'+row.end_line,
          fragment_id:row.repo+':'+row.path+'#L'+row.start_line+'-L'+row.end_line+'#fragment:'+row.content_hash,
          github_url:row.github_url?row.github_url+'#L'+row.start_line+'-L'+row.end_line:'',
          snippet:text.slice(0,240)
        }))};
      };
      if(existing&&[QUERY_SOURCE,'public-reality-test-338'].includes(existing.source)){
        let vector;try{vector=JSON.parse(existing.embedding)}catch{}
        if(validSearchVector(vector,profile.dimensions)){
          if(!await live())return fail('standing_authority_changed');
          return {...rank(vector),cached:true,reused:1,usage:null,...(!search?{query_id:queryId}:{}),query_hash,...profile};
        }
      }
      // Avoid paying for a query with no matching public corpus.
      if(search&&!db.prepare(`SELECT 1 FROM chunks c JOIN embeddings e ON e.chunk_id=c.id AND e.content_hash=c.content_hash
         WHERE c.searchable_public=1 AND (?='all' OR c.repo=?) AND e.provider='cloudflare' AND e.model_name=? AND e.dimensions=? AND e.policy=? LIMIT 1`)
          .get(search.repo,search.repo,profile.model,profile.dimensions,profile.policy))return fail('no_compatible_embedding_space');
      const inputs=['task: search result | query: '+query];
      const wireHash=hash(JSON.stringify({input:inputs}));
      const attempt_ref='public-embedding-query-v1:'+hash({query_hash,profile});
      return await withPool({wireHash,attempt_ref,foreground:true},async gate=>{
        const response=await requestCloudflareSearchVectors({vault,inputs,fetchImpl:gate.fetch});
        if(!response.ok)return response;
        const vector=response.vectors[0];
        if(!validSearchVector(vector,profile.dimensions))return fail('invalid_query_embedding_vector');
        if(!await live())return fail('standing_authority_changed');
        storeQueryEmbedding(db,{query,provider:'cloudflare',model_name:profile.model,dimensions:profile.dimensions,
          policy:profile.policy,embedding:vector,source:QUERY_SOURCE});
        return {...rank(vector),cached:true,reused:0,usage:response.usage,...(!search?{query_id:queryId}:{}),query_hash};
      });
    }
    if(fill){
      const progress={ok:true,repo:fill.repo,batch_size:fill.batch_size,stored:0,reused:0,batches:[],neurons:0,prompt_tokens:0,...profile};
      state.progress=progress;
      for(let i=0;i<fill.max_batches;i++){
        state.phase='batch_gate';
        if(deadline.aborted||performance.now()-start>timeoutMs-12000){progress.paused='deadline';break;}
        const blocked=backgroundGate();
        if(blocked){progress.paused=blocked;break;}
        state.phase='selection';
        const selected=clock();
        const next=selectPublicBatch(db,fill.repo,fill.batch_size);
        const metrics={selection:elapsed(selected)};
        if(!next.length){progress.complete_eligible=true;break;}
        const started=clock();
        const result=await batch(next,fill.batch_size>8,metrics);
        metrics.batch=elapsed(started);
        progress.batches.push({refs:next,...result,performance:metrics});
        if(!result.ok){progress.ok=false;progress.paused=result.code??result.outcome??'batch_failed';break;}
        progress.stored+=result.stored??0;progress.reused+=result.reused??0;
        progress.neurons+=result.usage?.neurons??0;progress.prompt_tokens+=result.usage?.prompt_tokens??0;
        if(!result.stored){progress.paused='no_progress';break;}
      }
      return progress;
    }
    return await batch(refs);
   }finally{db.close();}
  }
  return {async invoke(){
   let report;
   const state={phase:'admission'};
   try{report=await run(state);}catch(error){report=runtimeFailure(error,state);}
   const u=userInfo();
   return {ok:report.ok===true,upstream_tool:'cloudflare.public-embedding',exit_code:report.ok===true?0:1,
    signal:null,timeout:false,output_truncated:false,stdout:JSON.stringify(report)+'\n',stderr:'',
    identity:{user:u.username,uid:u.uid,gid:u.gid,hostname:hostname(),isolation:'in-process'},
    error:report.ok===true?null:report.code??report.outcome};
  }};
 };
}
