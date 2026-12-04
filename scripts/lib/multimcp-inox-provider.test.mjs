import test from 'node:test';
import assert from 'node:assert/strict';
import {execSync} from 'node:child_process';
import {ContinuationVM,freezeContinuation} from '../../../Inox/experiments/javascript-inox/graph-continuation.js';
import {composeGraph,putArtifact} from '../../../Inox/experiments/javascript-inox/graph-cache.js';
import {createInoxProgramProvider,prepareInoxProgramAct} from './multimcp-inox-provider.mjs';
import {createMultiMcpCommissionedDispatch} from './multimcp-commissioned-dispatch.mjs';
function initial(){const vm=new ContinuationVM({maxSteps:100});vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));assert.equal(vm.run(1),'paused');const {artifacts,...snapshot}=freezeContinuation(vm);return {snapshot,artifacts:[...artifacts]};}
const run=act=>JSON.parse(execSync(act.command,{encoding:'utf8',timeout:act.timeout_ms}));
test('typed Inox provider prepares two exact bounded computations, not a direct execution tool',async()=>{
 const provider=createInoxProgramProvider();const tools=(await provider.handleJsonRpc({method:'tools/list'})).result.tools;assert.deepEqual(tools.map(t=>t.name),['compute','resume_integer']);assert(tools.every(t=>t.annotations.readOnlyHint===false));
 const input=initial();await assert.rejects(provider.handleJsonRpc({method:'tools/call',params:{name:'compute',arguments:input}}),/requires_commissioned_dispatch/);
 const a=prepareInoxProgramAct('compute',input);assert.equal(a.target,'node:fracta2');assert.equal(a.provider,'unix-process');assert.equal(a.execution_mode,'normal');assert.equal(a.timeout_ms,10000);
 const first=run(a);assert.equal(first.status,'waiting');const b=prepareInoxProgramAct('resume_integer',{initial:input,previous:JSON.stringify(first),answer:'42'});const last=run(b);assert.equal(last.status,'complete');
 const cache=new Map(input.artifacts);for(const [d,bytes] of [...first.artifacts,...last.artifacts])putArtifact(cache,d,bytes);assert.equal(composeGraph(last.output.manifest,last.output.digest,cache).roots[0].value,52);
 assert.deepEqual(prepareInoxProgramAct('resume_integer',{initial:input,previous:JSON.stringify(first),answer:'42'}),b);
});
test('typed adapter refuses mismatched graph, artifacts, wait and noninteger Judgment before dispatch',()=>{
 const input=initial();assert.throws(()=>prepareInoxProgramAct('compute',{...input,command:'arbitrary'}),/invalid_inox_initial/);assert.throws(()=>prepareInoxProgramAct('compute',{...input,snapshot:{...input.snapshot,stateDigest:'0'.repeat(64)}}),/invalid_inox_state_digest/);assert.throws(()=>prepareInoxProgramAct('compute',{...input,artifacts:[]}),/invalid_inox_initial_artifacts/);
 const first=run(prepareInoxProgramAct('compute',input));const args={initial:input,previous:JSON.stringify(first),answer:'42'};
 for(const answer of ['42\n','-1','1.2','1000','$(echo bad)',' 42','042',42])assert.throws(()=>prepareInoxProgramAct('resume_integer',{...args,answer}),/invalid_inox_integer_return/);
 assert.throws(()=>prepareInoxProgramAct('resume_integer',{...args,previous:JSON.stringify({...first,inputDigest:'wrong'})}),/invalid_inox_previous_receipt/);
 assert.throws(()=>prepareInoxProgramAct('resume_integer',{...args,previous:JSON.stringify({...first,wait:{id:'different'}})}),/invalid_inox_wait/);
 assert.throws(()=>prepareInoxProgramAct('resume_integer',{...args,previous:'x'.repeat(24001)}),/inox_request_too_large/);
});
test('typed route cannot dispatch without an existing resolved commissioned work binding',async()=>{
 let calls=0;const dispatch=createMultiMcpCommissionedDispatch({dispatcher:{async run(){calls++;throw Error('must not dispatch');}},invoke:()=>assert.fail('must not invoke'),resolveWork:()=>null,prepareInoxAct:prepareInoxProgramAct});
 const tool={provider:'inox',name:'compute'};assert.equal(dispatch.supports({tool,context:{}}),false);await assert.rejects(dispatch.invoke({tool,context:{},args:initial(),ordinal:0,live:()=>true}),/commissioned_program_binding_unavailable/);assert.equal(calls,0);
});
