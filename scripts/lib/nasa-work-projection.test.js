import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {projectNasaWork} from './nasa-work-projection.js';
const id='pkt-mcp-00000000-0000-5000-8000-000000000001',packet='packet:'+id;
const budget='budget:'+id,bt='execution-budget:'+budget,pt='execution-budget:budget:root';
const e=(topic,seq,event_type,payload)=>({topic:{id:topic,seq},event_type,event_id:'e'+seq,payload});
const pilot='cogentia.mcp-tasks-cop-pilot/v1';
const event=(seq,phase,extra={})=>e(packet,seq,'cop.event/v1',{profile:pilot,phase,...extra});
const creation=event(1,'created',{createdAt:'2026-11-28T12:00:00Z',args:{request:{purpose:'Audit',work_ref:'https://github.com/a/b/issues/1',secret:'NEVER'}},access_context:{schema:'cogentia.work-commissioning/v1',principal_ref:'principal:jhn',delivery:{visibility:'restricted'},funding:{parent_budget_ref:'budget:root',allocation:{max_steps:3}}}});
const assignment=e(packet,2,'cop.event/v1',{profile:'cop.packet-work-assignment/v1',phase:'assigned',revision:1,responsible_agent_ref:'agent:jhn',commissioned_by_principal_ref:'principal:jhn',commissioned_by_agent_ref:null});
const completion=event(3,'completed',{result:{work_complete:true,postcondition_status:'agent_assessed',secret:'NEVER'}});
const b=[
 e(bt,1,'ExecutionBudgetGrant',{budget_id:budget,mandate_ref:'mandate:jhn:root',limits:{max_steps:3}}),
 e(bt,2,'ExecutionBudgetReservation',{budget_id:budget,reservation:{reservation_id:'local',status:'reserved',demand:{max_steps:3}}}),
 e(bt,3,'ExecutionBudgetSettlement',{budget_id:budget,reservation_id:'local',usage:{max_steps:2}}),
 e(bt,4,'ExecutionBudgetSeal',{budget_id:budget,settled:{max_steps:2}})];
const parent=[
 e(pt,1,'ExecutionBudgetReservation',{reservation:{reservation_id:'parent',idempotency_key:'delegate:'+budget+':'+id,demand:{max_steps:3}}}),
 e(pt,2,'ExecutionBudgetSettlement',{reservation_id:'parent',usage:{max_steps:2},evidence:{kind:'fractalog.local-budget-summary/v1',child_budget_id:budget,topic_seq:3,source_hash:'sha256:'+createHash('sha256').update(JSON.stringify(b)).digest('hex')}})];
const store=(rows,{bad='',changed=''}={})=>({replay:()=>structuredClone(rows),
 auditTopicCommitment(topic){const n=rows.filter(e=>e.topic.id===topic).length;return {ok:topic!==bad,events:n+(topic===changed?1:0),head:'sha256:test'};}});
const make=(rows=[creation,assignment,completion,...b],root=parent,extra={})=>projectNasaWork({workStore:store(rows),rootStore:root?store(root):null,...extra});
test('canonical assignment, reconciled budget and terminal result, no raw secret',()=>{
 const v=make(),x=v.items[0];assert.equal(v.total,1);assert.equal(x.work_status,'completed');
 assert.equal(x.responsible_agent_ref,'agent:jhn');assert.equal(x.commissioned_by_principal_ref,'principal:jhn');
 assert.deepEqual(x.budget,{requested_steps:3,allocated_steps:3,consumed_steps:2,reserved_steps:0,returned_steps:1,status:'reconciled'});
 assert.equal(x.proofs.packet.status,'verified');assert.ok(!JSON.stringify(v).includes('NEVER'));
});
test('terminal does not imply reconciled; partial source remains visible',()=>{
 const v=make(undefined,null),x=v.items[0];assert.equal(v.sources.root,'unavailable');assert.equal(x.work_status,'completed');assert.equal(x.budget.returned_steps,null);assert.equal(x.budget.status,'funding_unverified');
 const y=make(undefined,parent.slice(0,1)).items[0];assert.equal(y.budget.status,'settlement_unverified');
});
test('corrupt or concurrent topic does not assert verified responsibility',()=>{
 for(const opts of [{bad:packet},{changed:packet}]){
  const x=projectNasaWork({workStore:store([creation,assignment,completion,...b],opts),rootStore:store(parent)}).items[0];
  assert.equal(x.work_status,'unknown');assert.equal(x.responsible_agent_ref,null);assert.equal(x.result.work_complete,null);
 }
});
test('only commissioned work; principal and sealed filtering; stable detail reference',()=>{
 assert.equal(make(undefined,parent,{principal_ref:'principal:other'}).total,0);
 const sealed=structuredClone(creation);sealed.payload.access_context.delivery.visibility='sealed';
 assert.equal(make([sealed,assignment,completion,...b],parent,{principal_ref:'principal:jhn'}).total,0);
 assert.equal(make(undefined,parent,{packet_ref:packet}).items.length,1);
 assert.equal(make(undefined,parent,{packet_ref:'packet:unknown'}).items.length,0);
 assert.equal(make([event(1,'created'),assignment,completion,...b]).total,0);
});
test('unfunded creation and missing source are not invented active jobs',()=>{
 const x=make([creation,assignment],[]).items[0];assert.equal(x.work_status,'created');assert.equal(x.budget.allocated_steps,null);
 const v=projectNasaWork({workStore:null,rootStore:store(parent)});assert.equal(v.total,null);assert.equal(v.sources.work,'unavailable');
});

test('a completed transport is not necessarily a completed work',()=>{
 const blocked=event(3,'completed',{result:{work_complete:false,packet_status:'blocked',postcondition_status:'agent_assessed'}});
 const x=make([creation,assignment,blocked,...b]).items[0];assert.equal(x.phase,'completed');assert.equal(x.work_status,'blocked');assert.equal(x.budget.status,'reconciled');
 const unassessed=event(3,'completed',{result:{work_complete:false,postcondition_status:'unassessed'}});
 assert.equal(make([creation,assignment,unassessed,...b]).items[0].work_status,'unassessed');
});

test('verified detail exposes only explicit finish judgment and scoped receipts; list omits detail',()=>{
 const c=structuredClone(creation);c.payload.args.request.completion='Return evidence';
 const trace_id='hct_00000000-0000-4000-8000-000000000001';
 const act=event(3,'input_required',{checkpoint:{packet_ref:id,turn:{kind:'act'},capability:'host.process.run',result:{ok:true,stdout:'NEVER',trace:{trace_id,provider_receipt:{trace_id,receipt_hash:'sha256:'+'a'.repeat(64)},verification:{cop_spend:{packet_ref:id,accounting_complete:true}}}}}});
 const finished=event(4,'completed',{result:{packet_ref:id,work_complete:true,packet_status:'completed',postcondition_status:'agent_assessed',turn:{kind:'finish',status:'completed',summary:'Observed own work'},secret:'NEVER'}});
 const rows=[c,assignment,act,finished,...b];
 assert.equal(make(rows).items[0].result_detail,undefined);
 const d=make(rows,parent,{packet_ref:packet,principal_ref:'principal:jhn'}).items[0].result_detail;
 assert.equal(d.completion_criteria,'Return evidence');assert.equal(d.judgment.summary,'Observed own work');assert.equal(d.judgment.author_ref,'agent:jhn');assert.equal(d.judgment.event_ref.seq,4);
 assert.equal(d.receipts.length,1);assert.equal(d.receipts[0].trace_ref,trace_id);assert.equal(d.deliverable_manifest_status,'not_recorded');assert.ok(!JSON.stringify(d).includes('NEVER'));
 const bad=projectNasaWork({workStore:store(rows,{bad:packet}),rootStore:store(parent),packet_ref:packet,principal_ref:'principal:jhn'}).items[0];assert.equal(bad.result_detail,null);
 const sealed=structuredClone(c);sealed.payload.access_context.delivery.visibility='sealed';assert.equal(make([sealed,assignment,act,finished,...b],parent,{packet_ref:packet,principal_ref:'principal:jhn'}).items.length,0);
 const historical=make(undefined,parent,{packet_ref:packet}).items[0].result_detail;assert.equal(historical.judgment,null);
});

test('the verified timed wake carries its evidence and remains visible after resumption',()=>{
 const created=structuredClone(creation);
 created.payload.args.request.temporal_window={not_before:'2026-11-28T13:00:00Z'};
 const wake=event(3,'input_required',{checkpoint:{turn:{id:'scheduled-first-act'},result:{ok:true}}});
 wake.time={occurred_at:'2026-11-28T13:00:01Z'};
 const rows=[created,assignment,wake,...b];
 const view=make(rows);
 assert.deepEqual(view.recent_timed_wakes[0].timed_wake,{
   at:wake.time.occurred_at,event_ref:{id:'e3',seq:3},awaiting_input:true,
 });
 assert.equal(make([...rows,event(4,'input_received')]).recent_timed_wakes[0].timed_wake.awaiting_input,false);
 assert.equal(make([created,assignment,...b]).recent_timed_wakes.length,0);
 assert.equal(make([created,assignment,{...wake,payload:{...wake.payload,checkpoint:{
   ...wake.payload.checkpoint,result:{ok:false},
 } }},...b]).recent_timed_wakes.length,0);
 assert.equal(make([creation,assignment,wake,...b]).recent_timed_wakes.length,0);
 assert.equal(make(rows,parent,{principal_ref:'principal:other'}).recent_timed_wakes.length,0);
});

test('exact issue lookup before limit, multiple commissions, scope and unknown coverage',()=>{
 const source_ref=creation.payload.args.request.work_ref;
 const opts={principal_ref:'principal:jhn',source_ref,limit:1};
 const duplicate=structuredClone(creation);
 duplicate.topic.id=packet.replace(/1$/,'2');
 duplicate.payload.createdAt='2026-12-01T00:00:00Z';
 const unrelated=structuredClone(creation);
 unrelated.topic.id=packet.replace(/1$/,'3');
 unrelated.payload.createdAt='2026-12-02T00:00:00Z';
 unrelated.payload.args.request.work_ref=source_ref+'1';
 const sealed=structuredClone(duplicate);
 sealed.topic.id=packet.replace(/1$/,'4');
 sealed.payload.access_context.delivery.visibility='sealed';
 const v=make([creation,assignment,completion,duplicate,unrelated,sealed,...b],parent,opts);
 assert.equal(v.lookup_status,'multiple_matches');
 assert.equal(v.matched_total,2);
 assert.equal(v.verified_match_count,2);
 assert.equal(v.items.length,1);
 assert.equal(v.items[0].packet_ref,duplicate.topic.id);
 assert.equal(v.coverage.all_cps_packets,false);
 assert.equal(make(undefined,parent,opts).lookup_status,'unique_match');
 assert.equal(make(undefined,parent,{...opts,source_ref:source_ref+'2'}).lookup_status,'not_observed');
 assert.equal(projectNasaWork({workStore:null,...opts}).lookup_status,'source_unavailable');
 assert.equal(projectNasaWork({workStore:store([creation],{bad:packet}),...opts}).lookup_status,'unverified_matches');
 assert.throws(()=>make(undefined,parent,{source_ref}),/invalid_work_source_scope/);
 assert.throws(()=>make(undefined,parent,{...opts,notebook:'orders'}),/invalid_work_source_scope/);
});

test('verified COP coordination distinguishes active, expired, released and unknown presence',()=>{
 const topic='packet-coordination:'+packet;
 const claim={packet_ref:packet,handler_ref:'handler:fixture',claim_id:'fixture',scope:'packet',mode:'MUTATE',
   epoch:1,acquired_at:'2026-12-01T00:00:00Z',expires_at:'2026-12-01T01:00:00Z'};
 const row=(seq,type)=>e(topic,seq,type,{packet_coordination_event:{type,packet_ref:packet,claim}});
 const granted=row(1,'PACKET_CLAIM_GRANTED');
 const at=value=>({now:()=>new Date(value)});
 const rows=[creation,assignment,granted,...b];
 const x=make(rows,parent,at('2026-12-01T00:30:00Z')).items[0];
 assert.equal(x.coordination.status,'active');
 assert.equal(x.coordination.active_claim.handler_ref,'handler:fixture');
 assert.equal(x.coordination.handler_presence,'unknown');
 assert.equal(x.responsible_agent_ref,'agent:jhn');
 const denied=e(topic,2,'PACKET_CLAIM_DENIED',{packet_coordination_event:{
   type:'PACKET_CLAIM_DENIED',packet_ref:packet,handler_ref:'handler:competitor',active_epoch:1}});
 assert.equal(make([...rows,denied],parent,at('2026-12-01T00:30:00Z')).items[0].coordination.active_claim.handler_ref,'handler:fixture');
 const expired=make(rows,parent,at('2026-12-01T01:00:00Z')).items[0].coordination;
 assert.equal(expired.status,'expired');assert.equal(expired.active_claim,null);
 assert.equal(make([...rows,row(2,'PACKET_CLAIM_RELEASED')],parent).items[0].coordination.status,'released');
 assert.equal(make().items[0].coordination.status,'not_observed');
 assert.equal(make(rows,[...parent,granted,row(2,'PACKET_CLAIM_RELEASED')]).items[0].coordination.status,'conflicting_sources');
 assert.equal(projectNasaWork({workStore:store(rows,{bad:topic})}).items[0].coordination.status,'unverified');
});

test('binding declarations require an exact packet reference and verified history, not provider presence',()=>{
 const topic='continuation:fixture';
 const declaration=e(topic,1,'cop.event/v1',{profile:'cop/continuation',continuation:{
  continuation_id:'fixture',packet_ref:packet,execution_binding_ref:'binding:fixture',attempt_id:'a1',
  lifecycle:'suspended',provider:'chatgpt',channel:'browser',state:{question:'NEVER'},correlation:{challenge:'NEVER'}}});
 const returned=e(topic,2,'cop.event/v1',{profile:'cop.continuation-result/v1',continuation_id:'fixture',phase:'returned'});
 const options={principal_ref:'principal:jhn',source_ref:creation.payload.args.request.work_ref};
 const v=make([creation,assignment,declaration,returned],parent,options).items[0].binding_declarations;
 assert.equal(v.items[0].execution_binding_ref,'binding:fixture');
 assert.equal(v.items[0].continuation_lifecycle,'returned');
 assert.equal(v.items[0].handler_presence,'unknown');
 assert.ok(!JSON.stringify(v).includes('NEVER'));
 const unrelated=structuredClone(declaration);unrelated.payload.continuation.packet_ref='packet:another';
 assert.equal(make([creation,unrelated],parent,options).items[0].binding_declarations.status,'not_observed');
 assert.equal(projectNasaWork({workStore:store([creation,declaration],{bad:topic}),...options}).items[0].binding_declarations.items[0].status,'unverified');
 assert.equal(make([creation,declaration],[...parent,declaration,returned],options).items[0].binding_declarations.items[0].status,'conflicting_sources');
 assert.equal(make([creation,declaration]).items[0].binding_declarations,undefined);
});


test('exact source entry distinguishes terminal transport from unfinished work, and never authorizes replay',()=>{
 const opts={principal_ref:'principal:jhn',source_ref:creation.payload.args.request.work_ref};
 const terminal=event(3,'completed',{result:{work_complete:false,packet_status:'blocked'}});
 const v=make([creation,assignment,terminal,...b],parent,opts);
 assert.equal(v.execution_entry.status,'terminal_result');assert.equal(v.execution_entry.work_status,'blocked');
 assert.equal(v.execution_entry.work_ref,id);assert.equal(v.execution_entry.next_treatment,'review_existing_result');
 assert.equal(v.execution_entry.authority_granted,false);assert.equal(v.execution_entry.execution_performed,false);
 assert.equal(v.items[0].result_detail.deliverable_manifest_status,'not_recorded');
 assert.equal(make([creation,assignment,terminal,...b],parent.slice(0,1),opts).execution_entry.next_treatment,'reconcile_existing_result');
 const idle=make([creation,assignment,b[0]],parent.slice(0,1),opts);
 assert.equal(idle.execution_entry.status,'runtime_admission_required');
 assert.equal(idle.execution_entry.claim_acquired,false);
 assert.equal(make([creation,assignment,...b.slice(0,2)],parent.slice(0,1),opts).execution_entry.status,'existing_execution_or_reconciliation');
 assert.equal(make([creation,assignment],[],opts).execution_entry.status,'assignment_or_funding_unconfirmed');
 assert.equal(make(undefined,parent,{...opts,source_ref:opts.source_ref+'2'}).execution_entry.status,'not_observed');
 assert.equal(projectNasaWork({workStore:null,...opts}).execution_entry.status,'source_unavailable');
 const duplicate=structuredClone(creation);duplicate.topic.id=packet.replace(/1$/,'2');
 assert.equal(make([creation,assignment,duplicate,...b],parent,opts).execution_entry.status,'multiple_matches');
 assert.equal(projectNasaWork({workStore:store([creation],{bad:packet}),...opts}).execution_entry.status,'unverified_matches');
});
