/** Read-only CALC-P2 projection; no judgment, settlement or publication. */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {extractFrontmatter,validateFrontmatter,loadFrontmatterSchema} from './frontmatter-validator.js';
import {normalizedDocumentRole,inferDocumentKind,classifyDocumentForFrontmatter} from './document-classifier.js';
import {continuationDatabasePath} from './continuation-sqlite-repository.mjs';
const sha=(raw,algorithm='sha256')=>createHash(algorithm).update(raw).digest('hex');
const incr=(o,k)=>{o[k]=(o[k]||0)+1};
const key=c=>JSON.stringify([c.subject?.repo,c.subject?.path]);
export function projectRoleVersions(group,digest){
 const current=group.filter(c=>c.context?.source_sha256===digest);
 return group.map(c=>{const pin=c.context?.source_sha256;const version=!pin?'no_pin':pin===digest?'same':'changed';
  return {id:c.id,version,disposition:version==='same'?'current_pinned':current.length?'successor_current_same_subject':version==='changed'?'stale_without_current_successor':'legacy_without_current_successor',may_execute:false};});
}
export function indexRoleHint(row,raw){
 // The current index stores sha1(raw).slice(0,12), NOT the continuation SHA256.
 if(!row)return 'absent';
 if(row.content_hash!==sha(raw,'sha1').slice(0,12))return 'stale_hash';
 return row.ignored?'ignored':row.searchable_public?'current_searchable':row.role==='unknown'||row.role_confidence==='weak'?'current_weak':'current_other';
}
function source(repo,rel){
 if(!repo||typeof rel!=='string'||!rel.endsWith('.md')||isAbsolute(rel)||rel.includes('\\')||rel.split('/').some(s=>!s||s==='.'||s==='..'))return null;
 try{const root=realpathSync(repo.path),file=realpathSync(resolve(root,rel)),inside=relative(root,file),s=statSync(file);
  if(!inside||inside==='..'||inside.startsWith('..'+sep)||isAbsolute(inside)||!s.isFile()||s.size>1000000)return null;
  return readFileSync(file,'utf8');}catch{return null;}
}
export function auditDocumentRoleDebt({ctx,dbPath=continuationDatabasePath(ctx.registryRoot),indexPath,maxRows=5000}={}){
 const started=performance.now();let db,index;const versions={},reconciliation={},classification={},indexHints={},families={},rules={},predictionRoles={};let bytes=0,unavailableSubjects=0,unavailableRequests=0;
 if(!Number.isInteger(maxRows)||maxRows<1||maxRows>10000)throw Error('invalid_review_limit');
 try{
  if(!statSync(dbPath).isFile())throw Error('continuation_store_unavailable');
  db=new DatabaseSync(dbPath,{readOnly:true,timeout:100});
  const rows=db.prepare("select id,status,body_json from primitive_continuations where kind='index.document_role_judgment' and status='active' order by id limit ?").all(maxRows+1);
  if(rows.length>maxRows)return {ok:false,status:'PARTIAL',code:'review_row_limit',limit:maxRows};
  const groups=new Map();for(const row of rows){const body=JSON.parse(row.body_json),c=body.original||body;
   if(c.id!==row.id||c.status!==row.status)throw Error('continuation_identity_mismatch');
   const k=key(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c);}
  let lookup=null;try{if(indexPath&&statSync(indexPath).isFile()){index=new DatabaseSync(indexPath,{readOnly:true,timeout:100});lookup=index.prepare('select role,role_source,role_confidence,content_hash,searchable_public,ignored from documents where repo=? and path=?');}}catch{/* optional index evidence */}
  const repos=new Map(ctx.repos.map(r=>[r.name,r])),schema=loadFrontmatterSchema();
  for(const group of groups.values()){
   const c=group[0],repo=repos.get(c.subject?.repo),rel=c.subject?.path,raw=source(repo,rel);
   if(raw===null){unavailableSubjects++;unavailableRequests+=group.length;continue;}
   bytes+=Buffer.byteLength(raw);const digest=sha(raw);for(const v of projectRoleVersions(group,digest)){incr(versions,v.version);incr(reconciliation,v.disposition);}
   const ix=lookup?.get(repo.name,rel),hint=lookup?indexRoleHint(ix,raw):'index_unavailable';incr(indexHints,hint);
   const fm=extractFrontmatter(raw),data=fm.data||{},fresh=hint.startsWith('current_')||hint==='ignored';
   const explicit=normalizedDocumentRole(data.document_role);
   const doc={repo:repo.name,rel,title:data.title||c.title,frontmatter:data,role:fresh?ix.role:'unknown',role_confidence:fresh?ix.role_confidence:'weak'};
   const kind=inferDocumentKind(doc),p=classifyDocumentForFrontmatter(doc);incr(rules,`${kind.rule}:${kind.confidence}`);
   const cls=explicit&&explicit!=='unknown'&&validateFrontmatter(data,schema,{strictRole:true}).valid?'explicit_role_valid':fm.attempted&&fm.error?'malformed_frontmatter':p.document_role&&p.document_role!=='unknown'&&p.confidence==='strong'?'strong_frontmatter_prediction':'no_strong_prediction';
   incr(classification,cls);if(cls==='strong_frontmatter_prediction')incr(predictionRoles,`${p.rule}:${p.document_role}`);
   // Only conventional structural families; never print titles or filenames.
   const seg=rel.split('/');const family=seg[0]==='projects'&&seg.length>3?`projects/*/${seg[2]}`:seg[0]==='projects'?'projects/*/(root)':seg.length>1?seg[0]:'(root)';
   incr(families,family);
  }
  return {ok:true,status:'completed',disposition:'review_candidates_only',may_execute:false,active:rows.length,subjects:groups.size,unavailable_subjects:unavailableSubjects,unavailable_requests:unavailableRequests,bytes_read:bytes,versions,reconciliation,classification,index_hash_hints:indexHints,rules,prediction_roles:predictionRoles,families,elapsed_ms:Math.round(performance.now()-started)};
 }finally{index?.close();db?.close();}
}
