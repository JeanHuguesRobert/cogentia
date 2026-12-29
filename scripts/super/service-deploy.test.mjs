import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {executeServiceDeploy,validateDeployRequest,validateOwnerPolicy,deploymentConfig,safeUnit,runtimeHardened,SERVICE,ONA_SERVICE,serviceDescriptor,releaseValid} from './service-deploy.mjs';
import {handle} from './broker.mjs';
const a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40);
const dir=r=>'/srv/cogentia/releases/mcp-cogentia/'+r+'/cogentia';
const legacy=r=>deploymentConfig(r).split('NoNewPrivileges=')[0];
const request=(revision=b,id='deploy-0001')=>({op:'service.deploy',service:SERVICE,revision,request_id:id});
function fixture({allow=true,healthy=true,failureKnown=true,prepared=true,oldHardened=false,unsafe=false,privilegedExec=false,revoke=false,service=SERVICE,checkoutBaseline=false}={}){
  const descriptor=serviceDescriptor(service);
  const serviceDir=r=>descriptor.base+'/'+r+'/'+descriptor.repo;
  const entry=descriptor.entry;
  let revision=a,config=oldHardened?deploymentConfig(a,service):deploymentConfig(a,service).split('NoNewPrivileges=')[0],pid=123,locked=false,checks=0;
  const receipts=new Map(),calls=[];
  const inspect=()=>({User:unsafe?'root':'ubuntu',NoNewPrivileges:config.includes('NoNewPrivileges=yes')?'yes':'no',
    CapabilityBoundingSet:config.includes('CapabilityBoundingSet=')?'':'cap_sys_admin',
    AmbientCapabilities:'',WorkingDirectory:checkoutBaseline?'/srv/cogentia/repos/operium':serviceDir(revision),
    ExecStart:'{ path=/usr/local/bin/node ; argv[]=/usr/local/bin/node '+serviceDir(revision)+'/'+entry+' ; ignore_errors=no ; }',
    ExecStartEx:'{ path=/usr/local/bin/node ; argv[]=/usr/local/bin/node '+serviceDir(revision)+'/'+entry+' ; flags='+(privilegedExec?'privileged':'')+' ; start_time=[n/a] ; }',
    MainPID:String(pid),ActiveState:'active'});
  const adapter={
    authorized:()=>allow&&(!revoke||++checks<3),inspect,
    releaseValid:r=>r===a||(prepared&&[b,c].includes(r)),
    failureStateKnown:()=>failureKnown,
    readReceipt:id=>receipts.get(id)||null,
    saveReceipt:r=>{receipts.set(r.request_id,{...r});},
    lock:()=>{if(locked)return false;locked=true;return true;},
    unlock:()=>{locked=false;},
    readConfig:()=>config,
    writeConfig:c=>{calls.push('write');config=c;revision=/releases\/[^/]+\/([a-f0-9]{40})/.exec(c)[1];},
    reload:()=>calls.push('reload'),
    restart:()=>{calls.push('restart');pid++;},
    verify:r=>{calls.push('verify:'+r);return r===b?healthy:true;}
  };
  return {adapter,calls,inspect,locked:()=>locked,receipts};
}
test('owner policy is exact; untrusted request fields, shell and service denied',()=>{
  assert.equal(validateDeployRequest(request()),true);
  for(const x of [{service:'ssh.service'},{revision:'../../etc/passwd'},{revision:b+';id'},
    {command:'sudo id'},{actor:'agent:jhn'},{request_id:'../x'},{op:'run'}]){
    assert.equal(validateDeployRequest({...request(),...x}),false);
  }
  const policy={schema:'cogentia.service-deploy.owner-policy/v1',enabled:true,service:SERVICE,
    target:'node:fracta2',authority:'node-owner-local-role',socket_gid:1001};
  assert.equal(validateOwnerPolicy(policy,1001),true);
  assert.equal(validateOwnerPolicy({...policy,enabled:false},1001),false);
  assert.equal(validateOwnerPolicy(policy,1002),false);
});
test('default disabled; no effect without owner delegation',async()=>{
  const f=fixture({allow:false});
  assert.equal((await executeServiceDeploy(request(),f.adapter)).error,'owner_delegation_required');
  assert.deepEqual(f.calls,[]);
});
test('fixed deployment hardens service, verifies receipt and idempotent retry',async()=>{
  const f=fixture();
  const r=await executeServiceDeploy(request(),f.adapter);
  assert.equal(r.ok,true);
  assert.equal(r.previous_revision,a);
  assert.equal(r.state,'verified');
  assert.equal(safeUnit(f.inspect(),b,{hardened:true}),true);
  assert.deepEqual(f.calls,['write','reload','restart','verify:'+b]);
  const duplicate=await executeServiceDeploy(request(),f.adapter);
  assert.equal(duplicate.duplicate,true);
  assert.deepEqual(f.calls,['write','reload','restart','verify:'+b]);
  assert.equal((await executeServiceDeploy(request(a),f.adapter)).error,'deployment_request_id_conflict');
});
test('same hardened revision verifies without restart',async()=>{
  const f=fixture({oldHardened:true});
  const r=await executeServiceDeploy(request(a),f.adapter);
  assert.equal(r.ok,true);assert.equal(r.unchanged,true);assert.equal(r.executed,false);
  assert.deepEqual(f.calls,['verify:'+a]);
});
test('same legacy revision is hardened before any restart',async()=>{
  const f=fixture();
  const r=await executeServiceDeploy(request(a),f.adapter);
  assert.equal(r.ok,true);assert.equal(r.executed,true);
  assert.equal(safeUnit(f.inspect(),a,{hardened:true}),true);
});
test('unknown revision and root service rejected without effect',async()=>{
  for(const options of [{prepared:false},{unsafe:true},{privilegedExec:true}]){
    const f=fixture(options);
    assert.equal((await executeServiceDeploy(request(),f.adapter)).ok,false);
    assert.deepEqual(f.calls,[]);
  }
});
test('revocation before dispatch denies without effect',async()=>{
  const f=fixture({revoke:true});
  assert.equal((await executeServiceDeploy(request(),f.adapter)).error,'owner_delegation_required');
  assert.deepEqual(f.calls,[]);
});
test('failed health leaves new revision and admits forward correction',async()=>{
  const f=fixture({healthy:false});
  const r=await executeServiceDeploy(request(),f.adapter);
  assert.equal(r.ok,false);assert.equal(r.state,'forward_repair_required');
  assert.equal(r.recovery_mode,'forward_only');assert.equal(r.observed_revision,b);
  assert.equal(safeUnit(f.inspect(),b,{hardened:true}),true);
  assert.deepEqual(f.calls,['write','reload','restart','verify:'+b]);
  assert.equal(f.locked(),false);
  const duplicate=await executeServiceDeploy(request(),f.adapter);
  assert.equal(duplicate.duplicate,true);
  const repaired=await executeServiceDeploy(request(c,'deploy-0002'),f.adapter);
  assert.equal(repaired.ok,true);assert.equal(repaired.previous_revision,b);
  assert.equal(safeUnit(f.inspect(),c,{hardened:true}),true);
  assert.deepEqual(f.calls,['write','reload','restart','verify:'+b,'write','reload','restart','verify:'+c]);
});
test('known stopped revision is eligible for forward repair',async()=>{
  const f=fixture({healthy:false});
  const inspect=f.adapter.inspect;
  f.adapter.inspect=()=>({...inspect(),ActiveState:'failed',MainPID:'0'});
  const r=await executeServiceDeploy(request(),f.adapter);
  assert.equal(r.state,'forward_repair_required');assert.equal(r.observed_pid,'0');
  assert.equal(f.locked(),false);
});
test('uncertain failed effect preserves lock; no rollback and no new dispatch',async()=>{
  const f=fixture({healthy:false,failureKnown:false});
  const r=await executeServiceDeploy(request(),f.adapter);
  assert.equal(r.state,'attention_required');assert.equal(r.effect_state,'uncertain');
  assert.equal(f.locked(),true);
  assert.deepEqual(f.calls,['write','reload','restart','verify:'+b]);
  assert.equal((await executeServiceDeploy(request(c,'deploy-0002'),f.adapter)).error,'deployment_busy_or_reconciliation_required');
});
test('failed config write before observable activation retains the lock',async()=>{
  const f=fixture();
  f.adapter.writeConfig=()=>{throw Error('write failed');};
  const r=await executeServiceDeploy(request(),f.adapter);
  assert.equal(r.state,'attention_required');assert.equal(f.locked(),true);
  assert.equal(safeUnit(f.inspect(),a),true);
});
test('existing broker refuses deployment in unprivileged fixture; no authority created',async()=>{
  if(process.geteuid()!==0)assert.equal((await handle(request())).error,'protected_deploy_executor_required');
});

test('live process must retain the unprivileged UID and empty capability sets',()=>{
  const status='Uid:\t1001\t1001\t1001\t1001\nNoNewPrivs:\t1\nCapEff:\t0000000000000000\nCapBnd:\t0000000000000000';
  assert.equal(runtimeHardened(status,1001),true);
  assert.equal(runtimeHardened(status.replace('NoNewPrivs:\t1','NoNewPrivs:\t0'),1001),false);
  assert.equal(runtimeHardened(status.replace('1001','0'),1001),false);
  assert.equal(runtimeHardened(status.replace('CapBnd:\t0000000000000000','CapBnd:\t0000000000000001'),1001),false);
});
test('failed terminal receipt keeps the deployment lock for reconciliation',async()=>{
  const f=fixture({healthy:false});
  const save=f.adapter.saveReceipt;
  f.adapter.saveReceipt=r=>{if(r.state==='forward_repair_required')throw Error('receipt storage unavailable');save(r);};
  await assert.rejects(executeServiceDeploy(request(),f.adapter),/receipt storage unavailable/);
  assert.equal(f.locked(),true);
});

test('receipt committed just before lock acquisition is never executed again',async()=>{
  const f=fixture();
  const lock=f.adapter.lock;
  f.adapter.lock=id=>{
    const result=lock(id);
    f.receipts.set(id,{request_id:id,service:SERVICE,revision:b,state:'rolled_back',ok:false,executed:true});
    return result;
  };
  const result=await executeServiceDeploy(request(),f.adapter);
  assert.equal(result.duplicate,true);
  assert.equal(result.state,'rolled_back');
  assert.deepEqual(f.calls,[]);
  assert.equal(f.locked(),false);
});


const onaRequest=(revision=b,id='deploy-ona-001')=>({...request(revision,id),service:ONA_SERVICE});
test('ONA has a separate fixed descriptor and owner delegation; MCP policy never grants ONA',()=>{
  const policy={schema:'cogentia.service-deploy.owner-policy/v1',enabled:true,service:SERVICE,
    target:'node:fracta2',authority:'node-owner-local-role',socket_gid:1001};
  assert.equal(validateDeployRequest(onaRequest()),true);
  assert.equal(validateDeployRequest({...onaRequest(),service:['operium-node-agent.service']}),false);
  assert.equal(validateDeployRequest({...onaRequest(),health:'http://attacker.invalid/'}),false);
  assert.equal(validateOwnerPolicy(policy,1001,ONA_SERVICE),false);
  assert.equal(validateOwnerPolicy({...policy,service:ONA_SERVICE},1001,ONA_SERVICE),true);
  assert.equal(validateOwnerPolicy({...policy,service:ONA_SERVICE},1001,SERVICE),false);
  assert.notEqual(serviceDescriptor(SERVICE).policy,serviceDescriptor(ONA_SERVICE).policy);
  assert.notEqual(serviceDescriptor(SERVICE).drop,serviceDescriptor(ONA_SERVICE).drop);
});
test('ONA refuses mutable checkout or unhardened initial baseline; owner migration is separate',async()=>{
  for(const options of [{oldHardened:false},{oldHardened:true,checkoutBaseline:true}]){
    const f=fixture({...options,service:ONA_SERVICE});
    const r=await executeServiceDeploy(onaRequest(),f.adapter);
    assert.equal(r.error,options.checkoutBaseline?'living_code_uses_restart':'unexpected_service_configuration');
    assert.deepEqual(f.calls,[]);
  }
});
test('ONA deploys and repairs forward through same engine, preserving scoped receipt and isolation',async()=>{
  const f=fixture({service:ONA_SERVICE,oldHardened:true});
  const r=await executeServiceDeploy(onaRequest(),f.adapter);
  assert.equal(r.ok,true);assert.equal(r.service,ONA_SERVICE);
  assert.equal(safeUnit(f.inspect(),b,{hardened:true,service:ONA_SERVICE}),true);
  assert.equal((await executeServiceDeploy(onaRequest(),f.adapter)).duplicate,true);
  assert.equal((await executeServiceDeploy(request(b,'deploy-ona-001'),f.adapter)).error,'deployment_request_id_conflict');
  const g=fixture({service:ONA_SERVICE,oldHardened:true,healthy:false});
  const failed=await executeServiceDeploy(onaRequest(),g.adapter);
  assert.equal(failed.state,'forward_repair_required');assert.equal(failed.observed_revision,b);
  assert.equal(safeUnit(g.inspect(),b,{hardened:true,service:ONA_SERVICE}),true);
  assert.equal((await executeServiceDeploy(onaRequest(c,'deploy-ona-002'),g.adapter)).ok,true);
});


test('release tree check uses the selected repository and exact marker on disk',()=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'service-deploy-release-'));
  try{
    for(const service of [SERVICE,ONA_SERVICE]){
      const d={...serviceDescriptor(service),base:path.join(base,service)};
      const dir=path.join(d.base,a,d.repo),entry=path.join(dir,d.entry);
      fs.mkdirSync(path.dirname(entry),{recursive:true});
      fs.writeFileSync(entry,'// fixture');
      fs.writeFileSync(path.join(dir,'REVISION'),a+'\n');
      assert.equal(releaseValid(a,d),true);
      assert.equal(releaseValid(b,d),false);
      fs.writeFileSync(path.join(dir,'REVISION'),b+'\n');
      assert.equal(releaseValid(a,d),false);
      fs.writeFileSync(path.join(dir,'REVISION'),a+'\n');
      fs.renameSync(entry,entry+'.real');
      fs.symlinkSync(entry+'.real',entry);
      assert.equal(releaseValid(a,d),false);
    }
  }finally{fs.rmSync(base,{recursive:true,force:true});}
});

test('consent deployment is independently delegated and hardens legacy slot',async()=>{
 const service='cogentia-jhn-consent.service',d=serviceDescriptor(service);
 const policy={schema:'cogentia.service-deploy.owner-policy/v1',enabled:true,service,target:'node:fracta2',authority:'node-owner-local-role',socket_gid:1001};
 assert.equal(validateOwnerPolicy(policy,1001,service),true);
 assert.equal(validateOwnerPolicy(policy,1001,SERVICE),false);
 assert.equal(validateOwnerPolicy(policy,1001,ONA_SERVICE),false);
 assert.equal(d.healthy({ok:true,service:'cogentia-jhn-consent'}),true);
 assert.equal(d.healthy({ok:true,service:'other'}),false);
 const f=fixture({service});const r=await executeServiceDeploy({...request(),service},f.adapter);
 assert.equal(r.ok,true);assert.equal(safeUnit(f.inspect(),b,{hardened:true,service}),true);
});

test('explicit restart does not prepare a release or rewrite systemd',async()=>{
  const {executeServiceRestart}=await import('./service-deploy.mjs');
  const f=fixture({oldHardened:true});
  const r={op:'service.restart',service:SERVICE,request_id:'restart-0001'};
  f.adapter.verify=dir=>{f.calls.push('health:'+dir);return true;};
  const first=await executeServiceRestart(r,f.adapter);
  assert.equal(first.ok,true);assert.equal(first.new_pid,'124');
  assert.deepEqual(f.calls,['restart','health:'+dir(a)]);
  assert.equal((await executeServiceRestart(r,f.adapter)).duplicate,true);
  assert.equal(f.calls.length,2);
  assert.equal((await executeServiceRestart({...r,command:'id'},f.adapter)).ok,false);
});
test('explicit restart denies absent delegation and unsafe execution identity',async()=>{
  const {executeServiceRestart}=await import('./service-deploy.mjs');
  const r={op:'service.restart',service:SERVICE,request_id:'restart-0002'};
  for(const options of [{allow:false},{unsafe:true},{privilegedExec:true}]){
    const f=fixture({oldHardened:true,...options});assert.equal((await executeServiceRestart(r,f.adapter)).ok,false);assert.deepEqual(f.calls,[]);
  }
});


test('explicit restart retains lock for ambiguous process state and never repeats the ticket',async()=>{
  const {executeServiceRestart}=await import('./service-deploy.mjs');
  const f=fixture({oldHardened:true,failureKnown:false});
  f.adapter.verify=()=>false;
  const r={op:'service.restart',service:SERVICE,request_id:'restart-0003'};
  const result=await executeServiceRestart(r,f.adapter);
  assert.equal(result.state,'attention_required');assert.equal(f.locked(),true);
  assert.equal((await executeServiceRestart(r,f.adapter)).duplicate,true);
  assert.equal((await executeServiceRestart({...r,request_id:'restart-0004'},f.adapter)).ok,false);
  assert.deepEqual(f.calls,['restart']);
});
test('explicit restart distinguishes known failed health from unobserved restart',async()=>{
  const {executeServiceRestart}=await import('./service-deploy.mjs');
  const r={op:'service.restart',service:SERVICE,request_id:'restart-0005'};
  const failed=fixture({oldHardened:true});failed.adapter.verify=()=>false;
  assert.equal((await executeServiceRestart(r,failed.adapter)).state,'forward_repair_required');
  assert.equal(failed.locked(),false);
  const unchanged=fixture({oldHardened:true});unchanged.adapter.restart=()=>{};unchanged.adapter.verify=()=>true;
  assert.equal((await executeServiceRestart(r,unchanged.adapter)).state,'attention_required');
  assert.equal(unchanged.locked(),true);
});
test('explicit restart refuses an unprepared release or unexpected drop-in',async()=>{
  const {executeServiceRestart}=await import('./service-deploy.mjs');
  const r={op:'service.restart',service:SERVICE,request_id:'restart-0006'};
  const missing=fixture({oldHardened:true});missing.adapter.releaseValid=()=>false;
  assert.equal((await executeServiceRestart(r,missing.adapter)).error,'release_not_prepared');
  const altered=fixture({oldHardened:true});altered.adapter.readConfig=()=> 'unexpected';
  assert.equal((await executeServiceRestart(r,altered.adapter)).error,'unexpected_release_dropin');
  assert.deepEqual(missing.calls,[]);assert.deepEqual(altered.calls,[]);
});

import {validateCollectionRequest,executeReleaseCollection} from './service-deploy.mjs';
test('collection has exact request shape, distinct owner decision and existing deployment lock',async()=>{
 const r={op:'service.collect',service:SERVICE,request_id:'ona-gc-'+a+'-1797066000000'};
 assert.equal(validateCollectionRequest(r),true);
 for(const x of [{service:ONA_SERVICE},{path:'/tmp'},{command:'id'},{request_id:'../unsafe'},{revision:a}])
  assert.equal(validateCollectionRequest({...r,...x}),false);
 const f=fixture({oldHardened:true});
 let calls=0;
 f.adapter.collect=async (id,hooks)=>{calls++;assert.equal(id,r.request_id);assert.equal(f.locked(),true);await hooks.onReady();await hooks.onIntent('a'.repeat(64));return {gone:true,terminated:true,code:0,result:{ok:true,state:'verified',active:a,complete:false,removed:2,reclaimed_bytes:100,receipt:'/srv/cogentia/state/maintenance/mcp-gc-20261212T120000Z-123.jsonl'}};};
 const denied=await executeReleaseCollection(r,{...f.adapter,authorized:()=>false});
 assert.equal(denied.error,'owner_collection_delegation_required');assert.equal(calls,0);
 assert.equal(f.adapter.lock(),true);
 assert.equal((await executeReleaseCollection(r,f.adapter)).error,'deployment_busy_or_reconciliation_required');
 f.adapter.unlock();
 const done=await executeReleaseCollection(r,f.adapter);
 assert.equal(done.ok,true);assert.equal(done.removed,2);assert.equal(f.locked(),false);
 assert.equal((await executeReleaseCollection(r,f.adapter)).duplicate,true);assert.equal(calls,1);
 assert.deepEqual(f.calls,[]);
});
test('collection does not hide a changed active revision or uncertain worker exit',async()=>{
 const r={op:'service.collect',service:SERVICE,request_id:'ona-gc-'+a+'-1797066000001'};
 const f=fixture({oldHardened:true});
 f.adapter.collect=async()=>({terminated:false,code:null});
 const done=await executeReleaseCollection(r,f.adapter);
 assert.equal(done.state,'attention_required');assert.equal(f.locked(),true);
 const g=fixture({oldHardened:true});
 g.adapter.collect=async()=>{throw Error('must not dispatch')};
 assert.equal((await executeReleaseCollection({...r,request_id:'ona-gc-'+b+'-1797066000001'},g.adapter)).error,'collection_active_revision_changed');
 assert.equal(g.locked(),false);
});
test('collection busy and clean worker error release exclusion without restart',async()=>{
 const r={op:'service.collect',service:SERVICE,request_id:'ona-gc-'+a+'-1797066000002'};
 const f=fixture({oldHardened:true});
 f.adapter.collect=async(id,hooks)=>{await hooks.onReady();return {gone:true,terminated:true,code:0,result:{ok:false,state:'busy',removed:0,reason:'scan_budget_exhausted'}};};
 assert.equal((await executeReleaseCollection(r,f.adapter)).state,'busy');
 assert.equal(f.locked(),false);
 f.adapter.collect=async(id,hooks)=>{await hooks.onReady();return {gone:true,terminated:true,code:1};};
 assert.equal((await executeReleaseCollection({...r,request_id:'ona-gc-'+a+'-1797066000003'},f.adapter)).state,'deferred_interrupted');
 assert.equal(f.locked(),false);assert.deepEqual(f.calls,[]);
});

test('ONA collection uses a distinct request namespace and owner policy without restart',async()=>{
 const r={op:'service.collect',service:ONA_SERVICE,request_id:'ona-self-gc-'+a+'-1797066000000'};
 assert.equal(validateCollectionRequest(r),true);
 assert.equal(validateCollectionRequest({...r,service:SERVICE}),false);
 const f=fixture({service:ONA_SERVICE,oldHardened:true});
 let calls=0;
 f.adapter.collect=async (id,hooks)=>{calls++;assert.equal(id,r.request_id);assert.equal(f.locked(),true);await hooks.onReady();await hooks.onIntent('a'.repeat(64));return {gone:true,terminated:true,code:0,result:{ok:true,state:'verified',active:a,complete:false,removed:2,reclaimed_bytes:100,receipt:'/srv/cogentia/state/maintenance/ona-self-gc-20261212T120000Z-123.jsonl'}};};
 assert.equal((await executeReleaseCollection(r,{...f.adapter,authorized:()=>false})).error,'owner_collection_delegation_required');
 assert.equal(calls,0);
 const done=await executeReleaseCollection(r,f.adapter);
 assert.equal(done.ok,true);assert.equal(done.service,ONA_SERVICE);assert.equal(done.revision,a);
 assert.match(done.receipt,/ona-self-gc-/);assert.equal(f.locked(),false);
 assert.equal((await executeReleaseCollection(r,f.adapter)).duplicate,true);assert.equal(calls,1);
 assert.deepEqual(f.calls,[]);
});

test('collection timeout is reconciled automatically only before a durable deletion intent and after worker disappearance',async()=>{
 const r={op:'service.collect',service:SERVICE,request_id:'ona-gc-'+a+'-1797066000006'};
 for(const [gone,intent,state] of [[true,false,'deferred_interrupted'],[false,false,'attention_required'],[true,true,'attention_required']]){
  const f=fixture({oldHardened:true});
  f.adapter.collect=async(id,hooks)=>{
   await hooks.onReady();
   if(intent){await hooks.onIntent('d'.repeat(64));assert.equal(f.receipts.get(id).phase,'deletion_authorized');}
   return {gone,terminated:false,code:null,diagnostics:{cause:'timeout',signal:'SIGKILL',exit_code:null,process_group_gone:gone}};
  };
  const result=await executeReleaseCollection(r,f.adapter);
  assert.equal(result.state,state);
  assert.equal(result.worker.cause,'timeout');
  assert.equal(f.locked(),state==='attention_required');
  if(intent)assert.equal(result.plan_sha256,'d'.repeat(64));
  if(state==='deferred_interrupted')assert.equal(result.removed,0);
 }
});
test('nonzero exit after deletion intent retains lock, and false success without intent is refused',async()=>{
 const r={op:'service.collect',service:SERVICE,request_id:'ona-gc-'+a+'-1797066000007'};
 for(const intent of [true,false]){
  const f=fixture({oldHardened:true});
  f.adapter.collect=async(id,hooks)=>{
   await hooks.onReady();if(intent)await hooks.onIntent('a'.repeat(64));
   return {gone:true,terminated:true,code:intent?1:0,result:{ok:true,state:'verified',removed:1,active:a,complete:false,receipt:'/srv/cogentia/state/maintenance/mcp-gc-20261212T120000Z-123.jsonl'}};
  };
  assert.equal((await executeReleaseCollection(r,f.adapter)).state,'attention_required');
  assert.equal(f.locked(),true);
 }
});

import {spawn} from 'node:child_process';
import {superviseCollectionChild} from './service-deploy.mjs';
test('real child phase protocol requires persisted acknowledgement before reporting a deletion',async()=>{
 const id='fixture-ticket',hash='a'.repeat(64),phases=[];
 const source=`console.log(JSON.stringify({phase:'ready',request_id:${JSON.stringify(id)}}));
 console.log(JSON.stringify({phase:'delete',request_id:${JSON.stringify(id)},plan_sha256:${JSON.stringify(hash)}}));
 process.stdin.once('data',b=>{if(b.toString()!==${JSON.stringify('DELETE '+hash+'\n')})process.exit(2);console.log(JSON.stringify({ok:true}));process.exit(0)});`;
 const child=spawn(process.execPath,['-e',source],{detached:true,stdio:['pipe','pipe','ignore']});
 const result=await superviseCollectionChild(child,id,{onReady:()=>phases.push('ready'),onIntent:async h=>{assert.equal(h,hash);phases.push('persisted');}},{timeoutMs:3000,observeGone:()=>true});
 assert.deepEqual(phases,['ready','persisted']);assert.equal(result.result.ok,true);assert.equal(result.terminated,true);
});
test('real timed-out child is killed before effect and produces typed diagnosis',async()=>{
 const id='fixture-timeout';
 const child=spawn(process.execPath,['-e',`console.log(JSON.stringify({phase:'ready',request_id:${JSON.stringify(id)}}));setInterval(()=>{},1000);`],{detached:true,stdio:['pipe','pipe','ignore']});
 let ready=false;
 const r=await superviseCollectionChild(child,id,{onReady:()=>{ready=true;},onIntent:()=>{throw Error('unexpected effect');}},
  {timeoutMs:600,observeGone:pid=>{try{process.kill(-pid,0);return false;}catch(e){return e.code==='ESRCH';}}});
 assert.equal(ready,true);assert.equal(r.diagnostics.cause,'timeout');assert.equal(r.gone,true);assert.equal(r.terminated,false);
});

import {reconcileInterruptedCollection,validRetirementObservation} from './service-deploy.mjs';
function recoveryFixture({service=SERVICE,phase='deletion_authorized',state='attention_required',counts={intact:0,detached:1,absent:0},idle=true,authorized=true}={}){
 const f=fixture({oldHardened:true,service});
 const id=(service===ONA_SERVICE?'ona-self-gc-':'ona-gc-')+a+'-1797066000008';
 const receipt={schema:'cogentia.release-collection.receipt/v1',protocol:'atomic-retirement/v1',
  request_id:id,service,revision:a,previous_pid:'123',phase,state,executed:true,ok:false,error:'collection_outcome_uncertain'};
 if(phase.startsWith('deletion'))receipt.plan_sha256='e'.repeat(64);
 const evidence={schema:'operium.atomic-retirement-observation/v1',request_id:id,plan_sha256:receipt.plan_sha256,
  target:service===ONA_SERVICE?'operium-node-agent':'mcp-cogentia',counts,health:{8765:true,8791:true,8794:true,8796:true}};
 f.adapter.lock();f.receipts.set(id,receipt);
 const calls=[];
 const adapter={...f.adapter,authorized:()=>authorized,idle:()=>idle,
  observe:async hash=>{assert.equal(hash,receipt.plan_sha256);calls.push('observe');return evidence;},
  saveReceipt:async r=>{assert.equal(f.locked(),true);f.receipts.set(id,r);calls.push('save');},
  unlock:async i=>{assert.equal(i,id);assert.ok(f.receipts.get(id).reconciliation);calls.push('unlock');f.adapter.unlock();}};
 return {f,receipt,evidence,adapter,calls,id};
}
test('recovery from durable post-ACK state releases exclusion without replaying deletion',async()=>{
 for(const service of [SERVICE,ONA_SERVICE]){
  const x=recoveryFixture({service});
  assert.equal(await reconcileInterruptedCollection(x.receipt,x.adapter),true);
  assert.deepEqual(x.calls,['observe','save','unlock']);
  assert.equal(x.f.locked(),false);
  const r=x.f.receipts.get(x.id);
  assert.equal(r.state,'reconciled_interrupted');assert.equal(r.phase,'retirement_reconciled');
  assert.equal(r.removed,null);assert.equal(r.ok,false);
  assert.equal(r.reconciliation.observation.counts.detached,1);
 }
});
test('recovery from pre-ACK persisted state after broker crash does not invoke observer',async()=>{
 const x=recoveryFixture({phase:'qualification',state:'executing'});
 assert.equal(await reconcileInterruptedCollection(x.receipt,x.adapter),true);
 assert.deepEqual(x.calls,['save','unlock']);
 assert.equal(x.f.receipts.get(x.id).removed,0);
});
test('recovery refuses legacy, ambiguous observation, revoked authority, live worker and changed service',async()=>{
 for(const which of ['legacy','hash','wrong_target','unhealthy','over_batch','live','revoked','pid','wrong_id']){
  const x=recoveryFixture();
  if(which==='legacy')delete x.receipt.protocol;
  if(which==='hash')x.evidence.plan_sha256='f'.repeat(64);
  if(which==='wrong_target')x.evidence.target='operium-node-agent';
  if(which==='unhealthy')x.evidence.health['8791']=false;
  if(which==='over_batch')x.evidence.counts.detached=5;
  if(which==='live')x.adapter.idle=()=>false;
  if(which==='revoked')x.adapter.authorized=()=>false;
  if(which==='pid')x.receipt.previous_pid='999';
  if(which==='wrong_id')x.receipt.revision=b;
  assert.equal(await reconcileInterruptedCollection(x.receipt,x.adapter),false,which);
  assert.equal(x.f.locked(),true,which);assert.ok(!x.calls.includes('unlock'));
 }
});
test('crash between durable recovery receipt and unlock preserves original incident and admits another recovery',async()=>{
 const x=recoveryFixture();
 await assert.rejects(reconcileInterruptedCollection(x.receipt,{...x.adapter,unlock:()=>{throw Error('simulated crash');}}),/simulated crash/);
 const saved=x.f.receipts.get(x.id);assert.equal(saved.state,'reconciled_interrupted');assert.equal(x.f.locked(),true);
 assert.equal(await reconcileInterruptedCollection(saved,x.adapter),true);
 assert.equal(x.f.receipts.get(x.id).reconciliation.previous_state,'attention_required');
});
test('already verified receipt survives reconciliation of a crash before unlock without recounting effects',async()=>{
 const x=recoveryFixture({phase:'deletion_verified',state:'verified',counts:{intact:0,detached:0,absent:1}});
 x.receipt.ok=true;x.receipt.removed=1;
 assert.equal(await reconcileInterruptedCollection(x.receipt,x.adapter),true);
 assert.equal(x.f.receipts.get(x.id).state,'verified');assert.equal(x.f.receipts.get(x.id).removed,1);
});

test('owner-configured Living Code MCP restart requires no release SHA or config write',async()=>{
 const {executeServiceRestart}=await import('./service-deploy.mjs');
 const f=fixture({oldHardened:true}),root='/srv/cogentia/repos/cogentia';
 const config=deploymentConfig('main',SERVICE),before=f.adapter.inspect;
 f.adapter.inspect=()=>({...before(),WorkingDirectory:root,
  ExecStart:before().ExecStart.replace(dir(a),root),
  ExecStartEx:before().ExecStartEx.replace(dir(a),root)});
 f.adapter.readConfig=()=>config;
 f.adapter.canonicalValid=()=>true;
 f.adapter.releaseValid=()=>{throw Error('release lookup forbidden in Living Code');};
 f.adapter.verify=directory=>{assert.equal(directory,root);return true;};
 const r={op:'service.restart',service:SERVICE,request_id:'living-restart-01'};
 const result=await executeServiceRestart(r,f.adapter);
 assert.equal(result.ok,true);assert.equal(result.runtime_mode,'living_code');
 assert.equal(result.directory,root);assert.equal(result.new_pid,'124');
 assert.deepEqual(f.calls,['restart']);
 assert.equal((await executeServiceRestart(r,f.adapter)).duplicate,true);
 assert.equal(validateDeployRequest({...request(),revision:'main'}),false);
 assert.equal((await executeServiceDeploy(request(),f.adapter)).error,'living_code_uses_restart');
 assert.deepEqual(f.calls,['restart']);
});

test('Living Code never accepts caller paths or an unapproved unit/configuration',async()=>{
 const {executeServiceRestart}=await import('./service-deploy.mjs');
 for(const defect of ['missing','config','unsafe','unauthorized','path','hook']){
  const f=fixture({oldHardened:true}),root='/srv/cogentia/repos/cogentia',before=f.adapter.inspect;
  f.adapter.inspect=()=>({...before(),WorkingDirectory:defect==='path'?root+'-other':root,
   ExecStart:before().ExecStart.replace(dir(a),root),ExecStartEx:before().ExecStartEx.replace(dir(a),root),
   ...(defect==='unsafe'?{User:'root'}:defect==='hook'?{ExecStartPre:'unexpected'}:{})});
  f.adapter.readConfig=()=>defect==='config'?'unexpected':deploymentConfig('main',SERVICE);
  f.adapter.canonicalValid=()=>defect!=='missing';
  f.adapter.authorized=()=>defect!=='unauthorized';
  const r={op:'service.restart',service:SERVICE,request_id:'living-denied-01'};
  assert.equal((await executeServiceRestart({...r,path:root},f.adapter)).ok,false);
  assert.equal((await executeServiceRestart(r,f.adapter)).ok,false,defect);
  assert.deepEqual(f.calls,[],defect);
 }
});

test('same Living Code restart contract for Consent and ONA, with separate owner authority',async()=>{
 const {executeServiceRestart,CONSENT_SERVICE}=await import('./service-deploy.mjs');
 for(const service of [CONSENT_SERVICE,ONA_SERVICE]){
  const d=serviceDescriptor(service),root='/srv/cogentia/repos/'+d.repo;
  const f=fixture({oldHardened:true,service}),before=f.adapter.inspect;
  const old=d.base+'/'+a+'/'+d.repo;
  f.adapter.inspect=()=>({...before(),WorkingDirectory:root,
   ExecStart:before().ExecStart.replace(old,root),ExecStartEx:before().ExecStartEx.replace(old,root)});
  f.adapter.readConfig=()=>deploymentConfig('main',service);
  f.adapter.canonicalValid=()=>true;
  f.adapter.releaseValid=()=>{throw Error('release lookup forbidden');};
  f.adapter.verify=directory=>{assert.equal(directory,root);return true;};
  const r={op:'service.restart',service,request_id:'living-sibling-01'};
  f.adapter.authorized=()=>false;
  assert.equal((await executeServiceRestart(r,f.adapter)).error,'owner_restart_delegation_required');
  assert.deepEqual(f.calls,[]);
  f.adapter.authorized=()=>true;
  const result=await executeServiceRestart(r,f.adapter);
  assert.equal(result.ok,true);assert.equal(result.runtime_mode,'living_code');
  assert.equal(result.directory,root);assert.equal(result.service,service);
  assert.deepEqual(f.calls,['restart']);
  assert.equal((await executeServiceDeploy({...request(),service},f.adapter)).error,'living_code_uses_restart');
  assert.deepEqual(f.calls,['restart']);
 }
});

test('collection accepts a fixed canonical root without selecting a historical revision',async()=>{
 for(const service of [SERVICE,ONA_SERVICE]){
  const d=serviceDescriptor(service),root='/srv/cogentia/repos/'+d.repo;
  const r={op:'service.collect',service,request_id:(service===ONA_SERVICE?'ona-self-gc-':'ona-gc-')+'main-1797066000000'};
  assert.equal(validateCollectionRequest(r),true);
  const f=fixture({oldHardened:true,service}),inspect=f.adapter.inspect;
  const old=d.base+'/'+a+'/'+d.repo;
  f.adapter.inspect=()=>({...inspect(),WorkingDirectory:root,ExecStart:inspect().ExecStart.replace(old,root),ExecStartEx:inspect().ExecStartEx.replace(old,root)});
  f.adapter.canonicalValid=()=>true;
  f.adapter.readConfig=()=>deploymentConfig('main',service);
  f.adapter.releaseValid=()=>{throw Error('no historical root lookup');};
  f.adapter.collect=async(id,hooks)=>{await hooks.onReady();return {gone:true,terminated:true,code:0,result:{ok:true,state:'current',active:'main',complete:true,removed:0}};};
  assert.equal((await executeReleaseCollection(r,{...f.adapter,authorized:()=>false})).error,'owner_collection_delegation_required');
  assert.equal((await executeReleaseCollection(r,{...f.adapter,readConfig:()=>''})).error,'collection_active_revision_changed');
  const done=await executeReleaseCollection(r,f.adapter);
  assert.equal(done.ok,true);assert.equal(done.revision,'main');assert.equal(f.locked(),false);
  assert.deepEqual(f.calls,[]);
 }
});

test('canonical collection verifies actual retirement and can reconcile its interrupted receipt',async()=>{
 const service=SERVICE,d=serviceDescriptor(service),root='/srv/cogentia/repos/'+d.repo;
 const id='ona-gc-main-1797066000001',r={op:'service.collect',service,request_id:id};
 const f=fixture({oldHardened:true}),inspect=f.adapter.inspect;
 const old=d.base+'/'+a+'/'+d.repo;
 f.adapter.inspect=()=>({...inspect(),WorkingDirectory:root,ExecStart:inspect().ExecStart.replace(old,root),ExecStartEx:inspect().ExecStartEx.replace(old,root)});
 f.adapter.canonicalValid=()=>true;
 f.adapter.readConfig=()=>deploymentConfig('main',service);
 f.adapter.releaseValid=()=>{throw Error('unexpected release lookup');};
 const hash='e'.repeat(64);
 f.adapter.collect=async(id,hooks)=>{await hooks.onReady();await hooks.onIntent(hash);return {gone:true,terminated:true,code:0,result:{ok:true,state:'verified',active:'main',complete:false,removed:1,reclaimed_bytes:100,receipt:'/srv/cogentia/state/maintenance/mcp-gc-20261222T080000Z-123.jsonl'}};};
 const done=await executeReleaseCollection(r,f.adapter);
 assert.equal(done.ok,true);assert.equal(done.removed,1);assert.equal(f.locked(),false);
 const interrupted={...done,ok:false,state:'attention_required',phase:'deletion_authorized'};
 assert.equal(f.adapter.lock(),true);
 assert.equal(await reconcileInterruptedCollection(interrupted,{...f.adapter,idle:()=>true,observe:()=>({schema:'operium.atomic-retirement-observation/v1',request_id:id,plan_sha256:hash,target:'mcp-cogentia',counts:{intact:0,detached:0,absent:1},health:{8765:true,8791:true,8794:true,8796:true}})}),true);
 assert.equal(f.locked(),false);
 assert.deepEqual(f.calls,[]);
});

test('daemon is restart-only, preserving fixed data directory, command and confinement',async()=>{
 const {DAEMON_SERVICE,executeServiceRestart,validateRestartRequest,validateCollectionRequest}=await import('./service-deploy.mjs');
 const d=serviceDescriptor(DAEMON_SERVICE),root='/var/lib/cogentia';
 const request={op:'service.restart',service:DAEMON_SERVICE,request_id:'daemon-restart-fixture'};
 const config=deploymentConfig('main',DAEMON_SERVICE);
 assert.equal(config,'[Service]\nWorkingDirectory=/var/lib/cogentia\nExecStart=\nExecStart=/usr/local/bin/node /srv/cogentia/repos/cogentia/scripts/cogentia.js daemon --host 127.0.0.1 --port 8790\nNoNewPrivileges=yes\nCapabilityBoundingSet=\nAmbientCapabilities=\n');
 assert(validateRestartRequest(request));assert(!validateRestartRequest({...request,command:'id'}));
 assert(!validateDeployRequest({...request,op:'service.deploy',revision:b}));
 assert(!validateCollectionRequest({...request,op:'service.collect'}));
 assert.throws(()=>deploymentConfig(b,DAEMON_SERVICE),/restart_only_service/);
 const policy={schema:'cogentia.service-deploy.owner-policy/v1',enabled:true,service:DAEMON_SERVICE,target:'node:fracta2',authority:'node-owner-local-role',socket_gid:1001,restart_enabled:true};
 assert(validateOwnerPolicy(policy,1001,DAEMON_SERVICE));assert(!validateOwnerPolicy(policy,1001,SERVICE));
 assert.equal(d.health,'http://127.0.0.1:8790/api/status');assert(d.healthy({ok:true,service:'cogentia-local'}));assert(!d.healthy({ok:true,service:'cogentia-mcp'}));
 for(const defect of ['none','authorization','cwd','argument','hook','privileged','capability','config','source']){
  const f=fixture({oldHardened:true});const inspect=f.adapter.inspect;
  f.adapter.inspect=()=>({...inspect(),WorkingDirectory:defect==='cwd'?'/tmp':root,
   ExecStart:'{ path=/usr/local/bin/node ; argv[]=/usr/local/bin/node /srv/cogentia/repos/cogentia/scripts/cogentia.js daemon --host 127.0.0.1 --port '+(defect==='argument'?'8791':'8790')+' ; ignore_errors=no ; }',
   ExecStartEx:'{ path=/usr/local/bin/node ; argv[]=/usr/local/bin/node /srv/cogentia/repos/cogentia/scripts/cogentia.js daemon --host 127.0.0.1 --port 8790 ; flags= ; }',
   ...(defect==='hook'?{ExecStartPre:'unexpected'}:defect==='privileged'?{User:'root'}:defect==='capability'?{CapabilityBoundingSet:'cap_sys_admin'}:{})});
  f.adapter.readConfig=()=>defect==='config'?'unexpected':config;f.adapter.canonicalValid=()=>defect!=='source';
  f.adapter.releaseValid=()=>{throw Error('daemon must not select release');};f.adapter.authorized=()=>defect!=='authorization';
  f.adapter.verify=directory=>{assert.equal(directory,root);return true;};
  const r=await executeServiceRestart(request,f.adapter);
  assert.equal(r.ok,defect==='none',defect);
  assert.deepEqual(f.calls,defect==='none'?['restart']:[],defect);
  if(defect==='none'){assert.equal(r.runtime_mode,'living_code');assert.equal(r.new_pid,'124');assert.equal((await executeServiceRestart(request,f.adapter)).duplicate,true);assert.deepEqual(f.calls,['restart']);}
 }
});

 test('civic descriptor reuses fixed restart-only route and exact host health',async()=>{
 const {CIVIC_SERVICE,validateRestartRequest,validateCollectionRequest}=await import('./service-deploy.mjs');
 const d=serviceDescriptor(CIVIC_SERVICE),r={op:'service.restart',service:CIVIC_SERVICE,request_id:'civic-restart-fixture'};
 assert(validateRestartRequest(r));assert(!validateRestartRequest({...r,command:'id'}));
 assert(!validateDeployRequest({...r,op:'service.deploy',revision:a}));assert(!validateCollectionRequest({...r,op:'service.collect'}));
 assert.equal(d.workingDirectory,'/srv/cogentia/repos/inseme/apps/platform/fracta');
 assert.equal(d.healthHost,'pertitellu.baronsmariani.org');assert.equal(d.secondaryHost,'lepp.baronsmariani.org');
 const proof={ok:true,identity_ready:true,source_at_startup:{inseme:{branch:'main',revision:a,dirty:false}}};
 assert(d.healthy({...proof,service:'pertitellu-corte'}));assert(!d.healthy({...proof,service:'lepp-national'}));
 assert(d.secondaryHealthy({...proof,service:'lepp-national'}));assert(!d.secondaryHealthy({...proof,service:'pertitellu-corte'}));
 assert(!d.healthy({...proof,service:'pertitellu-corte',source_at_startup:null}));
 assert.throws(()=>deploymentConfig(a,CIVIC_SERVICE),/restart_only_service/);
});

 test('civic loopback health preserves exact Host through Node HTTP',async()=>{
 const {createServer}=await import('node:http');const {readServiceHealth}=await import('./service-deploy.mjs');
 const server=createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({host:req.headers.host}));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{assert.deepEqual(await readServiceHealth('http://127.0.0.1:'+server.address().port+'/health','lepp.baronsmariani.org'),{host:'lepp.baronsmariani.org'});}finally{await new Promise(resolve=>server.close(resolve));}
});
