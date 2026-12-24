/** Reconstructible public retrieval projection, not a second source of truth.
 * Same SQLite transaction as its generation witness. Ordinary writers need
 * no vector extension: triggers invalidate on changes to ranking inputs.
 * v0.1.9 float32 cosine is only a candidate selector. Return the reference
 * double-precision ordering after a conservative boundary check, or defer to
 * the exact scan. No provider dispatch, query persistence, or private access.
 */
import {createHash} from 'node:crypto';
import {validSearchVector,legacyQueryPolicy,searchExactSemanticSnapshot} from './exact-semantic-retrieval.js';

const VERSION='v0.1.9';
const FORMAT=1;
const EPOCH='semantic_vec_epoch';
const META='semantic_vec_projections';
const triggerSpecs=[
 ['embeddings','INSERT',''],
 ['embeddings','DELETE',''],
 ['embeddings','UPDATE',''],
 ['chunks','INSERT',''],
 ['chunks','DELETE',''],
 ['chunks','UPDATE OF id,repo,content_hash,searchable_public',
  ' WHEN OLD.id IS NOT NEW.id OR OLD.repo IS NOT NEW.repo OR OLD.content_hash IS NOT NEW.content_hash OR OLD.searchable_public IS NOT NEW.searchable_public'],
];
const triggers=triggerSpecs.map(([table,event,when])=>{
 const name='semantic_vec_invalidate_'+table+'_'+event.split(' ')[0].toLowerCase();
 return {name,sql:'CREATE TRIGGER '+name+' AFTER '+event+' ON '+table+when+
  ' BEGIN UPDATE '+EPOCH+' SET generation=generation+1 WHERE id=1; END'};
});
const ident=space=>JSON.stringify([space.provider,space.model_name,space.dimensions,space.policy]);
const tableName=space=>'semantic_vec_'+createHash('sha256').update(ident(space)).digest('hex').slice(0,32);
const fail=error=>({ok:false,error});
const hasTable=(db,name)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
const policyExpression=db=>db.prepare("PRAGMA table_info(embeddings)").all().some(c=>c.name==='policy')?'e.policy':'NULL';
const validDimensions=n=>Number.isSafeInteger(n)&&n>=1&&n<=2048;
function normalizedFloat32(v,dim){
 if(!validSearchVector(v,dim))throw Error('invalid_stored_or_query_vector');
 const norm=Math.sqrt(v.reduce((s,x)=>s+x*x,0));
 if(norm<1e-100||norm>1e100)throw Error('unqualified_numeric_range');
 const result=Float32Array.from(v,x=>x/norm);
 const norm32=result.reduce((s,x)=>s+x*x,0);
 if(!Number.isFinite(norm32)||Math.abs(norm32-1)>1e-6)throw Error('unqualified_float32_vector');
 return result;
}
function triggerWitness(db){
 const get=db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?");
 return triggers.every(t=>get.get(t.name)?.sql===t.sql);
}
function epoch(db){
 if(!hasTable(db,EPOCH)||!hasTable(db,META)||!triggerWitness(db))return null;
 const n=db.prepare('SELECT generation FROM '+EPOCH+' WHERE id=1').get()?.generation;
 return Number.isSafeInteger(n)?n:null;
}
function initialize(db){
 db.exec('CREATE TABLE IF NOT EXISTS '+EPOCH+'(id INTEGER PRIMARY KEY CHECK(id=1),generation INTEGER NOT NULL);'+
  'CREATE TABLE IF NOT EXISTS '+META+'(space_key TEXT PRIMARY KEY,table_name TEXT NOT NULL,generation INTEGER NOT NULL,format INTEGER NOT NULL,version TEXT NOT NULL,rows INTEGER NOT NULL,repo_counts TEXT NOT NULL,created_at TEXT NOT NULL);');
 db.exec('INSERT OR IGNORE INTO '+EPOCH+' VALUES(1,0)');
 if(!triggerWitness(db)){
  // A missing/replaced trigger is evidence of an untracked interval.
  db.exec('UPDATE '+EPOCH+' SET generation=generation+1 WHERE id=1');
  for(const t of triggers){db.exec('DROP TRIGGER IF EXISTS '+t.name);db.exec(t.sql)}
 }
}
function metadataCurrent(db,row,generation,space){
 return row&&row.generation===generation&&row.format===FORMAT&&row.version===VERSION&&
  row.space_key===ident(space)&&row.table_name===tableName(space)&&hasTable(db,row.table_name);
}
function scopeRows(row,repo){const counts=JSON.parse(row.repo_counts);return repo==='all'?row.rows:Number(Object.hasOwn(counts,repo)?counts[repo]:0)}
function spaces(db,dimensions=null){
 const policy=policyExpression(db);
 return db.prepare('SELECT e.provider,e.model_name,e.dimensions,'+policy+' AS policy,count(*) AS rows FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE e.content_hash=c.content_hash AND c.searchable_public=1'+
  (dimensions?' AND e.dimensions=?':'')+' GROUP BY e.provider,e.model_name,e.dimensions,'+policy+' ORDER BY 1,2,3,4').all(...(dimensions?[dimensions]:[]));
}
export function qualifiedVecStatus(db){
 try{
  const generation=epoch(db);
  if(generation===null)return {ok:false,status:'missing_or_unqualified',qualified_for_search:false,indexes:[]};
  const get=db.prepare('SELECT * FROM '+META+' WHERE space_key=?');
  const indexes=spaces(db).map(space=>{
   const row=get.get(ident(space));const current=metadataCurrent(db,row,generation,space)&&row.rows===space.rows;
   return {...space,table_name:tableName(space),row_count:row?.rows||0,generation:row?.generation??null,status:current?'ok':'stale_or_missing',created_at:row?.created_at||''};
  });
  const ready=indexes.length>0&&indexes.every(x=>x.status==='ok');
  return {ok:ready,status:ready?'ok':'stale_or_missing',generation,qualified_for_search:ready,indexes};
 }catch{return {ok:false,status:'unavailable',qualified_for_search:false,indexes:[]}}
}

export function rebuildQualifiedVec(db,{dimensions=null}={}){
 const version=db.prepare('SELECT vec_version() AS version').get()?.version;
 if(version!==VERSION)return fail('unqualified_sqlite_vec_version');
 if(dimensions!==null&&!validDimensions(dimensions))return fail('invalid_dimensions');
 db.exec('BEGIN IMMEDIATE');
 try{
  initialize(db);
  const generation=epoch(db);if(generation===null)throw Error('generation_witness_missing');
  const groups=spaces(db,dimensions);const rebuilt=[],unchanged=[],skipped=[];
  const get=db.prepare('SELECT * FROM '+META+' WHERE space_key=?');
  const put=db.prepare('INSERT OR REPLACE INTO '+META+' VALUES(?,?,?,?,?,?,?,?)');
  const policy=policyExpression(db);
  for(const space of groups){
   if(!validDimensions(space.dimensions)||!space.provider||!space.model_name){skipped.push({...space,error:'unsupported_space'});continue}
   const previous=get.get(ident(space));
   if(metadataCurrent(db,previous,generation,space)&&previous.rows===space.rows){unchanged.push({...space,table_name:previous.table_name,row_count:previous.rows});continue}
   const name=tableName(space);
   db.exec('DROP TABLE IF EXISTS '+name);
   db.exec('CREATE VIRTUAL TABLE '+name+' USING vec0(embedding float['+space.dimensions+'] distance_metric=cosine, repo text partition key)');
   const insert=db.prepare('INSERT INTO '+name+'(rowid,embedding,repo) VALUES(?,?,?)');
   const counts=Object.create(null);let n=0;
   for(const row of db.prepare('SELECT c.id,c.repo,e.embedding FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE e.provider=? AND e.model_name=? AND e.dimensions=? AND '+policy+' IS ? AND e.content_hash=c.content_hash AND c.searchable_public=1 ORDER BY c.id').iterate(space.provider,space.model_name,space.dimensions,space.policy)){
    insert.run(BigInt(row.id),normalizedFloat32(JSON.parse(row.embedding),space.dimensions),row.repo);
    counts[row.repo]=(counts[row.repo]||0)+1;n++;
   }
   if(n!==space.rows)throw Error('projection_coverage_mismatch');
   put.run(ident(space),name,generation,FORMAT,version,n,JSON.stringify(counts),new Date().toISOString());
   rebuilt.push({...space,table_name:name,row_count:n,source_rows:space.rows});
  }
  db.exec('COMMIT');
  return {ok:true,sqlite_vec_version:version,generation,qualified_for_search:groups.length>0&&!skipped.length,rebuilt,unchanged,skipped};
 }catch(error){db.exec('ROLLBACK');return {...fail('vec_rebuild_failed'),message:error.message}}
}

export function searchQualifiedVecSnapshot(db,queryVector,{provider,model_name,dimensions,policy=null,publicOnly=true,repo='all',limit=10}={}){
 if(!publicOnly)return fail('sqlite_vec_public_projection_only');
 if(!provider||!model_name||!validDimensions(dimensions)||!validSearchVector(queryVector,dimensions)||!Number.isSafeInteger(limit)||limit<1||limit>50)return fail('invalid_vec_search');
 db.exec('BEGIN');
 try{
  const generation=epoch(db);if(generation===null)return fail('sqlite_vec_missing_witness');
  if(db.prepare('SELECT vec_version() AS version').get()?.version!==VERSION)return fail('unqualified_sqlite_vec_version');
  // Do not infer identity or scope from vector length. The current snapshot's
  // groups must agree with the reference, including ambiguous policy refusal.
  const scope=repo==='all'?'':' AND c.repo=?';
  const expr=policyExpression(db);
  const args=[provider,model_name,dimensions,...(repo==='all'?[]:[repo])];
  const where='e.provider=? AND e.model_name=? AND e.dimensions=? AND e.content_hash=c.content_hash AND c.searchable_public=1'+scope;
  const groups=db.prepare('SELECT '+expr+' AS policy,count(*) AS n FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE '+where+' GROUP BY '+expr).all(...args);
  if(groups.length!==1)return fail('sqlite_vec_no_unique_space');
  const actualPolicy=groups[0].policy;
  if(actualPolicy!==null?policy!==actualPolicy:policy!==null&&policy!==legacyQueryPolicy({provider,model_name,dimensions}))return fail('query_embedding_policy_mismatch');
  const space={provider,model_name,dimensions,policy:actualPolicy};
  const row=db.prepare('SELECT * FROM '+META+' WHERE space_key=?').get(ident(space));
  if(!metadataCurrent(db,row,generation,space)||scopeRows(row,repo)!==groups[0].n)return fail('sqlite_vec_stale_or_missing');
  const examined=groups[0].n;
  const k=Math.min(examined,limit+64);
  const candidates=db.prepare('SELECT rowid,distance FROM '+row.table_name+' WHERE embedding MATCH ? AND k=?'+(repo==='all'?'':' AND repo=?')+' ORDER BY distance').all(normalizedFloat32(queryVector,dimensions),BigInt(k),...(repo==='all'?[]:[repo]));
  if(candidates.length!==k||new Set(candidates.map(x=>x.rowid)).size!==k||candidates.some((x,i)=>i>0&&x.distance<candidates[i-1].distance)||candidates.some(x=>!Number.isFinite(x.distance)||x.distance < -0.001||x.distance > 2.001))return fail('sqlite_vec_candidate_mismatch');
  const norm=Math.sqrt(queryVector.reduce((s,x)=>s+x*x,0));
  const select=db.prepare('SELECT c.id AS chunk_id,c.repo,c.path,c.title,c.heading_path,c.start_line,c.end_line,c.role,c.visibility,c.public_presence,c.github_url,c.content_hash,c.text,e.embedding FROM embeddings e JOIN chunks c ON c.id=e.chunk_id WHERE '+where+' AND '+expr+' IS ? AND c.id=?');
  const ranked=[];
  const errorBound=32*dimensions*2**-24;
  for(const candidate of candidates){
   const current=select.get(...args,actualPolicy,candidate.rowid);
   if(!current)return fail('sqlite_vec_source_changed');
   const v=JSON.parse(current.embedding);
   if(!validSearchVector(v,dimensions))return fail('invalid_stored_embedding_vector');
   let dot=0,n=0;
   for(let j=0;j<dimensions;j++){dot+=queryVector[j]*v[j];n+=v[j]*v[j]}
   const score=dot/(norm*Math.sqrt(n));if(!Number.isFinite(score))return fail('invalid_semantic_score');
   if(Math.abs(score-(1-candidate.distance))>errorBound)return fail('sqlite_vec_numeric_disagreement');
   const {embedding,...source}=current;
   ranked.push({...source,score:Math.max(-1,Math.min(1,score))});
  }
  ranked.sort((a,b)=>b.score-a.score||a.chunk_id-b.chunk_id);
  // Unit-normalized inputs, bounded dimensions, pinned float32 cosine.
  // 32*d*u is deliberately conservative relative to standard dot/norm
  // accumulation bounds (u=2^-24). If an unseen item could enter the exact
  // top-K, decline acceleration rather than approximate the answer.
  if(k<examined&&ranked[limit-1].score<=1-candidates.at(-1).distance+errorBound)return fail('sqlite_vec_uncertain_boundary');
  const eligible=db.prepare('SELECT count(*) AS n FROM chunks c WHERE c.searchable_public=1'+scope).get(...(repo==='all'?[]:[repo])).n;
  const index_hash=db.prepare("SELECT value FROM index_state WHERE key='index_hash'").get()?.value||'';
  return {ok:true,...space,index_hash,examined,eligible_chunks:eligible,coverage_complete:examined===eligible,rows:ranked.slice(0,limit),projection_generation:generation,candidates:k};
 }catch{return fail('sqlite_vec_search_failed')}finally{db.exec('ROLLBACK')}
}

// All local callers share this choice; the exact reference is never removed.
export function searchSemanticSnapshot(db,queryVector,args,{accelerate=true,requireVec=false}={}){
 const candidate=accelerate?searchQualifiedVecSnapshot(db,queryVector,args):fail('sqlite_vec_not_selected');
 if(candidate.ok)return {...candidate,retrieval_backend:'sqlite-vec'};
 if(requireVec)return candidate;
 const exact=searchExactSemanticSnapshot(db,queryVector,args);
 return exact.ok?{...exact,retrieval_backend:'exact-cosine',vec_fallback:candidate.error}:exact;
}
