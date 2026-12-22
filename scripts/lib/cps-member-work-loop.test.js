import test from 'node:test';
import assert from 'node:assert/strict';
import {projectMcpCgroupEvidence,runCpsMemberWorkLoop,MCP_CGROUP_OBSERVATION_ACT,MCP_CGROUP_OBSERVATION_PURPOSE,MCP_CGROUP_OBSERVATION_COMPLETION} from './cps-member-work-loop.js';
import {canonicalPayloadHash} from './side-effect-authorization.js';
const packet='pkt-mcp-00000000-0000-4000-8000-000000000000';
const data={active:true,stable:true,current_bytes:8,peak_bytes:10,limit_bytes:20,swap_bytes:0,swap_limit_bytes:4,events:{max:1,oom:0,oom_kill:0},local_events:{max:1,oom:0,oom_kill:0}};
function effect(d=data){
 const result={ok:true,exit_code:0,stdout:JSON.stringify(d),stderr:'not for disclosure',output_truncated:false};
 return {...result,trace:{trace_id:'hct_fixture',capability:'host.process.run',
   provider_receipt:{status:'success',receipt_hash:canonicalPayloadHash(result)},
   verification:{ok:true,cop_spend:{accounting_complete:true,accounting_locality:'packet',packet_ref:packet,budget_id:'budget:'+packet}}}};
}
test('only strict public aggregate fields with a verified provider hash and local budget are projected',()=>{
 assert.deepEqual(projectMcpCgroupEvidence(effect(),packet),data);
 assert.equal(projectMcpCgroupEvidence(effect({...data,secret:'never'}),packet),null);
 assert.equal(projectMcpCgroupEvidence(effect({...data,events:{...data.events,oom:null}}),packet),null);
 assert.equal(projectMcpCgroupEvidence({...effect(),stdout:JSON.stringify({...data,current_bytes:9})},packet),null);
 assert.equal(projectMcpCgroupEvidence(effect(),'other'),null);
});
test('unreviewed feedback scope or wrong exact act refuses before any inference or dispatch',async()=>{
 const {capability,...arguments_}=MCP_CGROUP_OBSERVATION_ACT;
 const args={agent_ref:'agent:jhn.subagent:worker',work_ref:packet,packet_ref:'packet:https://github.com/a/b/issues/1',
   mission_id:'mission:fixture',prompt:'Resume',resume_local:true,disclosure_class:'public'};
 const d={packet_ref:packet,work_ref:args.packet_ref.slice(7),capability,arguments:arguments_,purpose:MCP_CGROUP_OBSERVATION_PURPOSE,completion:MCP_CGROUP_OBSERVATION_COMPLETION};
 for(const work of [null,{...d,completion:'Not reviewed for public feedback'},{...d,arguments:{...arguments_,command:'different'}}]){
  const r=await runCpsMemberWorkLoop({args,describe:async()=>work,describeTool:async()=>assert.fail('catalog'),execute:async()=>assert.fail('dispatch'),runtime:{run:async()=>assert.fail('inference')}});
  assert.equal(r.error,'cps_member_reviewed_observation_unavailable');
 }
});
