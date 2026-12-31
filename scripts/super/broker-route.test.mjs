import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cop-route-'));
const cop=path.join(dir,'cop.sqlite');
const audit=path.join(dir,'audit.log');
const sock=path.join(dir,'broker.sock');
process.env.COGENTIA_SUPER_COP=cop;
process.env.COGENTIA_SUPER_AUDIT=audit;

const {handle}=await import('./broker.mjs');
const {reserveProposedSuperEffect}=await import('./root-super-prepare.mjs');
const {reconcileCompletedEffect}=await import('./root-effect-reconcile.mjs');
const {createSuperCopClient}=await import('../lib/super-cop-client.js');
const {createHostCapabilityRouter}=await import('../lib/host-capability-router.js');

function fixture(){
 const store=createSqliteCopEventStore(cop);
 const mandate='mandate:jhn:john-root',budget='budget:'+mandate;
 recordMandateDeclaration(store,{mandate_id:mandate,version:'v15',principal_ref:'principal:jhn',
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:['host.process.run'],standing_operations:[{
     profile:'john-standing-host.v2',capability:'host.process.run',target:'node:fracta2',
     provider:'unix-process',execution_mode:'super'
   }]}});
 recordExecutionBudgetGrant(store,{budget_id:budget,mandate_ref:mandate,principal_ref:'principal:jhn',
   limits:{max_steps:12}});
 return {store,mandate,budget};
}
test('MCP router -> Mandat -> réservation COP -> broker -> acte -> règlement',async()=>{
 const f=fixture();
 const server=net.createServer(conn=>{
   let buffer='';
   conn.on('data',async chunk=>{
     buffer+=chunk.toString();
     const i=buffer.indexOf('\n');
     if(i<0)return;
     const req=JSON.parse(buffer.slice(0,i));
     const result=await handle(req);
     conn.end(JSON.stringify(result)+'\n');
   });
 });
 await new Promise(resolve=>server.listen(sock,resolve));
 const router=createHostCapabilityRouter({
   providerName:'unix-process',cacheKey:'cop-end-to-end',
   privilegedExecutor:createSuperCopClient({socket:sock})
 });
 const script='printf ROUTE_COP_OK';
 const target='node:fracta2';
 const prepared=reserveProposedSuperEffect({
   store:f.store,command:script,recovery_ref:'recovery:route-test',
   now:new Date('2026-12-31T08:00:00Z')
 });
 assert.equal(prepared.ok,true,JSON.stringify(prepared));
 const ctx={
   actor:'agent:jhn',principal:'principal:jhn',mandate:f.mandate,target,
   provider:'unix-process',reservation_id:prepared.reservation_id,
   auth:{lockers:{private:{write:true},public:{write:true}}}
 };
 try{
   const result=await router.invoke('host.process.run',{command:script,execution_mode:'super'},ctx);
   assert.equal(result.ok,true,JSON.stringify(result));
   assert.equal(result.stdout,'ROUTE_COP_OK');
   assert.equal(result.trace.reservation_id,prepared.reservation_id);
   assert.equal(result.cop_reserved,true);

   const entries=fs.readFileSync(audit,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
   const settled=reconcileCompletedEffect({store:f.store,reservation_id:prepared.reservation_id,logEntries:entries});
   assert.equal(settled.ok,true,JSON.stringify(settled));

   const ledger=f.store.listTopic('execution-budget:'+f.budget);
   assert.equal(ledger.filter(e=>e.event_type==='ExecutionBudgetSettlement').length,1);

   const replay=await router.invoke('host.process.run',{command:script,execution_mode:'super'},ctx)
     .then(()=>({ok:true}),e=>({ok:false,error_class:e.error_class,error:e.message}));
   assert.equal(replay.ok,false);
   assert.match(replay.error_class||'',/reservation|authorization/);
 }finally{
   await router.stop();
   await new Promise(resolve=>server.close(resolve));
   f.store.close();
   fs.rmSync(dir,{recursive:true,force:true});
 }
});
