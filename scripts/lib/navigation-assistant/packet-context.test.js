import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveBoundPacketContext} from './packet-context.js';
const ref='https://github.com/example/project/issues/42';
const memory={revision:2,value:{work_ref:ref,summary:'old local summary',next:'old local next'}};
const checkpoint={receipt_id:'latest',acquired:'current authoritative state',next_action:'current next'};
const result={ok:true,packet_ref:ref,operation:'resume',issue_title:'Work',issue_state:'OPEN',latest_receipt:checkpoint,next_action:'current next',blocked_reason:null};
test('bound entry reads current owning checkpoint instead of stale local summary',()=>{
 let calls=0;
 const p=resolveBoundPacketContext(memory,{resumePacket:r=>{calls++;assert.equal(r,ref);return result}});
 assert.equal(calls,1);assert.equal(p.status,'checkpoint_found');assert.deepEqual(p.latest_receipt,checkpoint);
 assert.equal(p.next_action,'current next');assert.equal(p.authority_granted,false);assert.equal(p.claim_acquired,false);
 assert.equal(memory.value.summary,'old local summary');
});
test('unbound or unsupported references do not launch discovery or create a packet',()=>{
 const never=()=>assert.fail('unexpected resume');
 assert.equal(resolveBoundPacketContext(null,{resumePacket:never}).status,'unbound');
 assert.equal(resolveBoundPacketContext({value:{work_ref:'work:fixture'}},{resumePacket:never}).status,'unsupported_reference');
});
test('failed, mismatched and checkpoint-free reads remain explicit',()=>{
 for(const f of [()=>{throw Error('offline')},()=>({...result,packet_ref:ref+'3'}),()=>({...result,ok:false})])
  assert.equal(resolveBoundPacketContext(memory,{resumePacket:f}).status,'unavailable');
 assert.equal(resolveBoundPacketContext(memory,{resumePacket:()=>({...result,latest_receipt:null,next_action:null})}).status,'no_checkpoint');
});

import {resolveRequestPacketContext} from './packet-context.js';
const other='https://github.com/example/other/issues/7';
const proposal={protocol:'cogentia.packet_relation_proposal.v1',read_only:true,candidates:[{packet_id:other,rank_signal:99}]};
test('new request supplies candidates across packets without changing existing cell',()=>{
 const out=resolveRequestPacketContext({memory,request:'different work'}, {resumePacket:r=>{assert.equal(r,ref);return result},discoverPackets:q=>{assert.equal(q,'different work');return proposal}});
 assert.equal(out.packet_context.work_ref,ref);
 assert.equal(out.packet_routing.status,'judgment_needed');assert.equal(out.packet_routing.discovery,proposal);
 assert.equal(out.packet_routing.binding_changed,false);assert.equal(memory.value.work_ref,ref);
});
test('handler selection resumes the selected packet instead of the old one; unbound works too',()=>{
 for(const cell of [memory,null]){
  const out=resolveRequestPacketContext({memory:cell,selectedRef:other},{resumePacket:r=>{assert.equal(r,other);return {...result,packet_ref:other}},discoverPackets:()=>assert.fail('not needed')});
  assert.equal(out.packet_context.work_ref,other);assert.equal(out.packet_routing.status,'selected_resumed');
  assert.equal(out.packet_routing.previous_work_ref,cell?.value.work_ref??null);assert.equal(out.packet_routing.binding_changed,false);
 }
});
test('unbound discovery, empty candidates and failures do not silently select or create',()=>{
 const never=()=>assert.fail('unbound resume');
 for(const [discoverPackets,status] of [[()=>proposal,'judgment_needed'],[()=>({...proposal,candidates:[]}),'no_candidate'],[()=>{throw Error('offline')},'discovery_unavailable'],[()=>({candidates:[]}),'discovery_unavailable']]){
  const out=resolveRequestPacketContext({request:'some work'},{resumePacket:never,discoverPackets});
  assert.equal(out.packet_context.status,'unbound');assert.equal(out.packet_routing.status,status);
 }
});

import {resolveRequestPacketContextAsync} from './packet-context.js';
test('resident entry uses the same projection with asynchronous CLI and explicit failures',async()=>{
 const selected=await resolveRequestPacketContextAsync({selectedRef:ref},{run:async args=>{assert.deepEqual(args,['resume',ref]);return result}});
 assert.equal(selected.packet_routing.status,'selected_resumed');assert.equal(selected.packet_context.latest_receipt.receipt_id,'latest');
 const failure=await resolveRequestPacketContextAsync({selectedRef:ref},{run:async()=>{throw Error('offline')}});
 assert.equal(failure.packet_routing.status,'selection_unavailable');
 const found=await resolveRequestPacketContextAsync({request:'new work'},{run:async args=>{assert.equal(args[0],'relate');return proposal}});
 assert.equal(found.packet_routing.status,'judgment_needed');assert.equal(found.packet_routing.discovery,proposal);
});
