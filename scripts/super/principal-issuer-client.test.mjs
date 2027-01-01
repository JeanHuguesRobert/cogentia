import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildIssuerRequest,sendIssuerRequest,settleBrokerObservation} from './principal-issuer-client.mjs';
test('client transport cannot mint rights and preserves exact signed effect material',()=>{
 const dir=mkdtempSync(join(tmpdir(),'issuer-client-'));
 try{
  const proposal={kind:'cogentia.super-effect-proposal/v1',actor_ref:'agent:jhn',principal_ref:'principal:jhn',mandate_ref:'mandate:jhn:maintenance',
   effect:{command:'sudo -n id -u',target:'node:fracta2',provider:'unix-process',timeout_ms:15000}};
  const p=join(dir,'proposal'),s=join(dir,'sig');writeFileSync(p,JSON.stringify(proposal));writeFileSync(s,'signed-proof');
  assert.equal(buildIssuerRequest(['enroll',p,s]),null);
  assert.equal(buildIssuerRequest(['restart_mcp']),null);
  assert.equal(buildIssuerRequest(['issue',p,s]).proposal.effect.command,proposal.effect.command);
  assert.equal(buildIssuerRequest(['run','sea:trusted',p]).script,proposal.effect.command);
  assert.equal(buildIssuerRequest(['prepare','sudo -n true','ssh:independent']).recovery_ref,'ssh:independent');
  assert.deepEqual(buildIssuerRequest(['reconcile','sea_4944ba77-7140-4bbd-af6c-278bb0030704']),{op:'reconcile',authorization_id:'sea_4944ba77-7140-4bbd-af6c-278bb0030704'});
  assert.deepEqual(buildIssuerRequest(['reconcile','reservation:fixture']),{op:'reconcile',reservation_id:'reservation:fixture'});
  assert.equal(buildIssuerRequest(['unknown']),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('transport rejects missing parameters and does not generate authorization',async()=>{
 assert.equal(buildIssuerRequest(['issue']),null);
 assert.equal((await sendIssuerRequest(null)).error,'invalid_request');
});


test('a synthetic or untrusted socket observation cannot mutate the live accounting store',()=>{
 const observation={ok:true,phase:'ROOT_RECEIPT_OBSERVED',accounting_complete:false,receipt:{reservation_id:'reservation:fixture'}};
 assert.equal(settleBrokerObservation(observation,{socket:'/tmp/fake.sock',wasTrusted:true,reservation_id:'reservation:fixture'}).error,'trusted_broker_receipt_required');
 assert.equal(settleBrokerObservation(observation,{socket:'/run/cogentia-super/broker.sock',wasTrusted:false,reservation_id:'reservation:fixture'}).error,'trusted_broker_receipt_required');
});

test('transport preserves a previous broker settlement and never accounts an untrusted observation',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'issuer-wire-')),socket=join(dir,'broker.sock');
 const previous={ok:true,phase:'COP_EFFECT_SETTLED',duplicate:true};
 const observed={ok:true,phase:'ROOT_RECEIPT_OBSERVED',accounting_complete:false,receipt:{reservation_id:'reservation:fixture'}};
 let reply=previous;
 const server=net.createServer(conn=>conn.once('data',()=>conn.end(JSON.stringify(reply)+'\n')));
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(socket,resolve);});
  const request={op:'reconcile',reservation_id:'reservation:fixture'};
  assert.deepEqual(await sendIssuerRequest(request,{socket}),previous);
  reply=observed;
  const rejected=await sendIssuerRequest(request,{socket});
  assert.equal(rejected.ok,false);assert.equal(rejected.accounting_complete,false);
  assert.equal(rejected.error,'trusted_broker_receipt_required');
 }finally{await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});
