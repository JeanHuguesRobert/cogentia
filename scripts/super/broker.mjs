#!/usr/bin/env node
// Generic super scripts require canonical COP effect admissions. The node owner may
// separately delegate a fixed-function OS operation, never arbitrary root shell.
import fs from 'node:fs';
import net from 'node:net';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {hostname} from 'node:os';
import {fileURLToPath} from 'node:url';
const socket=process.env.COGENTIA_SUPER_SOCKET||'/run/cogentia-super/broker.sock';
const COP=process.env.COGENTIA_SUPER_COP||'/var/lib/cogentia/cop/john-root-v1.sqlite';
const audit=process.env.COGENTIA_SUPER_AUDIT||'/var/lib/cogentia-super/audit.jsonl';
const localNode=process.env.COGENTIA_SUPER_NODE_ID||'node:fracta2';
const sha=s=>'sha256:'+createHash('sha256').update(s).digest('hex');
const stable=v=>v==null?'null':typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?
  '['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const fail=error=>({ok:false,error});
const log=v=>fs.appendFileSync(audit,JSON.stringify({...v,at:new Date().toISOString()})+'\n',{mode:0o600});
export function executionArguments(script,euid=process.getuid?.()){
  return euid===0?['sudo',['-n','-u','ubuntu','--','/bin/sh','-c',script]]:['/bin/sh',['-c',script]];
}
export function effectHash(r){
  return sha(stable({capability:'host.process.run',target:r.target,command:r.script,
    args:[],timeout_ms:r.timeout_ms??120000,execution_mode:'super',provider:r.provider}));
}
/** Never trust a root execution admission writable by the unprivileged script actor.
 * The root-owned state directory is an issuer boundary, not a second mandate.
 * Permission checks are deliberately performed before every reservation.
 */
export function trustedCopStore(pathname, trustedUid=0){
  try{
    const file=fs.lstatSync(pathname),parent=fs.lstatSync(pathname.slice(0,pathname.lastIndexOf('/')));
    return file.isFile()&&!file.isSymbolicLink()&&file.uid===trustedUid&&(file.mode&0o077)===0
      &&parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===trustedUid&&(parent.mode&0o022)===0;
  }catch{return false;}
}
export function claimReservedSuperEffect(r,{store}={}) {
  if(!store || typeof store.transaction!=='function')return null;
  if(!store?.listTopic||!store?.transaction)return null;
  const topic='execution-budget:budget:mandate:jhn:john-root';
  const claimsTopic='privileged-issuer:'+r.reservation_id;
  const events=store.listTopic(topic);
  const event=events.find(e=>e.event_type==='ExecutionBudgetReservation' &&
    e.payload?.reservation?.reservation_id===r.reservation_id);
  if(!event)return null;
  const res=event.payload.reservation;
  const forecast=res.forecasts?.find(f=>f?.kind==='effect_intent');
  const expectedHash=effectHash(r);
  if(res.status!=='reserved'||forecast?.payload_hash!==expectedHash||
    forecast?.target!==r.target||forecast?.provider!==r.provider||
    r.mandate!=='mandate:jhn:john-root'||r.principal!=='principal:jhn'||r.actor!=='agent:jhn')
    return null;
  const settled=events.some(e=>['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type) &&
    e.payload?.reservation_id===r.reservation_id);
  if(settled)return null;
  const result=store.transaction(tx=>{
    const history=tx.listTopic(claimsTopic);
    if(history.some(e=>e.event_type==='PrivilegedEffectClaim')) throw Error('reservation_replay');
    const saved=tx.append({
      event_type:'PrivilegedEffectClaim',
      topic:{id:claimsTopic,seq:history.length+1},
      actor_ref:r.actor,subject_ref:r.reservation_id,mandate_ref:r.mandate,
      visibility:'restricted',epistemic_status:'observed',
      idempotency_key:'privileged-effect:'+r.reservation_id,
      payload:{
        effect_hash:expectedHash,budget_reservation_id:r.reservation_id,
        mandate_ref:r.mandate,mandate_version:forecast.mandate_version,
        principal_ref:r.principal,actor_ref:r.actor,target:r.target,provider:r.provider,
        verification:'verified_standing_mandate'
      }
    });
    if(!saved?.ok||saved.duplicate)throw Error('reservation_claim_failed');
    return saved.event;
  });
  if(!result.ok)throw Error(result.error||'reservation_claim_failed');
  return {
    reservation_id:r.reservation_id,
    mandate:r.mandate,
    payload_hash:expectedHash,
    claim_event_id:result.value.event_id
  };
}
function execute(script,timeout){
  return new Promise(resolve=>{
    const [bin,args]=executionArguments(script);
    let timedOut=false,timer,child;
    child=execFile('setsid',[bin,...args],{timeout:0,maxBuffer:262144,encoding:'utf8'},(e,stdout,stderr)=>{
      clearTimeout(timer);
      if(e?.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER')kill();
      resolve({ok:!e&&!timedOut,exit_code:typeof e?.code==='number'?e.code:e?null:0,
        timeout:timedOut,output_truncated:e?.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER',
        stdout,stderr,error:e?.message||null});
    });
    const kill=()=>{try{process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')throw e;}};
    timer=setTimeout(()=>{timedOut=true;kill();},timeout);
  });
}
export async function handle(r){
  if(r?.op==='living-book.publish'){
    if(process.geteuid?.()!==0)return {...fail('protected_publication_executor_required'),effect_state:'not_dispatched'};
    const base='/usr/local/libexec/cogentia-super',worker=base+'/publish-living-book-owner.py';
    try{
      const dir=fs.lstatSync(base),file=fs.lstatSync(worker);
      if(!dir.isDirectory()||dir.uid!==0||(dir.mode&0o022)||!file.isFile()||file.uid!==0||(file.mode&0o022))
        return {...fail('protected_publication_executor_required'),effect_state:'not_dispatched'};
    }catch{return {...fail('protected_publication_executor_required'),effect_state:'not_dispatched'};}
    const reply=await new Promise(resolve=>execFile('/usr/bin/python3',['-I',worker,JSON.stringify(r)],
      {timeout:135000,maxBuffer:65536,encoding:'utf8'},(e,stdout)=>{
        if(e)return resolve({...fail('publication_outcome_unknown'),effect_state:'uncertain'});
        try{resolve(JSON.parse(stdout));}catch{resolve({...fail('publication_outcome_unknown'),effect_state:'uncertain'});}
      }));
    if(typeof r.book_id==='string'&&/^[a-z0-9][a-z0-9-]{0,80}$/.test(r.book_id)&&
       typeof r.release==='string'&&/^[a-z0-9-]{1,160}$/.test(r.release)&&
       typeof r.receipt_sha256==='string'&&/^[a-f0-9]{64}$/.test(r.receipt_sha256))
      log({event:'living_book_publication',book_id:r.book_id,release:r.release,
        receipt_sha256:r.receipt_sha256,ok:reply.ok===true,effect_state:reply.effect_state});
    return reply;
  }
  if(r?.op==='service.deploy'||r?.op==='service.restart'||r?.op==='service.collect'){
    if(process.geteuid?.()!==0)return fail('protected_deploy_executor_required');
    const {deployFromProtectedBroker}=await import('./service-deploy.mjs');
    return deployFromProtectedBroker(r);
  }
  if(r?.op==='reconcile'){
    if(process.geteuid?.()!==0)return fail('root_reconciliation_unavailable');
    try{
      const {reconcileRootEffect}=await import('file:///usr/local/libexec/cogentia-super/issuer/repos/cogentia/scripts/super/root-effect-reconcile.mjs');
      return reconcileRootEffect({reservation_id:r.reservation_id,authorization_id:r.authorization_id});
    }catch(e){log({event:'cop_reconciliation_unavailable',reason:e.code||'uninstalled'});return fail('root_reconciliation_unavailable');}
  }
  if(r?.op==='prepare'){
    if(process.geteuid?.()!==0)return fail('root_issuer_unavailable');
    try{
      const {prepareRootSuper}=await import('file:///usr/local/libexec/cogentia-super/issuer/repos/cogentia/scripts/super/root-super-prepare.mjs');
      return prepareRootSuper({command:r.command,recovery_ref:r.recovery_ref});
    }catch(e){log({event:'cop_prepare_unavailable',reason:e.code||'uninstalled'});return fail('root_issuer_unavailable');}
  }
  if(r?.op==='issue'){
    if(process.geteuid?.()!==0)return fail('root_issuer_unavailable');
    // Only the broker imports this pinned root-owned module. No paths, issuer
    // flags, key material or callback functions may be supplied by the client.
    try{
      const {issueRootApprovedEffect}=await import('file:///usr/local/libexec/cogentia-super/issuer/repos/cogentia/scripts/super/root-principal-effect-issue.mjs');
      return issueRootApprovedEffect({proposal:r.proposal,signature:r.signature});
    }catch(e){log({event:'cop_issuer_unavailable',reason:e.code||'uninstalled'});return fail('root_issuer_unavailable');}
  }
  if(r?.op!=='run')return fail('unsupported_operation');
  if(r.execution_mode!=='super')return fail('explicit_super_required');
  if(typeof r.script!=='string'||!r.script.trim()||Buffer.byteLength(r.script)>32768)return fail('invalid_script');
  if(!Number.isInteger(r.timeout_ms??120000)||(r.timeout_ms??120000)<1||(r.timeout_ms??120000)>120000)return fail('invalid_timeout');
  if(!r.reservation_id||!r.actor||!r.principal||!r.mandate||!r.target||!r.provider)return fail('cop_context_required');
  let permit;
  let storeHandle;
  try{
    const {createSqliteCopEventStore}=await import('../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js');
    storeHandle=createSqliteCopEventStore(COP);
    permit=claimReservedSuperEffect(r,{store:storeHandle});
  }catch(e){
    log({event:'cop_error',reason:e.code||'store_error',message:String(e?.message||e)});
    try{storeHandle?.close()}catch{}
    return fail(e?.message==='reservation_replay'?'cop_reservation_denied':'cop_store_unavailable');
  } finally {
    try{storeHandle?.close()}catch{}
  }
  if(!permit){log({event:'cop_denied',reservation_id:r.reservation_id});return fail('cop_reservation_denied');}
  const result=await execute(r.script,r.timeout_ms??120000);
  log({event:'effect_result',reservation_id:permit.reservation_id,payload_hash:permit.payload_hash,
    ok:result.ok,exit_code:result.exit_code,timeout:result.timeout});
  let receipt=null;
  try{
    const {reconcileRootEffect}=await import('file:///usr/local/libexec/cogentia-super/issuer/repos/cogentia/scripts/super/root-effect-reconcile.mjs');
    receipt=reconcileRootEffect({reservation_id:permit.reservation_id});
    if(!receipt.ok)log({event:'cop_settlement_pending',reservation_id:permit.reservation_id,error:receipt.error});
  }catch(e){log({event:'cop_settlement_pending',reservation_id:permit.reservation_id,error:'issuer_unavailable'});}
  return {...result,reservation_id:permit.reservation_id,mandate:permit.mandate,
    payload_hash:permit.payload_hash,node:hostname(),cop_reserved:true,claim_event_id:permit.claim_event_id,
    cop_receipt:receipt||null};

}
async function serve(){
  if(process.getuid?.()!==0)throw Error('broker requires root');
  fs.mkdirSync(socket.slice(0,socket.lastIndexOf('/')),{recursive:true});
  try{fs.unlinkSync(socket);}catch(e){if(e.code!=='ENOENT')throw e;}
  const server=net.createServer(conn=>{
    let body='',answered=false;
    conn.setTimeout(150000,()=>conn.destroy());
    conn.on('data',async chunk=>{
      if(answered)return;
      body+=chunk.toString('utf8');
      if(body.length>65536){answered=true;conn.end(JSON.stringify(fail('request_too_large'))+'\n');return;}
      const index=body.indexOf('\n');
      if(index<0)return;answered=true;
      let response;
      try{response=await handle(JSON.parse(body.slice(0,index)));}
      catch(e){
        response=fail('broker_error');
        try{log({event:'error',reason:e?.code||'unexpected',message:String(e?.message||e)})}catch{}
      }
      conn.end(JSON.stringify(response)+'\n');
    });
    conn.on('error',()=>{});
  });
  server.listen(socket,()=>{
    fs.chownSync(socket,0,process.getgid());
    fs.chmodSync(socket,0o660);
    process.stdout.write('broker listening '+socket+'\n');
  });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
  if(process.argv[2]==='serve')await serve();
  else{console.error('usage: broker.mjs serve (COP is sole authority)');process.exitCode=2;}
}
