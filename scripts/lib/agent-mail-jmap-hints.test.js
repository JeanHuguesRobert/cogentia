import test from 'node:test';
import assert from 'node:assert/strict';
import {localEventSourceUrl,createStateChangeDecoder,watchLocalJmapMail} from './agent-mail-jmap-hints.js';

test('local pinned event source and fragmented account-specific state changes',async()=>{
 const url=localEventSourceUrl('https://mail.fractavolta.com/jmap/eventsource/?types={types}&closeafter={closeafter}&ping={ping}');
 assert.equal(url.origin,'http://127.0.0.1:8080');
 assert.equal(url.searchParams.get('types'),'Email');
 for(const bad of ['https://evil.example/jmap/eventsource/','https://mail.fractavolta.com/private','https://user@mail.fractavolta.com/jmap/eventsource/'])
  assert.throws(()=>localEventSourceUrl(bad));
 const changes=[],decode=createStateChangeDecoder('a',x=>changes.push(x));
 const frame=(account,state)=>'event: state\r\ndata: '+JSON.stringify({changed:{[account]:{Email:state}}})+'\r\n\r\n';
 const bytes=new TextEncoder().encode(frame('b','x')+frame('a','1')+frame('a','1')+frame('a','2'));
 for(let i=0;i<bytes.length;i+=7)await decode(bytes.slice(i,i+7));
 assert.equal(changes.length,2);
 assert.notEqual(changes[0].state_hash,changes[1].state_hash);
});

test('authorization precedes credentials and failed connections settle',async()=>{
 let credentials=0,settled;
 const opts={agent:'john-worker@mail.fractavolta.com',onChange:()=>assert.fail(),
   credentialBroker:async()=>{credentials++;return {password:'fixture'}},
   authorize:async()=>({authorized:false}),fetcher:async()=>({ok:false})};
 await assert.rejects(watchLocalJmapMail(opts),/denied/);
 assert.equal(credentials,0);
 opts.authorize=async()=>({authorized:true,actor:opts.agent,agent:opts.agent,principal:'principal:jhn',
   capability:'agent.mail.receive',finalize:async x=>{settled=x.outcome}});
 await assert.rejects(watchLocalJmapMail(opts),/session_failed/);
 assert.equal(settled,'failed');
});
