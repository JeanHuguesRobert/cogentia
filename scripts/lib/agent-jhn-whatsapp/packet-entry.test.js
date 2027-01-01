import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePersonalPacketEntry,withPacketEntryEvidence} from './packet-entry.js';
const ref='https://github.com/example/repo/issues/45';
const peer='123456789@s.whatsapp.net';const config={allowed_self_jid:peer};
const event=text=>({ok:true,from_me:true,remote_jid:peer,conversation_kind:'direct',text});
test('exact public self-chat packet resumes before synthesis; checkpoint evidence survives',()=>{
 const entry=preparePersonalPacketEntry(event('reprends example/repo#45'),config,{isPublic:r=>r===ref,resolve:x=>{
  assert.equal(x.selectedRef,ref);return {packet_context:{work_ref:ref,issue_title:'Work',issue_state:'OPEN',latest_receipt:{receipt_id:'abc',acquired:'acquired'},next_action:'next'},packet_routing:{status:'selected_resumed'}}}});
 assert.equal(entry.status,'selected_resumed');assert.equal(entry.receipt_id,'abc');
 const r=withPacketEntryEvidence({context:{excerpts:[{source_id:'original',text:'original'}]}},entry);
 assert.match(r.context.excerpts[0].text,/acquired/);assert.equal(r.context.excerpts[1].source_id,'original');
});
test('no caller or lexical match can admit private work or trigger a non-self read',()=>{
 const never=()=>assert.fail('unexpected packet lookup');
 assert.equal(preparePersonalPacketEntry({...event('reprends example/repo#45'),remote_jid:'456@s.whatsapp.net'},config,{resolve:never}),null);
 assert.equal(preparePersonalPacketEntry({...event('reprends example/repo#45'),from_me:false},config,{resolve:never}),null);
 assert.equal(preparePersonalPacketEntry(event('reprends example/repo#45'),config,{isPublic:()=>false,resolve:never}).status,'reference_not_in_public_scope');
 assert.equal(preparePersonalPacketEntry(event('ok'),config,{resolve:never}),null);
});
test('discovery only supplies candidates as evidence and does not invent an assignment',()=>{
 const entry=preparePersonalPacketEntry(event('Machine à Publier Facebook'),config,{isPublic:r=>r===ref,resolve:x=>{
  assert.equal(x.request,'Machine à Publier Facebook');return {packet_routing:{status:'judgment_needed',discovery:{candidates:[{packet_id:ref,title:'Machine',status:'open',evidence:[]},{packet_id:'https://github.com/private/repo/issues/1'}]}}}}});
 assert.equal(entry.status,'judgment_needed');assert.deepEqual(entry.work_refs,[ref]);assert.match(entry.excerpts[0].text,/Candidate only/);
});

test('explicit continuation reuses the immediately preceding selected work but never guesses from older work',()=>{
 const turns=[{role:'user_self',text:'reprends example/repo#45',work_ref:ref},{role:'assistant',text:'done'}];
 const resolve=x=>{assert.equal(x.selectedRef,ref);return {packet_context:{work_ref:ref,issue_state:'OPEN',latest_receipt:{receipt_id:'new'}},packet_routing:{status:'selected_resumed'}}};
 assert.equal(preparePersonalPacketEntry(event('John, continuons'),config,{turns,isPublic:()=>true,resolve}).receipt_id,'new');
 assert.equal(preparePersonalPacketEntry(event('continuons'),config,{turns:[...turns,{role:'user_self',text:'nouveau sujet'}],resolve:()=>assert.fail('stale work')}),null);
});

import {handleInbound} from './pipeline.js';
import {loadConfig} from './config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadConversation} from './conversation-store.js';
test('admitted inbound turn carries selected checkpoint into existing synthesis and continuity without sending',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'john-packet-entry-'));
 const oldFetch=globalThis.fetch,oldKey=process.env.OPENAI_API_KEY,oldCop=process.env.COGENTIA_COP_SURFACE_ACCOUNTING;
 process.env.OPENAI_API_KEY='fixture-only';process.env.COGENTIA_COP_SURFACE_ACCOUNTING='0';
 const calls=[];
 globalThis.fetch=async (url,options)=>{calls.push({url:String(url),body:JSON.parse(options.body)});
  return new Response(JSON.stringify(String(url).includes('/guide/chat')?{answer:'Guide fixture',context:{excerpts:[]},sources:[]}:{choices:[{message:{content:'Paquet repris.'}}],usage:{prompt_tokens:2,completion_tokens:2}}),{status:200,headers:{'Content-Type':'application/json'}})};
 try{
  const cfg=loadConfig({AGENT_JHN_WHATSAPP_STATE_DIR:root,AGENT_JHN_WHATSAPP_ALLOWED_SELF_JID:peer,AGENT_JHN_WHATSAPP_MODE:'self_chat_only',AGENT_JHN_WHATSAPP_SEND_ENABLED:'false'});
  const options={reasoningLoopV2Enabled:false,retrievalMode:'guide',includeDraftText:true,preparePersonalPacketEntry:(n,c,o)=>preparePersonalPacketEntry(n,c,{...o,isPublic:r=>r===ref,resolve:x=>{
   assert.equal(x.selectedRef,ref);return {packet_context:{work_ref:ref,issue_title:'Work',issue_state:'OPEN',latest_receipt:{receipt_id:'fixture-receipt',acquired:'VERIFIED-CHECKPOINT'},next_action:'next'},packet_routing:{status:'selected_resumed'}}}})};
  const message=(text,id)=>({key:{id,remoteJid:peer,fromMe:true},message:{conversation:text},messageTimestamp:1700000000});
  for(const [text,id] of [['John, reprends example/repo#45','fixture-1'],['John, continuons','fixture-2']]){
   const r=await handleInbound(message(text,id),cfg,options);
   assert.equal(r.turn_admission.admitted,true);assert.equal(r.packet_entry.status,'selected_resumed');assert.equal(r.packet_entry.receipt_id,'fixture-receipt');assert.equal(r.outbound,null);
  }
  assert.equal(calls.length,4);assert.equal(calls.filter(c=>c.url.includes('/guide/chat')).length,2);
  for(const c of calls.filter(c=>c.url.includes('api.openai.com')))assert.match(c.body.messages.map(m=>m.content).join('\n'),/VERIFIED-CHECKPOINT/);
  const history=loadConversation(cfg,'whatsapp:'+peer);assert.equal(history.turns.at(-1).work_ref,ref);
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;if(oldCop===undefined)delete process.env.COGENTIA_COP_SURFACE_ACCOUNTING;else process.env.COGENTIA_COP_SURFACE_ACCOUNTING=oldCop;fs.rmSync(root,{recursive:true,force:true});}
});
