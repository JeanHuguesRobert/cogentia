/** Situated, read-only projection of commissioned COP work. No new persistence.
 * Caller must already have authority to observe the supplied stores. */
import { createHash } from 'node:crypto';
import { projectPacketWorkAssignment } from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {projectPacketCoordination,isClaimExpired} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {continuationContextFromRecords} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import { createEventSourcedExecutionBudgetLedger } from '../../../inseme/packages/cop-core/src/execution-budget.js';
import { openExistingJohnCopStore } from './john-cop-existing-store.js';

const schema='cogentia.nasa.work/v1';
const pilot='cogentia.mcp-tasks-cop-pilot/v1';
const packetPattern=/^packet:pkt-mcp-[0-9a-f-]{36}$/;
const issuePattern=/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9][0-9]*$/;
const budgetPattern=/^budget:[A-Za-z0-9:._-]+$/;
const text=(x,n=240)=>typeof x==='string'?x.slice(0,n):null;
const steps=x=>Number.isSafeInteger(x?.max_steps)&&x.max_steps>=0?x.max_steps:null;
const hash=x=>'sha256:'+createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eventRef=e=>e?{seq:e.topic?.seq??null,id:e.event_id??e.id??null}:null;
const workCreated=e=>e.payload?.profile===pilot&&e.payload?.phase==='created'
  &&e.payload?.access_context?.schema==='cogentia.work-commissioning/v1'
  &&packetPattern.test(e.topic?.id||'');

// Use immutable in-memory topic slices and verify that the audited head still
// describes that slice. A concurrent append is an observable change, not corruption.
function source(store) {
  if(!store)return null;
  const byTopic=new Map();
  for(const e of store.replay()){
    const id=e.topic?.id;if(!id)continue;
    if(!byTopic.has(id))byTopic.set(id,[]);
    byTopic.get(id).push(e);
  }
  for(const es of byTopic.values())es.sort((a,b)=>a.topic.seq-b.topic.seq);
  const listTopic=id=>byTopic.get(id)||[];
  const continuationTopicsByPacket=new Map();
  for(const [id,rows] of byTopic){
    if(!id.startsWith('continuation:'))continue;
    for(const e of rows){
      const c=e.payload?.profile==='cop/continuation'?e.payload.continuation:null;
      if(!c||id!=='continuation:'+c.continuation_id||typeof c.packet_ref!=='string')continue;
      if(!continuationTopicsByPacket.has(c.packet_ref))continuationTopicsByPacket.set(c.packet_ref,new Set());
      continuationTopicsByPacket.get(c.packet_ref).add(id);
    }
  }
  const proofs=new Map();
  return {listTopic,append:()=>({ok:false,error:'read_only'}),topics:byTopic,continuationTopicsByPacket,
    audit(id){
      if(proofs.has(id))return proofs.get(id);
      const es=listTopic(id);let p;
      try {
        if(!es.length)p={status:'missing',events:0,head:null};
        else{
          const a=store.auditTopicCommitment(id);
          const same=a.events===es.length&&es.at(-1).topic.seq===a.events;
          p={status:!same?'changed_during_read':a.ok?'verified':'unverified',
            events:es.length,head:same&&a.ok?a.head:null};
        }
      }catch{p={status:'unavailable',events:es.length,head:null}}
      proofs.set(id,p);return p;
    }
  };
}
// Only admitted finish judgments and narrow receipt identifiers, never raw
// provider output, input arguments, arbitrary result properties or credentials.
const traceRef=v=>typeof v==='string'&&/^hct_[0-9a-f-]{36}$/.test(v)?v:null;
function resultDetail(rows,latest,request,contract,packetProof,assignment,topic){
  if(packetProof.status!=='verified'||!['public','restricted'].includes(contract?.delivery?.visibility))return null;
  const outcome=latest?.payload?.result,turn=outcome?.turn;
  const summary=latest?.payload?.phase==='completed'&&outcome?.packet_ref===topic.slice(7)&&
    outcome?.postcondition_status==='agent_assessed'&&turn?.kind==='finish'&&
    ['completed','blocked'].includes(turn.status)&&turn.status===outcome.packet_status&&
    typeof turn.summary==='string'&&turn.summary.trim()?text(turn.summary,2048):null;
  const receipts=rows.filter(e=>e.payload?.profile===pilot&&e.payload?.phase==='input_required')
    .map(e=>{const c=e.payload.checkpoint,r=c?.result,t=r?.trace,p=t?.provider_receipt;
      if(c?.packet_ref!==topic.slice(7)||c?.turn?.kind!=='act'||
        t?.verification?.cop_spend?.packet_ref!==topic.slice(7)||
        t?.verification?.cop_spend?.accounting_complete!==true||!traceRef(t?.trace_id)||
        p?.trace_id!==t.trace_id||!/^sha256:[0-9a-f]{64}$/.test(p?.receipt_hash||''))return null;
      return {event_ref:eventRef(e),trace_ref:t.trace_id,receipt_hash:p.receipt_hash,
        capability:text(c.capability||t.capability,80),status:r.ok===true?'success':'failed'};
    }).filter(Boolean).slice(-8);
  return {completion_criteria:text(request?.completion,2048),
    judgment:summary?{summary,author_ref:assignment.ok?assignment.responsible_agent_ref:null,
      event_ref:eventRef(latest),status:turn.status}:null,
    receipts,deliverable_manifest_status:'not_recorded'};
}
// A claim is coordination evidence, never a proof of live handler presence.
function observeCoordination(local,root,packetRef,packetProof,now){
  const topic='packet-coordination:'+packetRef;
  const base={active_claim:null,handler_presence:'unknown'};
  if(packetProof.status!=='verified')return {...base,status:'unverified_packet'};
  const views=[['work',local],['root',root]].filter(([,s])=>s?.listTopic(topic).length);
  if(!views.length)return {...base,status:'not_observed',coverage:'available_local_stores_only'};
  const evidence=views.map(([name,s])=>({source:name,proof:s.audit(topic)}));
  if(evidence.some(x=>x.proof.status!=='verified'))return {...base,status:'unverified',evidence};
  // Separate stores cannot silently be treated as one authoritative history.
  const histories=views.map(([,s])=>s.listTopic(topic).map(e=>e.payload?.packet_coordination_event));
  if(histories.some(h=>h.some(e=>!e||e.packet_ref!==packetRef)))
    return {...base,status:'unverified',evidence};
  if(histories.length>1&&histories.some(h=>hash(h)!==hash(histories[0])))
    return {...base,status:'conflicting_sources',evidence};
  try{
    const history=histories[0],projection=projectPacketCoordination(history);
    const claim=projection.active_claim;
    const latestGrant=history.findLast(e=>['PACKET_CLAIM_GRANTED','PACKET_RECLAIMED'].includes(e.type)
      &&e.claim?.epoch===projection.last_epoch)?.claim;
    const terminal=!claim&&latestGrant?history.findLast(e=>
      ['PACKET_CLAIM_RELEASED','PACKET_CLAIM_COMPLETED','PACKET_CLAIM_EXPIRED'].includes(e.type)
      &&e.claim?.epoch===latestGrant.epoch&&e.claim?.claim_id===latestGrant.claim_id):null;
    const last=claim||terminal?.claim||null;
    const c=last?{claim_id:last.claim_id,handler_ref:last.handler_ref,scope:last.scope,mode:last.mode,epoch:last.epoch,
      acquired_at:last.acquired_at,expires_at:last.expires_at}:null;
    const terminalStatus={'PACKET_CLAIM_RELEASED':'released','PACKET_CLAIM_COMPLETED':'completed',
      'PACKET_CLAIM_EXPIRED':'expired'};
    return {...base,status:claim?(isClaimExpired(claim,now)?'expired':'active'):
      terminalStatus[terminal?.type]||'no_current_claim',
      active_claim:claim&&!isClaimExpired(claim,now)?c:null,last_claim:c,evidence,
      generation:projection.generation};
  }catch{return {...base,status:'unverified',evidence};}
}
// Only exact recorded packet references qualify. A declared binding is not
// evidence of actual runtime dispatch or continued handler presence.
function observeBindingDeclarations(local,root,packetRef,packetProof){
  const base={status:'not_observed',coverage:'available_local_stores_only',items:[],handler_presence:'unknown'};
  if(packetProof.status!=='verified')return {...base,status:'unverified_packet'};
  const sources=[['work',local],['root',root]].filter(([,s])=>s);
  const topics=new Set(sources.flatMap(([,s])=>[...(s.continuationTopicsByPacket.get(packetRef)||[])]));
  const items=[];
  for(const topic of topics){
    const views=sources.filter(([,s])=>s.listTopic(topic).length);
    const evidence=views.map(([name,s])=>({source:name,proof:s.audit(topic)}));
    const histories=views.map(([,s])=>s.listTopic(topic));
    if(evidence.some(x=>x.proof.status!=='verified')){
      items.push({continuation_ref:topic,status:'unverified',evidence});continue;
    }
    if(histories.length>1&&histories.some(h=>hash(h)!==hash(histories[0]))){
      items.push({continuation_ref:topic,status:'conflicting_sources',evidence});continue;
    }
    const rows=histories[0],id=topic.slice('continuation:'.length);
    const declared=rows.filter(e=>e.payload?.profile==='cop/continuation');
    try{
      const ctx=continuationContextFromRecords(declared,rows);
      const c=Object.hasOwn(ctx.continuations,id)?ctx.continuations[id]:null;
      if(!c||c.packet_ref!==packetRef){
        items.push({continuation_ref:topic,status:'unverified',evidence});continue;
      }
      items.push({continuation_ref:topic,status:typeof c.execution_binding_ref==='string'&&c.execution_binding_ref.trim()?'declared':'not_recorded',
        execution_binding_ref:text(c.execution_binding_ref,240),attempt_id:text(c.attempt_id,160),
        continuation_lifecycle:text(c.lifecycle,40),provider:text(c.provider,80),channel:text(c.channel,80),
        handler_presence:'unknown',evidence});
    }catch{items.push({continuation_ref:topic,status:'unverified',evidence});}
  }
  return {...base,status:items.length?'observations_available':'not_observed',items};
}
function projectOne(local,root,created,includeDetail,now=new Date(),includeBindings=includeDetail){
  const topic=created.topic.id,id=topic.slice(7),c=created.payload;
  const request=c.args?.request,contract=c.access_context;
  const rows=local.listTopic(topic),packetProof=local.audit(topic);
  const latest=rows.filter(e=>e.payload?.profile===pilot).at(-1);
  const phase=latest?.payload?.phase??null;
  const assignment=projectPacketWorkAssignment(local,{packet_ref:topic});
  const budgetId='budget:'+id,budgetTopic='execution-budget:'+budgetId;
  const budgetProof=local.audit(budgetTopic),budgetRows=local.listTopic(budgetTopic);
  const parentId=contract?.funding?.parent_budget_ref;
  const parentTopic=budgetPattern.test(parentId||'')?'execution-budget:'+parentId:null;
  const parent=root&&parentTopic&&root.listTopic(parentTopic).length?root:local;
  const parentProof=parentTopic?parent.audit(parentTopic):{status:'unknown',events:0,head:null};
  const parentRows=parentTopic?parent.listTopic(parentTopic):[];
  const reservation=parentRows.find(e=>e.event_type==='ExecutionBudgetReservation'&&
    e.payload?.reservation?.idempotency_key==='delegate:'+budgetId+':'+id)?.payload?.reservation;
  const settlements=parentRows.filter(e=>e.event_type==='ExecutionBudgetSettlement'&&
    reservation&&e.payload?.reservation_id===reservation.reservation_id);
  const settlement=settlements.length===1?settlements[0]:null;
  const seals=budgetRows.filter(e=>e.event_type==='ExecutionBudgetSeal');
  const seal=seals.length===1?seals[0]:null;
  let snap=null;
  try{if(budgetProof.status==='verified')snap=createEventSourcedExecutionBudgetLedger({
    store:local,budget_id:budgetId,require_authority_grant:true}).snapshot();}catch{}
  const granted=snap?.has_grant?steps(snap.limits):null;
  const consumed=snap?.has_grant?steps(snap.settled):null;
  const reserved=snap?.has_grant?steps(snap.reserved):null;
  const expected=steps(contract?.funding?.allocation);
  const funded=parentProof.status==='verified'&&budgetProof.status==='verified'&&
    expected!==null&&granted===expected&&steps(reservation?.demand)===expected;
  const evidence=settlement?.payload?.evidence;
  const reconciled=funded&&!!seal&&settlements.length===1&&reserved===0&&consumed!==null&&
    steps(seal.payload?.settled)===consumed&&steps(settlement.payload?.usage)===consumed&&
    evidence?.kind==='fractalog.local-budget-summary/v1'&&evidence.child_budget_id===budgetId&&
    evidence.source_hash===hash(budgetRows)&&evidence.topic_seq===seal.topic.seq-1;
  const terminal=['completed','failed','cancelled'].includes(phase);
  const outcome=latest?.payload?.result;
  const workStatus=phase==='completed'?(outcome?.packet_status==='blocked'?'blocked':outcome?.work_complete===true?'completed':'unassessed'):terminal?phase:phase==='created'?'created':phase==='input_required'?'input_required':phase==='reconciliation_required'?'reconciliation_required':phase==='cancel_requested'?'cancel_requested':'in_progress';
  const wake=packetProof.status==='verified'&&request?.temporal_window&&rows.find(e=>
    e.payload?.profile===pilot&&e.payload?.phase==='input_required'&&
    e.payload.checkpoint?.turn?.id==='scheduled-first-act'&&
    e.payload.checkpoint.result?.ok===true);
  const timedWake=wake?{at:text(wake.time?.occurred_at??wake.time?.recorded_at,40),
    event_ref:eventRef(wake),awaiting_input:latest===wake}:null;
  return {timed_wake:timedWake,packet_ref:topic,source_ref:issuePattern.test(request?.work_ref||'')?request.work_ref:null,
    purpose:packetProof.status==='verified'?text(request?.purpose,300):null,created_at:text(c.createdAt,40),
    parent_work_ref:text(contract.parent_work_ref,120),
    phase,work_status:packetProof.status!=='verified'?'unknown':workStatus,
    responsible_agent_ref:assignment.ok&&packetProof.status==='verified'?assignment.responsible_agent_ref:null,
    commissioned_by_agent_ref:assignment.ok&&packetProof.status==='verified'?assignment.commissioned_by_agent_ref:null,
    commissioned_by_principal_ref:assignment.ok&&packetProof.status==='verified'?assignment.commissioned_by_principal_ref:null,
    assignment_revision:assignment.ok&&packetProof.status==='verified'?assignment.revision:null,
    coordination:observeCoordination(local,root,topic,packetProof,now),
    ...(includeBindings?{binding_declarations:observeBindingDeclarations(local,root,topic,packetProof)}:{}),
    budget:{requested_steps:expected,allocated_steps:funded?granted:null,consumed_steps:consumed,
      reserved_steps:reserved,returned_steps:reconciled?granted-consumed:null,
      status:reconciled?'reconciled':funded?(seal?'settlement_unverified':'funded'):'funding_unverified'},
    result:{packet_status:packetProof.status==='verified'?text(latest?.payload?.result?.packet_status,40):null,work_complete:packetProof.status==='verified'&&typeof latest?.payload?.result?.work_complete==='boolean'?latest.payload.result.work_complete:null,
      postcondition_status:packetProof.status==='verified'?text(latest?.payload?.result?.postcondition_status,40):null,terminal_event:terminal?eventRef(latest):null},
    ...(includeDetail?{result_detail:resultDetail(rows,latest,request,contract,packetProof,assignment,topic)}:{}),
    proofs:{packet:packetProof,budget:budgetProof,parent_budget:parentProof,parent_settlement:eventRef(settlement)},
    timeline:rows.slice(-32).map(e=>({seq:e.topic.seq,phase:text(e.payload?.phase,40),event_ref:eventRef(e)}))
  };
}
// A notebook is a situated filter, never a new collection or authority.
export const WORK_NOTEBOOKS=Object.freeze(['orders','work','results']);
function notebookItem(item){
  const {timeline,proofs,result_detail,...rest}=item;
  return {...rest,proof_status:proofs?.packet?.status??'unknown'};
}
function inNotebook(item,notebook,identity){
  if(item.proofs?.packet?.status!=='verified')return false;
  const direct=item.commissioned_by_principal_ref===identity||item.commissioned_by_agent_ref===identity;
  const responsible=item.responsible_agent_ref===identity;
  // Failed or blocked work can still require attention. Cancelled work is
  // no longer a command; transport completion alone is not work completion.
  const unfinished=!['completed','cancelled','unknown'].includes(item.work_status);
  return notebook==='orders'?direct&&unfinished:notebook==='work'?responsible&&unfinished:
    (direct||responsible)&&item.work_status==='completed';
}
// A source Issue is not a COP work identity. This is a read-only routing
// observation over the existing projection; the work runner alone admits an Act.
function projectExecutionEntry(view){
  const base={authority_granted:false,claim_acquired:false,execution_performed:false};
  if(view.lookup_status!=='unique_match')return {...base,status:view.lookup_status};
  const item=view.items?.[0];
  if(item?.source_ref!==view.source_ref||item?.proofs?.packet?.status!=='verified'||!packetPattern.test(item.packet_ref||''))
    return {...base,status:'unverified_match'};
  const identity={...base,work_ref:item.packet_ref.slice(7),responsible_agent_ref:item.responsible_agent_ref,
    phase:item.phase,work_status:item.work_status,budget_status:item.budget?.status??null};
  if(['completed','failed','cancelled'].includes(item.phase))return {...identity,status:'terminal_result',
    next_treatment:item.budget?.status==='reconciled'?'review_existing_result':'reconcile_existing_result'};
  if(!['created','assigned','input_required'].includes(item.phase)||item.budget?.reserved_steps>0||item.coordination?.status==='active')
    return {...identity,status:'existing_execution_or_reconciliation'};
  if(!item.assignment_revision||!item.responsible_agent_ref||item.budget?.status!=='funded')
    return {...identity,status:'assignment_or_funding_unconfirmed'};
  // Even an idle funded commission is only a candidate: time, mandate,
  // actual route and claim must be checked by the existing work_turn runner.
  return {...identity,status:'runtime_admission_required'};
}
export function projectNasaWork({workStore,rootStore,packet_ref=null,source_ref=null,principal_ref=null,notebook=null,identity_ref=null,limit=30,now=()=>new Date()}={}){
  const observedAt=now();
  const result={schema,generated_at:observedAt.toISOString(),scope:'commissioned-work-locality',
    sources:{work:'unavailable',root:'unavailable'},total:null,items:[]};
  if(source_ref!==null){
    if(typeof source_ref!=='string'||!issuePattern.test(source_ref)||packet_ref!==null||notebook!==null||
       !/^principal:[A-Za-z0-9_.:-]+$/.test(principal_ref||''))
      throw Object.assign(Error('invalid_work_source_scope'),{error_class:'invalid_input'});
    Object.assign(result,{source_ref,coverage:{source:'commissioned-work-locality',all_cps_packets:false},
      lookup_status:'source_unavailable',matched_total:null});
    result.execution_entry=projectExecutionEntry(result);
  }
  if(notebook!==null){
    if(!WORK_NOTEBOOKS.includes(notebook)||!/^principal:[A-Za-z0-9_.:-]+$/.test(principal_ref||'')||
       !/^(?:principal|agent|logical-agent):[A-Za-z0-9_.:-]+$/.test(identity_ref||'')||
       (identity_ref.startsWith('principal:')&&identity_ref!==principal_ref)||packet_ref)
      throw Object.assign(Error('invalid_work_notebook_scope'),{error_class:'invalid_input'});
    Object.assign(result,{notebook,identity_ref,principal_ref,coverage:{source:'commissioned-work-locality',all_cps_packets:false,unverified_assignment_count:null}});
  }
  let local,root;
  try{local=source(workStore);if(local)result.sources.work='available'}catch{}
  try{root=source(rootStore);if(root)result.sources.root='available'}catch{}
  if(!local)return result;
  const all=[...local.topics.values()].map(rows=>rows[0]).filter(workCreated).filter(e=>!principal_ref||(e.payload.access_context.principal_ref===principal_ref&&['public','restricted'].includes(e.payload.access_context.delivery?.visibility)))
    .sort((a,b)=>String(b.payload.createdAt).localeCompare(String(a.payload.createdAt)));
  if(notebook!==null){
    const projected=all.map(e=>{try{return projectOne(local,root,e,false,observedAt)}catch{return {packet_ref:e.topic.id,work_status:'unknown'}}});
    result.coverage.unverified_assignment_count=projected.filter(x=>x.proofs?.packet?.status!=='verified'||!x.assignment_revision).length;
    const matches=projected.filter(x=>inNotebook(x,notebook,identity_ref));
    result.total=matches.length;
    result.items=matches.slice(0,Math.min(100,Math.max(1,Number.isSafeInteger(limit)?limit:30))).map(notebookItem);
    return result;
  }
  const chosen=source_ref!==null?all.filter(e=>e.payload.args?.request?.work_ref===source_ref):
    packet_ref?all.filter(e=>e.topic.id===packet_ref):all;
  result.total=source_ref!==null?chosen.length:all.length;
  if(source_ref!==null){
    const verified=chosen.filter(e=>local.audit(e.topic.id).status==='verified').length;
    Object.assign(result,{matched_total:chosen.length,verified_match_count:verified,
      lookup_status:chosen.length===0?'not_observed':verified!==chosen.length?'unverified_matches':
        chosen.length===1?'unique_match':'multiple_matches'});
  }
  // Keep the normal sample in its existing order and include the newest wakes
  // separately so an old packet woken today can still appear in the wake view.
  if(!packet_ref&&source_ref===null){
    result.recent_timed_wakes=all.filter(e=>e.payload.args?.request?.temporal_window)
      .map(e=>{try{return projectOne(local,root,e,false,observedAt)}catch{return null}})
      .filter(x=>x?.timed_wake)
      .sort((a,b)=>String(b.timed_wake.at??'').localeCompare(String(a.timed_wake.at??'')))
      .slice(0,30);
  }
  result.items=chosen.slice(0,Math.min(100,Math.max(1,Number.isSafeInteger(limit)?limit:30))).map(e=>{
    try{return projectOne(local,root,e,!!packet_ref||(source_ref!==null&&chosen.length===1),observedAt,!!packet_ref||source_ref!==null)}
    catch{return {packet_ref:e.topic.id,work_status:'unknown',error:'projection_failed'}}
  });
  if(source_ref!==null)result.execution_entry=projectExecutionEntry(result);
  return result;
}
export function readNasaWork({workPath,rootPath,...options}={}){
  const w=openExistingJohnCopStore(workPath),r=openExistingJohnCopStore(rootPath);
  try{return projectNasaWork({workStore:w.store,rootStore:r.store,...options})}
  finally{w.close?.();r.close?.()}
}
