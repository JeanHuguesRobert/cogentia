import test from 'node:test';
import assert from 'node:assert/strict';
import {projectAttention,createAttentionReader} from './work-attention.js';
const p=n=>'https://github.com/owner/repo/issues/'+n,local=p(1)+'::plan';
const node=(id,extra={})=>({id,kind:'packet',constitution:'constituted',observation:'observed',label:id,...extra});
const graph={complete:true,entities:[node(p(1)),node(local,{materialization:{id:p(2)}}),
 node(p(3)+'::later',{constitution:'potential',declared_state:'parked'}),node(p(3)+'::choice',{constitution:'potential',declared_state:'non arbitré'}),
 node(p(3)+'::unknown',{constitution:'potential'}),{id:p(4),kind:null,observation:'not_observed'}],
 relations:[{subject:local,predicate:'depends_on',object:p(4),epistemic_status:'declared',source:'source-a'},
 {subject:p(1),predicate:'potential_reference',object:local,epistemic_status:'candidate_unverified'}]};
const notebook=(name,items,total=items.length)=>({notebook:name,items,total,generated_at:'now',sources:{continuations:'available',work:'available',root:'available'},coverage:{all_cps_packets:false}});
const c={packet_ref:'packet:one',source_ref:p(2),work_status:'blocked',phase:'completed',responsible_agent_ref:'agent:jhn',proof_status:'verified',assignment_revision:1};
test('situated attention preserves identity, scope, reserve and explicit arbitration',()=>{
 const a=projectAttention(graph,{judgment:notebook('judgment',[]),orders:notebook('orders',[c]),work:notebook('work',[c,{...c,packet_ref:'packet:two'}]),results:notebook('results',[{...c,packet_ref:'packet:result',result:{work_complete:true,postcondition_status:'agent_assessed'}}])});
 assert.equal(a.judgments.length,0);assert.equal(a.sources.judgment.total,0);
 assert.equal(a.delegated.length,2);assert.equal(a.delegated[0].observations.length,2);
 assert.equal(a.delegated[0].work_id,local);assert.equal(a.delegated[0].conflict,false);
 assert.equal(a.reserved.length,1);assert.equal(a.unarbitrated.length,1);assert.equal(a.otherPotential.length,1);
 assert.equal(a.dependencies.length,1);assert.equal(a.dependencies[0].target_observed,false);
 assert.equal(a.results.length,1);assert.equal(a.results[0].work_id,local);
 assert(!('ready' in a.dependencies[0]));assert(!('priority' in a.delegated[0]));
});
test('unavailable is not zero, partial is not complete, conflicting commission observations remain visible',()=>{
 const a=projectAttention(graph,{orders:notebook('orders',[c],2),work:notebook('work',[{...c,work_status:'created'}])});
 assert.equal(a.sources.judgment.total,null);assert.equal(a.sources.judgment.available,false);
 assert.equal(a.sources.orders.complete_within_scope,false);assert.equal(a.delegated[0].conflict,true);
 assert.equal(a.reserved.length,1);
});
test('only an explicitly addressed judgment is a demand on the Principal',()=>{
 const j={continuation_id:'c1',work_status:'awaiting_judgment',judgment:{addressed_to:'principal:jhn',question:'Choose?',answerable:true}};
 const a=projectAttention(graph,{judgment:notebook('judgment',[j,{...j,continuation_id:'c2',judgment:{...j.judgment,addressed_to:'agent:jhn'}}])});
 assert.deepEqual(a.judgments.map(x=>x.id),['c1']);
});
test('reader uses existing situated MCP notebooks and degrades independently',async()=>{
 const calls=[];const read=createAttentionReader({headersFor:()=>({Authorization:'Bearer fixture'}),fetchImpl:async(url,opt)=>{
  const args=JSON.parse(opt.body).params.arguments;calls.push({url:url.href,args});
  if(args.notebook==='work')throw Error('offline');
  return {ok:true,json:async()=>({result:{structuredContent:{ok:true,data:notebook(args.notebook,[])}}})};
 }});
 const a=await read(graph);assert.equal(calls.length,4);assert(calls.every(x=>x.url==='http://127.0.0.1:8791/mcp'));
 assert.equal(a.sources.work.available,false);assert.equal(a.sources.orders.total,0);
});
