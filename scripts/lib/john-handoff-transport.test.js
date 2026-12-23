import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {sendHandoffPacket} from './john-handoff-transport.js';

const packet={envelope:{id:'fixture-packet',kind:'john.request.handoff',intent:'fixture'},payload:{fixture:true}};
const returned={envelope:{id:'pkt-yield-fixture-packet',status:'solved',lineage:{upstream_packet_id:'fixture-packet'}}};

async function serverFixture(fn){
 const sockets=new Set();
 const server=createServer(fn);
 server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {url:'http://127.0.0.1:'+server.address().port,async close(){
   for(const socket of sockets)socket.destroy();
   await new Promise(resolve=>server.close(resolve));
 }};
}
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};

test('a packet with a lost or invalid acknowledgement never falls back to another executor',async()=>{
 let received=0,backupCalls=0,mode='lost';
 const primary=await serverFixture(async(req,res)=>{
   for await(const _ of req){} received++;
   switch(mode){
     case 'lost':req.socket.destroy();break;
     case 'error':json(res,500,{ok:false});break;
     case 'invalid':res.writeHead(200);res.end('not json');break;
     case 'missing':json(res,200,{ok:true});break;
     case 'wrong':json(res,200,{return_packet:{...returned,envelope:{...returned.envelope,id:'another-packet'}}});break;
     case 'stalled':res.writeHead(200,{'Content-Type':'application/json'});res.write('{');break;
     case 'redirect':res.writeHead(307,{Location:backup.url+'/packet'});res.end();break;
   }
 });
 const backup=await serverFixture(async(req,res)=>{
   for await(const _ of req){} backupCalls++;json(res,200,{return_packet:returned});
 });
 try{
   for(const scenario of ['lost','error','invalid','missing','wrong','stalled','redirect']){
     mode=scenario;
     const r=await sendHandoffPacket(packet,{target:primary.url,fallbacks:[backup.url],options:{timeoutMs:500}});
     assert.equal(r.ok,false,scenario);
     assert.equal(r.status,'delivery_outcome_unknown',scenario);
     assert.equal(r.packetId,packet.envelope.id);
     assert.equal(r.errors.length,1);
     assert.equal(r.errors[0].not_dispatched,false);
   }
   assert.equal(received,7);assert.equal(backupCalls,0);
 }finally{await primary.close();await backup.close();}
});

test('positive failure before connection permits fallback; receipt distinguishes completion and acceptance',async()=>{
 const dead=await serverFixture(()=>{});await dead.close();
 let mode='completed',calls=0;
 const receiver=await serverFixture(async(req,res)=>{
   for await(const _ of req){} calls++;
   if(mode==='accepted')return json(res,202,{packet_id:packet.envelope.id,status:'accepted'});
   if(mode==='failed')return json(res,200,{return_packet:{envelope:{...returned.envelope,status:'failed'}}});
   json(res,200,{return_packet:returned});
 });
 try{
   const r=await sendHandoffPacket(packet,{target:dead.url,fallbacks:[receiver.url]});
   assert.equal(r.status,'completed');assert.equal(r.returnPacket.envelope.id,returned.envelope.id);
   mode='accepted';
   assert.equal((await sendHandoffPacket(packet,{target:receiver.url})).status,'accepted');
   mode='failed';
   const failed=await sendHandoffPacket(packet,{target:receiver.url});
   assert.equal(failed.ok,true,'transport delivered a terminal work failure');
   assert.equal(failed.status,'failed');
   assert.equal(calls,3);
 }finally{await receiver.close();}
});

test('transit insert requires a matching row receipt and cannot fallback after ambiguous insertion',async()=>{
 let mode='valid',insertions=0,backupCalls=0;
 const primary=await serverFixture(async(req,res)=>{
   for await(const _ of req){} insertions++;
   json(res,201,[{id:42,packet_id:mode==='valid'?packet.envelope.id:'wrong'}]);
 });
 const backup=await serverFixture(async(req,res)=>{
   for await(const _ of req){} backupCalls++;json(res,200,{return_packet:returned});
 });
 try{
   const opts={target:'supabase://fixture',fallbacks:[backup.url],options:{supabaseUrl:primary.url,serviceKey:'fixture-only',timeoutMs:1000}};
   const accepted=await sendHandoffPacket(packet,opts);
   assert.equal(accepted.status,'queued');assert.equal(accepted.rowId,42);
   mode='wrong';
   assert.equal((await sendHandoffPacket(packet,opts)).status,'delivery_outcome_unknown');
   assert.equal(insertions,2);assert.equal(backupCalls,0);
 }finally{await primary.close();await backup.close();}
});

test('governed handoff requires explicit caller transport and exact turn receipt; no legacy downgrade',async()=>{
 const work={envelope:{id:'work-fixture',kind:'cop.work.turn/v1'},payload:{work_ref:'pkt-mcp-00000000-0000-4000-8000-000000000001',work_turn:{id:'turn-fixture',kind:'act'}}};
 const receipt={envelope:{id:'pkt-yield-work-fixture',status:'solved',status_scope:'work_turn',packetKind:'cop.work.turn.yield/v1',lineage:{upstream_packet_id:'work-fixture'}},
   yield:{turn:{id:'turn-fixture',kind:'act'},packet_ref:work.payload.work_ref,work_complete:false}};
 let calls=0,mode='legacy';
 const receiver=await serverFixture(async(req,res)=>{
   for await(const _ of req){} calls++;
   assert.equal(req.headers.authorization,'Bearer fixture');
   assert.equal(req.headers['x-cogentia-actor'],'agent:jhn');
   assert.equal(req.headers['x-cogentia-mandate'],'mandate:fixture');
   assert.equal(req.headers['x-cogentia-principal'],'principal:jhn');
   if(mode==='legacy')return json(res,200,{return_packet:{...receipt,envelope:{...receipt.envelope,packetKind:'john.yield.handoff'}}});
   if(mode==='wrong')return json(res,200,{status_scope:'work_turn',return_packet:{...receipt,yield:{...receipt.yield,turn:{id:'other',kind:'act'}}}});
   if(mode==='wrong-packet')return json(res,200,{status_scope:'work_turn',return_packet:{...receipt,yield:{...receipt.yield,packet_ref:'pkt-mcp-00000000-0000-4000-8000-000000000002'}}});
   if(mode==='wrong-scope')return json(res,200,{status_scope:'packet',return_packet:receipt});
   if(mode==='accepted')return json(res,202,{packet_id:work.envelope.id,status:'accepted'});
   return json(res,200,{status_scope:'work_turn',return_packet:receipt});
 });
 try{
   assert.equal((await sendHandoffPacket(work,{target:'mock://'})).status,'delivery_failed');
   assert.equal((await sendHandoffPacket(work,{target:receiver.url})).status,'delivery_failed');
   assert.equal(calls,0);
   const options={bearerToken:'fixture',actor:'agent:jhn',mandate:'mandate:fixture',principal:'principal:jhn'};
   for(const scenario of ['legacy','wrong','wrong-packet','wrong-scope','accepted']){
     mode=scenario;
     assert.equal((await sendHandoffPacket(work,{target:receiver.url,options})).status,'delivery_outcome_unknown');
   }
   mode='valid';
   const recovered=await sendHandoffPacket(work,{target:receiver.url,options});
   assert.equal(recovered.status,'completed');
   assert.equal(recovered.status_scope,'work_turn');
   assert.equal(recovered.returnPacket.yield.work_complete,false);
   const ambiguousRef={...work,payload:{...work.payload,work_ref:'https://github.com/example/repo/issues/285'}};
   assert.equal((await sendHandoffPacket(ambiguousRef,{target:receiver.url,options})).status,'delivery_failed');
   assert.equal(calls,6);
 }finally{await receiver.close();}
});
