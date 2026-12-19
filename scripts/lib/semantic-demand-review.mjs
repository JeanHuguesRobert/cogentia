/** Historical optional search work is reviewable, not proof of fulfilled demand.
 * Never expose query text in review output or derive provider authority. */
import {DatabaseSync} from 'node:sqlite';
import {statSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {continuationDatabasePath} from './continuation-sqlite-repository.mjs';
export const isPublicDaemonSemanticRequest=c=>c?.kind==='semantic-search'&&c.context?.view==='public'&&
 typeof c.requester?.command==='string'&&/\/scripts\/cogentia\.js daemon --host 127\.0\.0\.1 --port 8790$/.test(c.requester.command);
const sha=s=>createHash('sha256').update(s).digest('hex');
export function semanticDemandReason(c,{registryRoot,before}={}){
 if(!isPublicDaemonSemanticRequest(c)||c.status!=='active')return 'other_producer_or_status';
 if(c.context.mode==='semantic')return 'explicit_semantic_preserved';
 if(c.context.mode!=='hybrid')return 'other_mode';
 if(!Number.isFinite(Date.parse(before))||!Number.isFinite(Date.parse(c.created_at))||Date.parse(c.created_at)>=Date.parse(before))return 'outside_cohort';
 const x=c.context,p=x.embedding_profile;
 if(!p||p.provider!=='openai'||p.model_name!=='text-embedding-3-small'||p.dimensions!==1536||p.policy||
    typeof x.query!=='string'||sha(x.query.normalize('NFC').trim().replace(/\s+/g,' '))!==x.query_hash||
    c.subject?.repo!==x.repo||c.subject?.path!==''||
    c.expected_response?.format!=='json'||!same(c.expected_response.required,['query_embedding','model_name','dimensions'])||
    resolve(c.requester.registry||'.')!==join(registryRoot,'.cogentia.json'))return 'contract_mismatch';
 const r=c.return_contract;
 if(c.resolution||c.addressed_to||c.result_recipient||c.resumption_target||c.delegation||c.review_condition||
    c.required_capabilities?.length||x.parent_ref||x.parentRef||x.parent_packet_ref||
    !same(c.history?.map(h=>h.event),['emitted'])||
    (r&&(r.mode!=='continuation_result_slot'||r.route_source!=='subject_lineage'||r.result_recipient||r.lineage_ref||
     r.ownership_transferred||r.authority_transferred||r.delivery_confirmed||r.result_ref!==`continuation:${c.id}/resolution`||!same(r.subject_ref,c.subject))))return 'protected_contract';
 return null;
}
export function planSemanticDemandReview({registryRoot,before,dbPath=continuationDatabasePath(registryRoot),journalPath='/var/lib/cogentia/cop/john-root-v1.sqlite',resultDirs=[join(registryRoot,'.cogentia'),'/srv/cogentia/repos/cogentia/.cogentia','/var/lib/cogentia/.cogentia',process.env.COGENTIA_SEMANTIC_RESULTS_DIR].filter(Boolean),onlyId=null}={}){
 if(!Number.isFinite(Date.parse(before)))throw Error('semantic_review_before_required');
 if(!statSync(dbPath).isFile()||!statSync(journalPath).isFile())throw Error('required_store_unavailable');
 let db,journal;
 try{
  db=new DatabaseSync(dbPath,{readOnly:true,timeout:100});
  journal=new DatabaseSync(journalPath,{readOnly:true,timeout:100});
  journal.prepare('select count(*) from cop_events').get();
  const tables=new Set(db.prepare("select name from sqlite_master where type='table'").all().map(r=>r.name));
  const rows=db.prepare("select id,revision,body_json from primitive_continuations where kind='semantic-search' and status='active' and (? is null or id=?) order by id limit 501").all(onlyId,onlyId);
  if(rows.length>500)throw Error('semantic_review_row_limit');
  const counts={},candidates=[];
  for(const row of rows){
   const b=JSON.parse(row.body_json),c=b.original||b,id=row.id;
   if(c.id!==id||c.status!=='active')throw Error('continuation_identity_mismatch');
   let reason=semanticDemandReason(c,{registryRoot,before});
   if(!reason){
    if(row.revision!==0||['primitive_slots','cop_claim_epochs','cop_terminal_receipts','resolver_claims'].some(t=>tables.has(t)&&db.prepare('select 1 from '+t+' where continuation_id=? limit 1').get(id))||
      db.prepare('select source_ref,payload_json from primitive_sources where continuation_id=?').all(id).some(s=>!/^legacy-json:[^:]+:/.test(s.source_ref)||!s.source_ref.endsWith(':'+id+'.json')||!same(JSON.parse(s.payload_json),c))||
      db.prepare('select 1 from primitive_continuations where id<>? and instr(body_json,?)>0 limit 1').get(id,id)||
      journal.prepare('select 1 from cop_events where instr(envelope,?)>0 or instr(topic,?)>0 or instr(idem,?)>0 limit 1').get(id,id,id)||
      resultDirs.some(dir=>existsSync(join(dir,'semantic_search_result_'+id+'.json'))))reason='protected_work';
   }
   if(!reason){reason='optional_hybrid_candidate';candidates.push({id,revision:row.revision,request_hash:sha(row.body_json)});}
   counts[reason]=(counts[reason]||0)+1;
  }
  return {ok:true,active:rows.length,before,counts,candidates,may_execute:false};
 }finally{journal?.close();db?.close();}
}
