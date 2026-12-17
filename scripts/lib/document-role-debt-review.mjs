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

// A historical index request is supersedable only as a request to classify the
// current source, not as evidence that its historical judgment was answered.
const BOUNDARY='index.document_role_judgment';
const HANDLER='handler:public-document-index-judgment/v1';
export const CANONICAL_ROLE_COP_JOURNAL='/var/lib/cogentia/cop/john-root-v1.sqlite';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unlinked=c=>{const r=c.return_contract;return !r||(r.mode==='continuation_result_slot'&&r.route_source==='subject_lineage'&&!r.result_recipient&&!r.lineage_ref&&!r.ownership_transferred&&!r.authority_transferred&&!r.delivery_confirmed&&r.result_ref===`continuation:${c.id}/resolution`&&same(r.subject_ref,c.subject));};
const producer=c=>c?.context?.boundary===BOUNDARY&&c.context.blocks_index===true&&typeof c.requester?.command==='string'&&/\/scripts\/cogentia\.js (?:index (?:update|rebuild)|corpus converge)(?: |$)/.test(c.requester.command)&&typeof c.requester.registry==='string';
export function roleSupersessionReason(old,next,digest){
 if(!old||!next||old.id===next.id||old.status!=='active'||next.status!=='active'||old.kind!==BOUNDARY||next.kind!==BOUNDARY||key(old)!==key(next))return 'identity_or_status';
 if(!/^[a-f0-9]{64}$/.test(digest)||next.context?.source_sha256!==digest||old.context?.source_sha256===digest)return 'version_mismatch';
 if(!producer(old)||!producer(next)||old.requester.registry!==next.requester.registry||old.question!==next.question||!same(old.expected_response,next.expected_response)||!old.expected_response)return 'producer_or_contract_mismatch';
 if(!unlinked(old)||!unlinked(next)||old.context.parent_continuation_ref||next.context.parent_continuation_ref||old.resolution||!Array.isArray(old.history)||old.history.length!==1||old.history[0].event!=='emitted')return 'historical_work_or_return';
 if(next.resumption_target?.kind!=='handler'||next.resumption_target.handler_ref!==HANDLER||(old.resumption_target&& !same(old.resumption_target,next.resumption_target)))return 'handler_mismatch';
 if(!Number.isFinite(Date.parse(old.created_at))||!(Date.parse(next.created_at)>Date.parse(old.created_at)))return 'chronology_mismatch';
 return null;
}
function journalHasRef(journal,id){return !!journal.prepare('select 1 from cop_events where instr(envelope,?)>0 or instr(topic,?)>0 or instr(idem,?)>0 limit 1').get(id,id,id);}
function localProtected(db,id){
 for(const table of ['primitive_slots','cop_claim_epochs','cop_terminal_receipts'])if(db.prepare(`select 1 from ${table} where continuation_id=? limit 1`).get(id))return true;
 const refs=db.prepare('select source_ref from primitive_sources where continuation_id=?').all(id);
 if(refs.some(r=>!/^legacy-json:[^:]+:/.test(r.source_ref)||!r.source_ref.endsWith(`:${id}.json`)))return true;
 // Supersession links in terminal audit history are provenance, not live
 // consumers. Ignore only the exact generated historical link, not any other
 // occurrence (including a result, dependency or return reference).
 const prefix=`CALC-P2 #242 / #336: historical index request superseded by continuation:${id}; current source sha256:`;
 for(const row of db.prepare('select status,body_json from primitive_continuations where id<>? and instr(body_json,?)>0').all(id,id)){
  const body=JSON.parse(row.body_json),c=body.original||body;
  if(row.status==='cancelled'&&typeof c.resolution?.reason==='string'&&c.resolution.reason.startsWith(prefix)){
   const reason=c.resolution.reason;delete c.resolution.reason;
   if(Array.isArray(c.history))for(const h of c.history)if(h.event==='cancelled'&&h.reason===reason)delete h.reason;
   if(!JSON.stringify(body).includes(id))continue;
  }
  return true;
 }
 return false;
}
export function obsoleteBoundaryReason(c){
 if(c?.status!=="active"||c.kind!==BOUNDARY||!producer(c))return "producer_or_status";
 if(!unlinked(c)||c.context.parent_continuation_ref||c.resolution||!Array.isArray(c.history)||c.history.length!==1||c.history[0].event!=="emitted")return "historical_work_or_return";
 if(c.resumption_target&&(c.resumption_target.kind!=="handler"||c.resumption_target.handler_ref!==HANDLER))return "handler_mismatch";
 return null;
}
export function planRoleSupersession({ctx,dbPath=continuationDatabasePath(ctx.registryRoot),journalPath=CANONICAL_ROLE_COP_JOURNAL,maxRows=5000,qualify=null}={}){
 let db,journal;const counts={},candidates=[];const bump=k=>incr(counts,k);
 try{
  if(!statSync(dbPath).isFile()||!statSync(journalPath).isFile())throw Error('required_store_unavailable');
  db=new DatabaseSync(dbPath,{readOnly:true,timeout:100});journal=new DatabaseSync(journalPath,{readOnly:true,timeout:100});
  // Fail closed on absent/incompatible journal, even if there are no candidates.
  journal.prepare('select count(*) n from cop_events').get();
  const rows=db.prepare("select id,status,revision,body_json from primitive_continuations where kind=? and status='active' order by id limit ?").all(BOUNDARY,maxRows+1);
  if(rows.length>maxRows)throw Error('review_row_limit');
  const groups=new Map(),repos=new Map(ctx.repos.map(r=>[r.name,r]));
  for(const row of rows){const b=JSON.parse(row.body_json),c=b.original||b;if(c.id!==row.id||c.status!==row.status)throw Error('continuation_identity_mismatch');const k=key(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push({c,revision:row.revision});}
  for(const group of groups.values()){
   const first=group[0].c,raw=source(repos.get(first.subject?.repo),first.subject?.path);if(raw===null){bump('source_unavailable');continue;}const digest=sha(raw);const current=group.filter(r=>r.c.context?.source_sha256===digest);
   const proof=qualify?.({repo:repos.get(first.subject?.repo),rel:first.subject?.path,raw,digest});
   for(const old of group){
    if(proof){const reason=obsoleteBoundaryReason(old.c);if(reason){bump(reason);continue;}
     if(old.revision!==0||localProtected(db,old.c.id)||journalHasRef(journal,old.c.id)){bump('protected_work');continue;}
     candidates.push({id:old.c.id,source_sha256:digest,revision:old.revision,proof});bump('boundary_absent_candidate');continue;}
    if(old.c.context?.source_sha256===digest)continue;if(current.length!==1){bump('no_unique_current_successor');continue;}
    const next=current[0],reason=roleSupersessionReason(old.c,next.c,digest);
    if(reason){bump(reason);continue;}if(old.revision!==0||localProtected(db,old.c.id)||journalHasRef(journal,old.c.id)){bump('protected_work');continue;}
    candidates.push({id:old.c.id,successor_id:next.c.id,source_sha256:digest,revision:old.revision,successor_revision:next.revision});bump('candidate');
   }
  }
  return {ok:true,active:rows.length,counts,candidates};
 }finally{journal?.close();db?.close();}
}
export function recheckRoleSupersession({ctx,candidate,old,next,dbPath=continuationDatabasePath(ctx.registryRoot),journalPath=CANONICAL_ROLE_COP_JOURNAL,qualify=null}){
 const repo=ctx.repos.find(r=>r.name===old.subject?.repo),raw=source(repo,old.subject?.path);if(raw===null||sha(raw)!==candidate.source_sha256)return false;
 if(candidate.proof){if(obsoleteBoundaryReason(old)||!same(candidate.proof,qualify?.({repo,rel:old.subject.path,raw,digest:candidate.source_sha256})))return false;}else if(roleSupersessionReason(old,next,candidate.source_sha256))return false;
 let db,journal;try{db=new DatabaseSync(dbPath,{readOnly:true,timeout:100});journal=new DatabaseSync(journalPath,{readOnly:true,timeout:100});
  const get=db.prepare('select status,revision from primitive_continuations where id=?');const a=get.get(old.id),b=next?get.get(next.id):null;
  return a?.status==='active'&&a.revision===candidate.revision&&(candidate.proof||(b?.status==='active'&&b.revision===candidate.successor_revision))&&!localProtected(db,old.id)&&!journalHasRef(journal,old.id);
 }finally{journal?.close();db?.close();}
}
