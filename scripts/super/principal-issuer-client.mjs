#!/usr/bin/env node
/** Non-authoritative transport for the root broker. No key, sudo or admission mint. */
import fs from 'node:fs';
import net from 'node:net';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {settleAccountingReceipt} from './root-effect-reconcile.mjs';
const SOCKET='/run/cogentia-super/broker.sock';
const COP='/var/lib/cogentia/cop/john-root-v1.sqlite';
// Only the existing fixed, owner-controlled socket can deliver accounting
// observations to the canonical writer. Test sockets cannot settle live COP.
export function trustedAccountingSocket(socket){
 if(socket!==SOCKET)return false;
 try{const dir=fs.lstatSync('/run/cogentia-super'),sock=fs.lstatSync(socket);
  return dir.isDirectory()&&!dir.isSymbolicLink()&&dir.uid===0&&(dir.mode&0o022)===0&&
   sock.isSocket()&&!sock.isSymbolicLink()&&sock.uid===0&&(sock.mode&0o007)===0;
 }catch{return false;}
}
export function settleBrokerObservation(observation,{socket,wasTrusted,reservation_id,authorization_id}={}){
 const deny=error=>({ok:false,accounting_complete:false,error});
 if(!wasTrusted||!trustedAccountingSocket(socket))return deny('trusted_broker_receipt_required');
 if(observation?.ok!==true||observation.phase!=='ROOT_RECEIPT_OBSERVED'||observation.accounting_complete!==false||
  (!reservation_id&&!authorization_id)||
  (reservation_id&&observation.receipt?.reservation_id!==reservation_id)||
  (authorization_id&&observation.receipt?.historical_authorization_id!==authorization_id))return deny('broker_receipt_binding_invalid');
 let store;
 try{const file=fs.lstatSync(COP);
  if(process.geteuid?.()===0||!file.isFile()||file.isSymbolicLink()||file.uid!==process.geteuid?.()||(file.mode&0o077)!==0)
   return deny('canonical_accounting_owner_required');
  store=createSqliteCopEventStore(COP,{guardBudgetHistory:true});
  return settleAccountingReceipt({store,receipt:observation.receipt});
 }catch{return deny('canonical_accounting_unavailable');}finally{try{store?.close();}catch{}}
}
export function buildIssuerRequest(argv){
 const [op,a,b]=argv;
 if(op==='issue'){
  if(!a||!b)return null;
  return {op,proposal:JSON.parse(fs.readFileSync(a,'utf8')),
   signature:fs.readFileSync(b,'utf8')};
 }
 if(op==='reconcile'){
  if(!a||b)return null;return /^sea_[0-9a-f-]{36}$/.test(a)?{op,authorization_id:a}:{op,reservation_id:a};
 }
 if(op==='prepare'){
  if(!a||!b)return null;
  return {op,command:a,recovery_ref:b};
 }
 if(op==='run'){
  if(!a||!b)return null;
  const proposal=JSON.parse(fs.readFileSync(b,'utf8'));
  const effect=proposal.effect;
  if(!effect||proposal.kind!=='cogentia.super-effect-proposal/v1')return null;
  return {op,reservation_id:a,execution_mode:'super',script:effect.command,
    actor:proposal.actor_ref,principal:proposal.principal_ref,mandate:proposal.mandate_ref,
    target:effect.target,provider:effect.provider,timeout_ms:effect.timeout_ms};
 }
 return null;
}
export function sendIssuerRequest(request,{socket=SOCKET,timeout_ms=25000}={}){
 if(!request||JSON.stringify(request).length>60000)return Promise.resolve({ok:false,error:'invalid_request'});
 return new Promise(resolve=>{
  const wasTrusted=request.op==='reconcile'&&trustedAccountingSocket(socket);
  const conn=net.createConnection(socket);let body='',done=false;
  const finish=r=>{if(done)return;done=true;conn.destroy();
   if(request.op==='reconcile'&&r?.phase==='ROOT_RECEIPT_OBSERVED')
    r=settleBrokerObservation(r,{socket,wasTrusted,reservation_id:request.reservation_id,authorization_id:request.authorization_id});
   resolve(r);};
  conn.setTimeout(timeout_ms,()=>finish({ok:false,error:'issuer_transport_timeout'}));
  conn.on('connect',()=>conn.write(JSON.stringify(request)+'\n'));
  conn.on('data',part=>{body+=part.toString();if(body.length>600000)return finish({ok:false,error:'issuer_response_too_large'});
   const n=body.indexOf('\n');if(n>=0){try{finish(JSON.parse(body.slice(0,n)));}catch{finish({ok:false,error:'invalid_broker_response'});}}
  });
  conn.on('end',()=>finish({ok:false,error:'issuer_connection_closed'}));
  conn.on('error',e=>finish({ok:false,error:e.code||'issuer_transport_error'}));
 });
}
if(process.argv[1]&&import.meta.url==='file://'+process.argv[1]){
 try{
  const request=buildIssuerRequest(process.argv.slice(2));
  if(!request){process.stderr.write('usage: client prepare COMMAND RECOVERY_REF | issue PROPOSAL SIG | run RESERVATION_ID SIGNED_PROPOSAL | reconcile RESERVATION_OR_HISTORICAL_ID\n');process.exitCode=2;}
  else{const answer=await sendIssuerRequest(request);process.stdout.write(JSON.stringify(answer)+'\n');if(!answer.ok)process.exitCode=1;}
 }catch{process.stderr.write('issuer_request_invalid\n');process.exitCode=2;}
}
