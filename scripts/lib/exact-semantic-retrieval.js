/** FBF #338: correctness reference, independent of disposable projections.
 * Caller owns a read-only SQLite connection; one snapshot for selection,
 * provenance and ranking. No inference and no vector/index mutation.
 */
export function validSearchVector(vector,dimensions){
 if(!Number.isSafeInteger(dimensions)||dimensions<1||!Array.isArray(vector)||vector.length!==dimensions||
    !vector.every(x=>typeof x==='number'&&Number.isFinite(x)))return false;
 const norm=vector.reduce((sum,x)=>sum+x*x,0);
 return norm>0&&Number.isFinite(norm);
}
export function legacyQueryPolicy({provider,model_name,dimensions}){
 return provider+'/'+model_name+'/'+dimensions;
}
export function searchExactSemanticSnapshot(db,queryVector,{provider,model_name,dimensions,policy=null,publicOnly=true,repo='all',limit=10}={}){
 const fail=error=>({ok:false,error});
 if(!provider||!model_name)return fail('query_embedding_space_required');
 if(!validSearchVector(queryVector,dimensions))return fail('invalid_query_embedding_vector');
 if(!Number.isSafeInteger(limit)||limit<1||limit>50)return fail('invalid_search_limit');
 db.exec('BEGIN');
 try{
  const hasPolicy=db.prepare("PRAGMA table_info(embeddings)").all().some(c=>c.name==='policy');
  const policyExpr=hasPolicy?'e.policy':'NULL';
  const scope=(publicOnly?' AND c.searchable_public=1':'')+(repo!=='all'?' AND c.repo=?':'');
  const args=[provider,model_name,dimensions,...(repo!=='all'?[repo]:[])];
  const where="e.provider=? AND e.model_name=? AND e.dimensions=? AND e.content_hash=c.content_hash"+scope;
  // Validate the actual requested provider/model. Never infer a model from
  // vector length, and never label a legacy vector with known provenance.
  const spaces=db.prepare(`SELECT DISTINCT ${policyExpr} AS policy FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE ${where}`).all(...args);
  if(!spaces.length)return fail('no_compatible_embedding_space');
  if(spaces.length!==1)return fail('ambiguous_embedding_policy');
  const actualPolicy=spaces[0].policy;
  if(actualPolicy!==null?policy!==actualPolicy:policy!==null&&policy!==legacyQueryPolicy({provider,model_name,dimensions}))
   return fail('query_embedding_policy_mismatch');
  const queryNorm=Math.sqrt(queryVector.reduce((s,x)=>s+x*x,0));
  const top=[];
  let examined=0;
  const better=(a,b)=>b.score-a.score||a.chunk_id-b.chunk_id;
  const rows=db.prepare(`SELECT c.id AS chunk_id,c.repo,c.path,c.title,c.heading_path,c.start_line,c.end_line,
   c.role,c.visibility,c.public_presence,c.github_url,c.content_hash,c.text,e.embedding
   FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE ${where} AND ${policyExpr} IS ?`).iterate(...args,actualPolicy);
  for(const row of rows){
   let vector;try{vector=JSON.parse(row.embedding)}catch{return fail('invalid_stored_embedding_vector')}
   if(!validSearchVector(vector,dimensions))return fail('invalid_stored_embedding_vector');
   let dot=0,norm=0;
   for(let i=0;i<dimensions;i++){dot+=queryVector[i]*vector[i];norm+=vector[i]*vector[i]}
   const score=dot/(queryNorm*Math.sqrt(norm));
   if(!Number.isFinite(score))return fail('invalid_semantic_score');
   examined++;
   // Bounded top K; source metadata always comes from the current chunk.
   const {embedding,...source}=row;
   const candidate={...source,score:Math.max(-1,Math.min(1,score))};
   if(top.length<limit||better(candidate,top.at(-1))<0){top.push(candidate);top.sort(better);if(top.length>limit)top.pop()}
  }
  const state=db.prepare("SELECT value FROM index_state WHERE key='index_hash'").get();
  const total=db.prepare("SELECT count(*) n FROM chunks c WHERE 1=1"+scope).get(...(repo!=='all'?[repo]:[])).n;
  return {ok:true,provider,model_name,dimensions,policy:actualPolicy,index_hash:state?.value||'',examined,eligible_chunks:total,
   coverage_complete:examined===total,rows:top};
 }finally{db.exec('ROLLBACK')}
}
