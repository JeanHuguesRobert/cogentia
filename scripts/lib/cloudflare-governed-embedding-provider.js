/**
 * #338: narrow Cloudflare Workers Free implementation for the EXISTING
 * createGovernedProviderSecretUse adapter. No generic Vault retrieval, no
 * caller-supplied URL, token, text or provider. A COP-authorized effect
 * obtains a public chunk only through trusted indexed content lookup and
 * persists its vector before returning a redacted receipt.
 *
 * The already-signed JHN standing mandate covers the general host.process.run
 * operation on node:fracta2. Cloudflare is a selected implementation of a
 * permitted task, not another capability, mandate, or autonomous entitlement.
 * Composition injects the existing independently verified host-process COP
 * admission/settlement and obtains a token only after an admitted effect.
 * This is a handler descriptor, NOT an authorization or scheduling service.
 */
import {createCloudflareNativePoolGate} from './cloudflare-native-pool.mjs';
import {storeEmbeddingsSafely} from './embedding-store-safety.js';

export const CF_FREE_EMBEDDING_PROVIDER = 'cloudflare_workers_free';
// Generic signed Fractanet host power, NOT a Cloudflare/embedding micro-capability.
export const HOST_PROCESS_RUN_CAPABILITY = 'host.process.run';
export const CF_EMBEDDING_MODEL = '@cf/google/embeddinggemma-2';
export const CF_EMBEDDING_DIMENSIONS = 768;
export const CF_EMBEDDING_POLICY = 'cloudflare-gemma2-public-search-v1';
// Opt-in bulk qualification: bound UTF-8 input including task prefixes.
// Keep the default fill size and explicit small recipe unchanged.
export const CF_EMBEDDING_MAX_BATCH = 128;
export const CF_EMBEDDING_MAX_INPUT_BYTES = 128000;
export const CF_EMBEDDING_DOCUMENT_PREFIX = 'title: none | text: ';
export const embeddingInputBytes = inputs => inputs.reduce((n,s)=>n+Buffer.byteLength(s,'utf8'),0);

const API='https://api.cloudflare.com/client/v4';
const accountPattern=/^[a-f0-9]{32}$/i;
const safeChunkId=n=>Number.isSafeInteger(n)&&n>0;
const safeHash=h=>typeof h==='string'&&/^[a-zA-Z0-9:_-]{8,128}$/.test(h);
const refuse=()=>({ok:false});

export function createCloudflareFreeEmbeddingProvider({
  vault,loadPublicChunks,persist,nativePoolForGrant,fetchImpl=fetch
}={}) {
  if(typeof vault?.withSecret!=='function'||typeof loadPublicChunks!=='function'||
     typeof persist!=='function'||typeof nativePoolForGrant!=='function'||typeof fetchImpl!=='function')
    throw new TypeError('cloudflare_trusted_provider_dependencies_required');
  const descriptor = {
    credential_ref:'jhn-vault:cloudflare_api_key',
    capability:HOST_PROCESS_RUN_CAPABILITY,
    async invoke({secret,input,grant}) {
      if(typeof secret!=='string'||!secret.trim()||!grant?.effect_authorization_id||
         !grant?.budget_reservation_id||grant?.capability!==HOST_PROCESS_RUN_CAPABILITY||
         grant?.target!=='node:fracta2'||grant?.execution_mode!=='normal'||
         String(grant.max_billable_usd)!=='0'||
         !Array.isArray(input?.chunk_refs)||
         input.chunk_refs.length<1||input.chunk_refs.length>8||
         input.chunk_refs.some(ref=>!safeChunkId(ref?.chunk_id)||!safeHash(ref?.content_hash)))
        return refuse();
      const pool=await nativePoolForGrant({grant,input});
      if(!pool)return refuse();
      const gate=createCloudflareNativePoolGate({...pool,attempt_ref:grant.effect_authorization_id,consumer:'embedding',fetchImpl});
      return gate.result(await runCloudflareEmbeddingBatch({
        vault:{withSecret:(ref,callback)=>ref==='jhn-vault:cloudflare_api_key'
          ?callback(secret):vault.withSecret(ref,callback)},
        loadPublicChunks,persist:rows=>persist(rows,{grant}),
        fetchImpl:gate.fetch,
        chunkRefs:input.chunk_refs,
      }));
    },
  };
  return Object.freeze(descriptor);
}

/** Bounded recipe executed inside an already admitted host process.
 * Does not issue authority, reserve COP steps or accept caller claims of authority.
 * The caller owns admission and settlement; this function owns provider work.
 */
export async function runCloudflareEmbeddingBatch({vault,loadPublicChunks,persist,fetchImpl=fetch,chunkRefs,bulk=false}={}) {
  if(typeof vault?.withSecret!=='function'||typeof loadPublicChunks!=='function'||typeof persist!=='function')throw new TypeError('cloudflare_recipe_dependencies_required');
  if(!Array.isArray(chunkRefs)||chunkRefs.length<1||chunkRefs.length>(bulk?CF_EMBEDDING_MAX_BATCH:8)||chunkRefs.some(ref=>!safeChunkId(ref?.chunk_id)||!safeHash(ref?.content_hash)))return refuse();
  const seen=new Set();
  for(const ref of chunkRefs) {
    if(seen.has(ref.chunk_id))return refuse();
    seen.add(ref.chunk_id);
  }
  // Source data comes exclusively from the local indexed public projection.
  const chunks=await loadPublicChunks(chunkRefs);
  if(!Array.isArray(chunks)||chunks.length!==chunkRefs.length)
    return refuse();
  let totalBytes=0,totalChars=0;
  for(let i=0;i<chunks.length;i++) {
    const expected=chunkRefs[i],chunk=chunks[i];
    if(chunk?.id!==expected.chunk_id||chunk.content_hash!==expected.content_hash||
       chunk.searchable_public!==1||chunk.incompatible_embedding_space===true||typeof chunk.text!=='string'||
       chunk.text.length<1||chunk.text.length>7000) return refuse();
    totalBytes+=Buffer.byteLength(CF_EMBEDDING_DOCUMENT_PREFIX+chunk.text,'utf8');
    totalChars+=chunk.text.length;
  }
  if(totalBytes>CF_EMBEDDING_MAX_INPUT_BYTES||(!bulk&&totalChars>24000))return refuse();
  const pending = chunks.filter(chunk=>chunk.existing_valid_embedding!==true);
  // Replays of valid same-hash vectors never contact Cloudflare.
  if(!pending.length)return {ok:true,stored:0,reused:chunks.length,usage:null};
  const response=await requestCloudflareSearchVectors({vault,fetchImpl,
    inputs:pending.map(c=>CF_EMBEDDING_DOCUMENT_PREFIX+c.text)});
  if(!response.ok)return response;
  const result=await persist(pending.map((chunk,i)=>({
    chunk_id:chunk.id,content_hash:chunk.content_hash,
    provider:'cloudflare',model_name:CF_EMBEDDING_MODEL,
    dimensions:CF_EMBEDDING_DIMENSIONS,embedding:response.vectors[i],
    embedding_policy_version:CF_EMBEDDING_POLICY,
  })));
  return {ok:result?.ok===true && result.stale===0 &&
    Number(result.stored||0)+Number(result.reused||0)===pending.length,
    stored:result?.stored??0,reused:(result?.reused??0)+chunks.length-pending.length,
    stale:result?.stale??0,usage:response.usage};
}

/** Shared transport for already admitted public search inputs. No authority
 * is created here; the native pool gate still controls the exact wire hash.
 */
export async function requestCloudflareSearchVectors({vault,inputs,fetchImpl=fetch}={}){
  if(typeof vault?.withSecret!=='function'||!Array.isArray(inputs)||!inputs.length||inputs.length>CF_EMBEDDING_MAX_BATCH||
     inputs.some(s=>typeof s!=='string'||!s.length||s.length>7100)||
     embeddingInputBytes(inputs)>CF_EMBEDDING_MAX_INPUT_BYTES)return refuse();
  // No credential material leaves the callback, process logs or result.
  return vault.withSecret('jhn-vault:cloudflare_api_key',async secret=>{
    if(typeof secret!=='string'||!secret.trim())return refuse();
    return vault.withSecret('jhn-vault:cloudflare_account_id',async accountId=>{
        if(!accountPattern.test(accountId))return refuse();
        const headers={Authorization:`Bearer ${secret}`,Accept:'application/json'};
        async function get(path) {
          const response=await fetchImpl(API+path,{method:'GET',headers,
            redirect:'error',signal:AbortSignal.timeout(12000)});
          if(!response.ok)return {ok:false};
          const body=await response.json().catch(()=>null);
          return {ok:body?.success===true,result:body?.result};
        }
        const [token,subscriptions,settings]=await Promise.all([
          get(`/accounts/${accountId}/tokens/verify`),
          get(`/accounts/${accountId}/subscriptions`),
          get(`/accounts/${accountId}/workers/account-settings`),
        ]);
        // Every call rechecks the actual account token and paid subscription
        // absence; no env boolean, token presence or cached status suffices.
        if(!token.ok||token.result?.status!=='active'||!subscriptions.ok||
           !Array.isArray(subscriptions.result)||subscriptions.result.length!==0||
           !settings.ok||!settings.result)return refuse();
        let response;
        try { response=await fetchImpl(
          `${API}/accounts/${accountId}/ai/run/${CF_EMBEDDING_MODEL}`,{
            method:'POST',headers:{...headers,'Content-Type':'application/json'},
            redirect:'error',signal:AbortSignal.timeout(25000),
            body:JSON.stringify({input:inputs}),
          });
        } catch (error) { return {ok:false,outcome:error?.code==='COP_NATIVE_POOL_EXHAUSTED'
          ?'daily_quota_exhausted':error?.code==='COP_NATIVE_POOL_REFUSED'?'refused':'uncertain'}; }
        if(!response.ok) {
          const body=await response.json().catch(()=>null);
          const codes=Array.isArray(body?.errors)?body.errors.map(e=>e?.code):[];
          const retry=response.headers?.get('Retry-After');
          const outcome=response.status===429
            ? codes.includes(3036)?'daily_quota_exhausted':codes.includes(3040)?'capacity_unavailable':'rate_limited'
            : response.status>=500?'uncertain':'refused';
          return {ok:false,outcome,...(/^\d{1,6}$/.test(retry||'')?{retry_after_seconds:Math.min(86400,Number(retry))}:{})};
        }
        const body=await response.json().catch(()=>null);
        const data=body?.success===true&&body.result?.model===CF_EMBEDDING_MODEL
          ?body.result.data:null;
        if(!Array.isArray(data)||data.length!==inputs.length)return refuse();
        const rows=[...data];
        if(rows.some(row=>Number.isInteger(row?.index))){
          if(!rows.every(row=>Number.isSafeInteger(row?.index)&&
              row.index>=0&&row.index<rows.length))return refuse();
          rows.sort((a,b)=>a.index-b.index);
          if(!rows.every((row,i)=>row.index===i))return refuse();
        }
        if(!rows.every(row=>Array.isArray(row.embedding)&&
            row.embedding.length===CF_EMBEDDING_DIMENSIONS&&
            row.embedding.every(n=>typeof n==='number'&&Number.isFinite(n))))
          return refuse();
        const usage=Object.fromEntries(Object.entries(body.result.usage||{}).filter(([key,value])=>
          ['prompt_tokens','total_tokens','neurons'].includes(key)&&Number.isFinite(value)&&value>=0));
        return {ok:true,vectors:rows.map(row=>row.embedding),usage};
    });
  });
}


/** Bind to the existing SQLite index; current source hashes are checkpoints. */
export function createSqliteCloudflareEmbeddingProjection(db) {
  if(typeof db?.prepare!=='function')throw new TypeError('sqlite_index_required');
  const chunk=db.prepare('SELECT id,content_hash,text,searchable_public FROM chunks WHERE id = ?');
  // Legacy rows with unknown policy are not equivalent to this recipe.
  return Object.freeze({
    async loadPublicChunks(refs) {
      // Resolve schema at each load: the first persistence may add the column.
      const hasPolicy=db.prepare('PRAGMA table_info(embeddings)').all().some(c=>c.name==='policy');
      const policyExpr=hasPolicy?'policy':'NULL';
      const existing=db.prepare(`SELECT 1 AS present FROM embeddings
        WHERE chunk_id = ? AND content_hash = ? AND provider = 'cloudflare'
          AND model_name = ? AND dimensions = ? AND ${policyExpr} = ? LIMIT 1`);
      const incompatible=db.prepare(`SELECT 1 AS present FROM embeddings
        WHERE provider='cloudflare' AND model_name=?
          AND (dimensions<>? OR ${policyExpr} IS NOT ?) LIMIT 1`);
      const conflict=Boolean(incompatible.get(CF_EMBEDDING_MODEL,CF_EMBEDDING_DIMENSIONS,CF_EMBEDDING_POLICY));
      return refs.map(ref=>{
        const row=chunk.get(ref.chunk_id);
        return row ? {...row,incompatible_embedding_space:conflict,existing_valid_embedding:Boolean(
          existing.get(row.id,row.content_hash,CF_EMBEDDING_MODEL,CF_EMBEDDING_DIMENSIONS,CF_EMBEDDING_POLICY))}:null;
      });
    },
    async persist(rows) {
      return {ok:true,...storeEmbeddingsSafely(db,rows)};
    },
  });
}
