/** #338: bounded public index batches through the existing standing host
 * and its shared Cloudflare native pool. No new authority or credential path.
 */
import {createHash} from 'node:crypto';
import {hostname,userInfo} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {createCloudflareNativePoolGate,cloudflareQuantity} from './cloudflare-native-pool.mjs';
import {createSqliteCloudflareEmbeddingProjection,runCloudflareEmbeddingBatch,CF_EMBEDDING_MODEL,CF_EMBEDDING_DIMENSIONS,CF_EMBEDDING_POLICY} from './cloudflare-governed-embedding-provider.js';

const PREFIX='cogentia-internal public-embedding-';
const VERSION=PREFIX+'v1 ';
const SOURCE='https://github.com/JeanHuguesRobert/cogentia/issues/338';
const fail=code=>({ok:false,outcome:'refused',code});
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
 openIndex=()=>new DatabaseSync('/var/lib/cogentia/.cogentia/index/corpus.sqlite',{timeout:5000}),
 fetchImpl=fetch}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||typeof getVault!=='function')
  throw TypeError('trusted_public_embedding_host_required');
 return async function resolveRecipe({command,capability,target,provider,executionMode,missionAuthority,callerAuth,packetRef,timeoutMs}={}){
  if(typeof command!=='string'||!command.startsWith(PREFIX))return null;
  const refs=parse(command);
  async function run(){
   if(!refs||capability!=='host.process.run'||target!=='node:fracta2'||provider!=='unix-process'||executionMode!=='normal'||
     packetRef!=null||!isResolvedCallerAuth(callerAuth)||callerAuth.auth!=='jhn'||callerAuth.actor!=='agent:jhn'||
     callerAuth.principal_ref!=='principal:jhn'||callerAuth.allowMutate!==true||
     missionAuthority?.canonical_cop!==true||typeof missionAuthority.beforeDispatch!=='function'||
     typeof missionAuthority.authority_id!=='string'||!/^v[1-9][0-9]*$/.test(missionAuthority.mandate_version||'')||
     !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)return fail('public_embedding_not_admitted');
   const deadline=AbortSignal.timeout(timeoutMs);
   const live=async()=>!deadline.aborted&&await missionAuthority.beforeDispatch()===true;
   if(!await live())return fail('standing_authority_changed');
   const db=openIndex();
   try{
    const projection=createSqliteCloudflareEmbeddingProjection(db);
    const chunks=await projection.loadPublicChunks(refs);
    if(chunks.some((c,i)=>!c||c.id!==refs[i].chunk_id||c.content_hash!==refs[i].content_hash||
      c.searchable_public!==1||c.incompatible_embedding_space||typeof c.text!=='string'||!c.text.length||c.text.length>7000)||
      chunks.reduce((n,c)=>n+c.text.length,0)>24000)return fail('public_embedding_source_invalid');
    const pending=chunks.filter(c=>!c.existing_valid_embedding);
    const profile={model:CF_EMBEDDING_MODEL,dimensions:CF_EMBEDDING_DIMENSIONS,policy:CF_EMBEDDING_POLICY};
    if(!pending.length)return {ok:true,stored:0,reused:chunks.length,usage:null,...profile};
    const wireHash=hash(JSON.stringify({input:pending.map(c=>'title: none | text: '+c.text)}));
    const attempt_ref='public-embedding-v1:'+hash({refs,profile});
    let vault;
    try{vault=await getVault();}catch{return fail('vault_unavailable');}
    const pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async input=>
      input.packet_ref===SOURCE&&input.attempt_ref===attempt_ref&&input.consumer==='embedding'&&
      input.request_hash===wireHash&&input.max_billable_usd==='0'&&await live()});
    if(!pool.ok)return {ok:false,outcome:pool.outcome??'refused',code:pool.code??pool.error};
    const gate=createCloudflareNativePoolGate({...pool.context,packet_ref:SOURCE,attempt_ref,consumer:'embedding',
      reserveQuantity:cloudflareQuantity(50),fetchImpl:async(url,opts)=>fetchImpl(url,{...opts,
        signal:AbortSignal.any([deadline,opts.signal].filter(Boolean))})});
    const result=gate.result(await runCloudflareEmbeddingBatch({...projection,chunkRefs:refs,vault,fetchImpl:gate.fetch}));
    const accounting=gate.accounting();
    return {...result,...profile,attempt_ref,accounting:accounting?.ok===true?
      {reservation_id:accounting.reservation_id,measurement:accounting.measurement}:accounting};
   }finally{db.close();}
  }
  return {async invoke(){
   let report;
   try{report=await run();}catch{report={ok:false,outcome:'uncertain',code:'public_embedding_runtime_error'};}
   const u=userInfo();
   return {ok:report.ok===true,upstream_tool:'cloudflare.public-embedding',exit_code:report.ok===true?0:1,
    signal:null,timeout:false,output_truncated:false,stdout:JSON.stringify(report)+'\n',stderr:'',
    identity:{user:u.username,uid:u.uid,gid:u.gid,hostname:hostname(),isolation:'in-process'},
    error:report.ok===true?null:report.code??report.outcome};
  }};
 };
}
