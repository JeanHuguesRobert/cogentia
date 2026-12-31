/** #341 — situated attention, a projection rather than an entity ontology.
 * No priority score, persistent state, scheduling or execution. */
import {workGraphClientHeaders} from './work-graph-client.js';
import {workId} from './work-graph.js';

const notebooks=[['judgment','principal:jhn'],['orders','principal:jhn'],['work','agent:jhn'],['results','principal:jhn']];
const safeId=value=>{try{return workId(value);}catch{return null;}};
const stateKey=value=>String(value??'').trim().toLowerCase().normalize('NFC');
const reservedStates=new Set(['parked','deferred','en réserve','en réserve, sans échéance','deferred / parked']);
const unarbitratedStates=new Set(['non arbitré','non arbitrée','arbitrage temporel non effectué','arbitrage temporel non engagé']);
const packet=n=>n.kind==='packet'&&n.observation==='observed';

export function projectAttention(graph,observations){
 const nodes=new Map(graph.entities.filter(packet).map(n=>[n.id,n]));
 const aliases=new Map([...nodes.values()].filter(n=>n.materialization?.id).map(n=>[n.materialization.id,n.id]));
 const locate=ref=>{const id=safeId(ref);return nodes.get(aliases.get(id)||id)?.id??null;};
 const metadata={},items={};
 for(const [name] of notebooks){
  const n=observations[name],valid=n?.notebook===name&&Array.isArray(n.items)&&Number.isSafeInteger(n.total)&&n.total>=n.items.length;
  const available=!!valid&&(name==='judgment'?n.sources?.continuations==='available':n.sources?.work==='available'&&n.sources?.root==='available');
  metadata[name]={available,total:available?n.total:null,returned:available?n.items.length:0,
   complete_within_scope:available&&n.total===n.items.length&&!n.coverage?.truncated_by_bytes,
   observed_at:available?n.generated_at:null,coverage:available?n.coverage:null};
  items[name]=available?n.items:[];
 }
 const judgments=items.judgment.filter(j=>j.judgment?.addressed_to==='principal:jhn'&&j.work_status==='awaiting_judgment').map(j=>({
  id:j.continuation_id,question:j.judgment.question,requested_by:j.judgment.requested_by_ref,
  answerable:j.judgment.answerable===true,revision:j.revision,packet_ref:j.packet_ref
 }));
 const commissions=new Map();
 for(const name of ['orders','work'])for(const x of items[name]){
  if(typeof x.packet_ref!=='string')continue;
  const obs={notebook:name,work_status:x.work_status,phase:x.phase,responsible_agent_ref:x.responsible_agent_ref,
   proof_status:x.proof_status,assignment_revision:x.assignment_revision};
  let c=commissions.get(x.packet_ref);
  if(!c){c={id:x.packet_ref,source_ref:x.source_ref,work_id:locate(x.source_ref),purpose:x.purpose,
    observations:[],timed_wake:x.timed_wake??null};commissions.set(x.packet_ref,c);}
  c.observations.push(obs);
 }
 const delegated=[...commissions.values()].map(c=>({...c,
  conflict:new Set(c.observations.map(o=>JSON.stringify([o.work_status,o.phase,o.responsible_agent_ref,o.assignment_revision]))).size>1}));
 const reserved=[],unarbitrated=[],otherPotential=[];
 for(const n of nodes.values()){
  const entry={id:n.id,label:n.label,state:n.declared_state,source:n.source};
  const key=stateKey(n.declared_state);
  if(reservedStates.has(key))reserved.push(entry);
  else if(unarbitratedStates.has(key))unarbitrated.push(entry);
  else if(n.constitution==='potential')otherPotential.push(entry);
 }
 const dependencies=graph.relations.filter(e=>e.predicate==='depends_on'&&e.epistemic_status==='declared').map(e=>({
  subject:e.subject,object:e.object,subject_label:nodes.get(e.subject)?.label??null,
  object_label:nodes.get(e.object)?.label??null,source:e.source,
  target_observed:nodes.has(e.object), // not a claim of satisfaction
 }));
 const results=items.results.filter(x=>x.proof_status==='verified'&&x.result?.work_complete===true).map(x=>({
  id:x.packet_ref,source_ref:x.source_ref,work_id:locate(x.source_ref),purpose:x.purpose,
  postcondition_status:x.result.postcondition_status,terminal_event:x.result.terminal_event
 }));
 return {schema:'cogentia.work-attention/v1',scope:'principal:jhn and agent:jhn situated notebooks',
  graph_complete:graph.complete===true,sources:metadata,judgments,delegated,unarbitrated,reserved,otherPotential,dependencies,results};
}
export function createAttentionReader({fetchImpl=fetch,headersFor=workGraphClientHeaders}={}){
 async function observe(notebook,identity_ref){
  const url=new URL('http://127.0.0.1:8791/mcp'),headers=headersFor(url);
  if(!headers.Authorization)throw Error('notebook_admission_unavailable');
  const r=await fetchImpl(url,{method:'POST',headers:{...headers,'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'cogentia_work_observe',arguments:{notebook,identity_ref,limit:100}}}),
   redirect:'error',signal:AbortSignal.timeout(15000)});
  const x=await r.json(),s=x.result?.structuredContent;
  if(!r.ok||x.result?.isError||s?.ok!==true||!s.data)throw Error('notebook_unavailable');
  return s.data;
 }
 return async graph=>{
  const observed=await Promise.allSettled(notebooks.map(([n,i])=>observe(n,i)));
  return projectAttention(graph,Object.fromEntries(notebooks.map(([n],i)=>[n,observed[i].status==='fulfilled'?observed[i].value:null])));
 };
}
