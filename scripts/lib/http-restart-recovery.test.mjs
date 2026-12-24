import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {packetTopicForMcpTask} from './mcp-tasks-cop-pilot.mjs';

const root=fileURLToPath(new URL('../..',import.meta.url));
const version='2026-07-28', token='fixture-only-restart';
const meta={'io.modelcontextprotocol/protocolVersion':version,
 'io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/tasks':{}}},
 'cogentia.actor':'agent:jhn','cogentia.principal_ref':'principal:jhn','cogentia.jhn_token':token};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,description){
 const deadline=Date.now()+10000;
 while(Date.now()<deadline){const r=await fn();if(r)return r;await pause(25);}
 throw Error(description+' timed out');
}
async function freePort(){
 const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');
 const port=s.address().port;await new Promise(r=>s.close(r));return port;
}
const rss=pid=>{
 try{return Number(/VmRSS:\s+(\d+) kB/.exec(readFileSync('/proc/'+pid+'/status','utf8'))[1])*1024;}
 catch{return null;}
};

test('real HTTP process death isolates uncertain work and autonomously recovers pending work without replay',
 {timeout:40000,skip:process.platform!=='linux'},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'cogentia-http-restart-'));
 const db=join(dir,'fixture.sqlite'),marker=join(dir,'committed.json'),preload=join(dir,'fault.mjs');
 const uncertainMarker=join(dir,'uncertain.json'),handlerLog=join(dir,'handlers.log'),returnedMarker=join(dir,'handler-returned');
 let child;
 try{
  createSqliteCopEventStore(db).close();
  const port=await freePort(),base='http://127.0.0.1:'+port;
  const watched=['john-run.js','john-handoff.js','john-handoff-transport.js'];
  // Park one real read-only handler AFTER it returns but BEFORE its result
  // commits. Then kill the process AFTER another atomic creation and BEFORE
  // scheduling. The actual HTTP child, store, scheduler and recovery are real.
  // Never inject into a live service or use its database/credentials.
  writeFileSync(preload,`
import {registerHooks} from 'node:module';
import {appendFileSync} from 'node:fs';
const watched=${JSON.stringify(watched)};
const needle='      const receipt = await pilot.adapter.create(context);';
const invoke='      const result = await handler(created.args, {taskId,auth,';
const returned='      if (result?.type === "cop.task.reconciliation/v1" && verifyClaimedResult) {';
registerHooks({load(url,c,next){
 const result=next(url,c);
 for(const name of watched)if(url.endsWith('/'+name))appendFileSync(process.env.FIXTURE_LOAD_LOG,name+String.fromCharCode(10));
 if(process.env.FIXTURE_CRASH==='1'&&url.endsWith('/mcp-tasks-cop-scheduler.mjs')){
  const source=String(result.source);
  if(source.split(needle).length!==2)throw Error('fixture crash boundary no longer unique');
  return {...result,source:'let fixtureCreations=0;'+source.replace(needle,needle+
   '\\n      if(++fixtureCreations===2)(await import("node:fs")).writeFileSync(process.env.FIXTURE_UNCERTAIN,JSON.stringify(receipt));'+
   '\\n      if(fixtureCreations===3){(await import("node:fs")).writeFileSync(process.env.FIXTURE_MARKER,JSON.stringify(receipt));process.kill(process.pid,"SIGKILL");}')};
 }
 if(url.endsWith('/mcp-tasks-cop-pilot.mjs')){
  const source=String(result.source);
  if(source.split(invoke).length!==2||source.split(returned).length!==2)throw Error('fixture handler boundary no longer unique');
  return {...result,source:source.replace(invoke,
   '      (await import("node:fs")).appendFileSync(process.env.FIXTURE_HANDLER_LOG,taskId+String.fromCharCode(10));\\n'+invoke)
   .replace(returned,'      if(process.env.FIXTURE_CRASH==="1"){const fs=await import("node:fs");'+
    'if(fs.existsSync(process.env.FIXTURE_UNCERTAIN)&&JSON.parse(fs.readFileSync(process.env.FIXTURE_UNCERTAIN,"utf8")).taskId===taskId){'+
    'fs.writeFileSync(process.env.FIXTURE_RETURNED,taskId);await new Promise(()=>{});}}\\n'+returned)};
 }
 return result;
}});
`);
  async function start(label,crash=false){
   const log=join(dir,label+'.loads'),started=performance.now();
   const proc=spawn(process.execPath,['--import',pathToFileURL(preload).href,'scripts/cogentia-mcp-http.js'],{
    cwd:root,env:{PATH:process.env.PATH,HOME:dir,LANG:'C.UTF-8',
     PORT:String(port),COGENTIA_MCP_HOST:'127.0.0.1',COGENTIA_MCP_VIEW:'public',
     COGENTIA_DAEMON_URL:'http://127.0.0.1:1',COGENTIA_MCP_TASKS_COP_ENABLED:'1',
     COGENTIA_MCP_TASKS_COP_DATABASE:db,COGENTIA_MCP_LOCAL_INSTANCE_REF:'instance:restart-fixture',
     COGENTIA_MCP_LOCAL_STORE_ID:'sqlite:restart-fixture',COGENTIA_MCP_JHN_MUTATE:'1',
     COGENTIA_MCP_JHN_TOKEN:token,FIXTURE_CRASH:crash?'1':'0',FIXTURE_MARKER:marker,FIXTURE_LOAD_LOG:log,
     FIXTURE_UNCERTAIN:uncertainMarker,FIXTURE_HANDLER_LOG:handlerLog,FIXTURE_RETURNED:returnedMarker},
    stdio:['ignore','pipe','pipe']});
   let diagnostics='';
   proc.stderr.on('data',b=>{diagnostics=(diagnostics+b).slice(-12000)});
   proc.stdout.resume();
   const exit=once(proc,'exit');child={proc,exit};
   await until(async()=>{
    if(proc.exitCode!==null||proc.signalCode!==null)throw Error(diagnostics);
    try{return (await fetch(base+'/service-info',{signal:AbortSignal.timeout(500)})).ok;}catch{return false;}
   },'HTTP readiness');
   return {pid:proc.pid,ready_ms:Math.round(performance.now()-started),rss:rss(proc.pid),
    loads:()=>existsSync(log)?readFileSync(log,'utf8').trim().split('\n').filter(Boolean):[]};
  }
  async function stop(){
   if(!child)return;
   if(child.proc.exitCode===null&&child.proc.signalCode===null)child.proc.kill('SIGTERM');
   await child.exit;child=null;
  }
  let sequence=0;
  async function rpc(method,params,authorized=true,submissionKey){
   const name=params.name||params.taskId;
   const response=await fetch(base+'/mcp',{method:'POST',signal:AbortSignal.timeout(5000),
    headers:{'Content-Type':'application/json','MCP-Protocol-Version':version,'Mcp-Method':method,
     ...(name?{'Mcp-Name':name}:{}),...(authorized?{'x-cogentia-jhn-token':token}:{})},
    body:JSON.stringify({jsonrpc:'2.0',id:++sequence,method,params:{...params,_meta:authorized?{...meta,...(submissionKey!==undefined?{'cogentia.submission_key':submissionKey}:{})}:{
     'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':meta['io.modelcontextprotocol/clientCapabilities']}}})});
   assert.equal(response.status,200);return response.json();
  }
  const submit=key=>rpc('tools/call',{name:'cogentia_pattern_list',arguments:{}},true,key);
  const get=taskId=>rpc('tasks/get',{taskId});
  const completed=taskId=>until(async()=>{
   const r=await get(taskId);assert(!r.error,JSON.stringify(r.error));
   if(r.result?.status==='failed')assert.fail(JSON.stringify(r.result));
   return r.result?.status==='completed'?r.result:null;
  },'task completion');
  function history(id){
   const s=createSqliteCopEventStore(db);
   try{assert(s.auditCommitments().ok);return s.listTopic(packetTopicForMcpTask(id));}finally{s.close();}
  }
  const first=await start('first',true);assert.deepEqual(first.loads(),[]);
  const accepted=await submit();assert.equal(accepted.result?.resultType,'task',JSON.stringify(accepted));
  const done=await completed(accepted.result.taskId),before=history(accepted.result.taskId);
  // Warm the actual lazy John route without contacting any provider.
  const warm=await fetch(base+'/cop/packet',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({envelope:{id:'fixture-warm',intent:'invalid fixture request'},payload:{request:{}}})});
  const outcome=await warm.json();assert.equal(outcome.status,'failed');
  assert.deepEqual(new Set(first.loads()),new Set(watched.slice(0,2)));
  const warmRss=rss(first.pid);
  // This real handler has run, but its result is not yet a durable fact.
  const uncertainKey='fixture-uncertain-work';
  const uncertain=await submit(uncertainKey);
  const uncertainId=uncertain.result?.taskId;
  assert.equal(uncertain.result?.resultType,'task',JSON.stringify(uncertain));
  await until(()=>existsSync(returnedMarker)&&readFileSync(returnedMarker,'utf8')===uncertainId,'uncertain handler return');
  const uncertainBefore=history(uncertainId);
  assert.equal(uncertainBefore.filter(e=>e.payload?.phase==='claimed').length,1);
  assert.equal(uncertainBefore.filter(e=>e.payload?.phase==='completed').length,0);
  // Another task is durably admitted but not dispatched; its HTTP reply is lost.
  const key='fixture-pending-work';
  await assert.rejects(submit(key));
  const dead=await child.exit;assert.deepEqual(dead,[null,'SIGKILL']);child=null;
  const lost=JSON.parse(readFileSync(marker,'utf8')).taskId;
  assert.notEqual(lost,accepted.result.taskId);
  assert.notEqual(lost,uncertainId);
  assert.deepEqual(history(uncertainId),uncertainBefore);
  const pending=history(lost);
  assert.equal(pending.filter(e=>e.payload?.phase==='created').length,1);
  assert.equal(pending.filter(e=>e.payload?.phase==='claimed').length,0);
  assert.deepEqual(history(accepted.result.taskId),before);
  assert.equal(existsSync('/proc/'+first.pid),false);
  const restartStarted=performance.now();
  const second=await start('second');assert.notEqual(second.pid,first.pid);
  assert.deepEqual(second.loads(),[]);
  // The test oracle knows the lost id, but the requester has not retried.
  // Read only: startup recovery, not a resubmission, must advance this work.
  const resumed=await completed(lost);
  const resumeMs=Math.round(performance.now()-restartStarted);
  const parked=await get(uncertainId);
  assert.equal(parked.result?.status,'working');
  assert.equal(parked.result?.statusMessage,'outcome_unknown_reconciliation_required');
  const uncertainAfter=history(uncertainId);
  assert.equal(uncertainAfter.filter(e=>e.payload?.phase==='claimed').length,1);
  assert.equal(uncertainAfter.filter(e=>e.payload?.phase==='completed').length,0);
  assert.equal(uncertainAfter.filter(e=>e.payload?.phase==='reconciliation_required').length,1);
  // Late requester reattaches to the existing identities without redispatch.
  const retry=await submit(key);assert.equal(retry.result?.taskId,lost,JSON.stringify(retry));
  const uncertainRetry=await submit(uncertainKey);assert.equal(uncertainRetry.result?.taskId,uncertainId);
  assert.deepEqual(history(uncertainId),uncertainAfter);
  const after=history(lost);
  assert.equal(after.filter(e=>e.payload?.phase==='claimed').length,1);
  assert.equal(after.filter(e=>e.payload?.phase==='completed').length,1);
  assert.deepEqual(resumed.result,done.result);
  assert.deepEqual((await get(accepted.result.taskId)).result.result,done.result);
  assert.deepEqual(history(accepted.result.taskId),before);
  assert((await rpc('tasks/get',{taskId:lost},false)).error);
  await stop();
  const third=await start('third');assert.notEqual(third.pid,second.pid);
  assert.equal((await get(lost)).result.status,'completed');
  const again=await submit(key);assert.equal(again.result?.taskId,lost);
  assert.deepEqual(history(lost),after);
  assert.deepEqual(history(accepted.result.taskId),before);
  assert.deepEqual(history(uncertainId),uncertainAfter);
  assert.equal((await get(uncertainId)).result?.statusMessage,'outcome_unknown_reconciliation_required');
  const handlerCalls=readFileSync(handlerLog,'utf8').trim().split('\n');
  assert.deepEqual(handlerCalls,[accepted.result.taskId,uncertainId,lost]);
  assert.deepEqual(third.loads(),[]);
  assert((await submit('invalid key')).error);
  assert((await rpc('tools/call',{name:'cogentia_skill_list',arguments:{}},true,'unsupported')).error);
  t.diagnostic(JSON.stringify({first_pid:first.pid,second_pid:second.pid,third_pid:third.pid,
   first_ready_ms:first.ready_ms,restart_ready_ms:second.ready_ms,resumed_ms:resumeMs,
   third_ready_ms:third.ready_ms,cold_rss:first.rss,warm_rss:warmRss,restart_rss:second.rss,
   third_rss:third.rss,completed_before_replayed:false,claims_after_restart:1,completion_after_restart:1,
   requester_retry_needed:false,uncertain_reconciliation_required:true,uncertain_replayed:false,handler_calls:handlerCalls.length,
   warmed_modules_after_restart:second.loads().length}));
 }finally{
  if(child){if(child.proc.exitCode===null&&child.proc.signalCode===null)child.proc.kill('SIGKILL');await child.exit.catch(()=>{});}
  rmSync(dir,{recursive:true,force:true});
 }
});
