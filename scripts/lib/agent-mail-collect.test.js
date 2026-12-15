import test from 'node:test';
import assert from 'node:assert/strict';
import {collectRequestedMail} from './agent-mail-collect.js';
test('only matching dispatch is staged and armed',async()=>{
 const calls=[],bridge={thread:'t',stageDispatch:async(m,r)=>{calls.push([m.id,r]);return {checkpoint:'cp',duplicate:true}}};
 const messages=[{text:'invalid'},{text:JSON.stringify({profile:'cop.mail-dispatch/v1',receipt:'r',thread:'other'})},
 {id:'m',text:JSON.stringify({profile:'cop.mail-dispatch/v1',receipt:'r',thread:'t'})}];
 const result=await collectRequestedMail({bridge,receipt:'r',readInbox:async()=>({ok:true,messages}),arm:async cp=>calls.push(cp)});
 assert.deepEqual(calls,[['m','r'],'cp']);
 assert.deepEqual(result,{status:'staged',checkpoint:'cp',duplicate:true});
});
test('no match leaves the join unarmed',async()=>{
 const result=await collectRequestedMail({bridge:{thread:'t'},receipt:'r',
 readInbox:async()=>({ok:true,messages:[]}),arm:()=>assert.fail()});
 assert.equal(result.status,'waiting_for_mail');
});
