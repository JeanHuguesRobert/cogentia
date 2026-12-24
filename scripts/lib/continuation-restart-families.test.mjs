// Reality Test: existing local continuation repository, canonical event
// journal and COP scheduler. Only disposable fixture admission and data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createSqliteCopEventStore as open} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {registerEventWait,consumedEventWait} from './continuation-event-wait.js';
import {createResidentEventContinuationPull} from './resident-event-continuation-pull.js';
import {createCopMcpTasksPilot,packetTopicForMcpTask} from './mcp-tasks-cop-pilot.mjs';
import {createCopMcpTasksScheduledPilot} from './mcp-tasks-cop-scheduler.mjs';

const now='2026-12-24T10:00:00.000Z',review='2026-12-25T10:00:00.000Z';
const file=dir=>join(dir,'journal.sqlite');
const auth={auth:'jhn',actor:'agent:jhn'};
const tool='cogentia_pattern_list';
const dataIds=['data-a','data-b'];
const source='fixture:data';
const marker=dir=>join(dir,'ids.json');
const calls=dir=>join(dir,'calls.jsonl');
const call=(dir,value)=>appendFileSync(calls(dir),JSON.stringify(value)+'\n');
const readCalls=dir=>readFileSync(calls(dir),'utf8').trim().split('\n').map(JSON.parse);
const phase=(rows,name)=>rows.filter(e=>e.payload?.phase===name);
function observation(s,id,value){
 return s.append({topic_id:source,event_type:'DataObserved',correlation_id:id,
  recorded_at:now,idempotency_key:'fixture:data:'+id,payload:{schema:'fixture.integer/v1',value,input_fingerprint:'fixture:'+id}});
}
const wait=id=>({continuation_id:id,version:'1',source_topic:source,event_type:'DataObserved',correlation_id:id,after_seq:0,review_at:review});
const continuation=id=>({id,version:1,status:'active',created_at:now,
 resumeTo:'capability:fixture-data',required_capabilities:['fixture.data'],
 checkpoint:{accumulator:10,input_fingerprint:'fixture:'+id}});

async function dataWorker(mode,dir){
 const s=open(file(dir)),repo=createContinuationSqliteRepository({registryRoot:dir,dbPath:join(dir,'continuations.sqlite')});
 try{
  if(mode==='data-admit'){
   for(const id of dataIds){repo.save(continuation(id));assert(registerEventWait(s,wait(id)).ok);}
   assert(observation(s,'unrelated',999).ok);
   assert(observation(s,'data-a',32).ok);
   // Both the suspended input and the source result now exist on disk.
   process.kill(process.pid,'SIGKILL');
  }
  const pull=createResidentEventContinuationPull({store:s,repository:repo,node:'fracta2',worker:{
   handlers:()=>[{id:'handler:fixture-data',node:'fracta2',available:true,capabilities:['fixture.data']}],
   admit:async({continuation:c})=>{
    const e=s.listTopic(source).find(e=>e.event_id===c.event_wait?.event_ref);
    const valid=e?.payload?.schema==='fixture.integer/v1'&&Number.isSafeInteger(e.payload.value)&&
     e.payload.input_fingerprint===c.checkpoint.input_fingerprint;
    return valid?{granted:true,authorization_ref:'fixture:explicit-local-admission'}:{granted:false};
   },
   handlerResolver:async(_cap,c)=>async()=>{
    const e=s.listTopic(source).find(e=>e.event_id===c.event_wait.event_ref);
    assert.equal(e.payload.input_fingerprint,c.checkpoint.input_fingerprint);
    const value=c.checkpoint.accumulator+e.payload.value;
    call(dir,{id:c.id,value});
    const result=s.append({topic_id:'fixture:computed:'+c.id,event_type:'DataComputed',
     recorded_at:now,idempotency_key:'fixture:computed:'+c.id,payload:{value,source_ref:e.event_id}});
    assert(result.ok);
    return {ok:true,receipt_ref:result.event.event_id,packet_status:'completed'};
   },
  }});
  const result=await pull({now,max_steps:3});
  assert(s.auditCommitments().ok);
  return result;
 }finally{repo.close();s.close();}
}

async function temporalWorker(mode,dir){
 const s=open(file(dir));
 let dispatch;
 try{
  // These are host-fixture admissions, not public caller-selected timers.
  // Recovery reconstructs the windows from the original durable creation.
  const due={not_before:new Date(Date.now()+4000).toISOString(),
   review_at:new Date(Date.now()+30000).toISOString()};
  const expired={not_before:new Date(Date.now()-2000).toISOString(),
   review_at:new Date(Date.now()+1000).toISOString()};
  const pilot=createCopMcpTasksPilot({store:s,toolName:tool,primaryStoreId:'sqlite:temporal-restart-fixture',
   prepareCreation:({args})=>({admitted:true,submission_key:'fixture-'+args.kind,
    assignment:{responsible_agent_ref:'agent:jhn',commissioned_by_principal_ref:'principal:jhn'},
    temporal_window:args.kind==='due'?due:expired}),
   handler:async(args,{taskId})=>{call(dir,{id:taskId,kind:args.kind,at:Date.now()});return {ok:true,value:42};}});
  if(mode==='time-admit'){
   const a=await pilot.adapter.create({name:tool,args:{kind:'due'},auth});
   const b=await pilot.adapter.create({name:tool,args:{kind:'expired'},auth});
   assert(Date.now()<Date.parse(expired.review_at),'fixture must admit before review boundary');
   writeFileSync(marker(dir),JSON.stringify({due:a.taskId,expired:b.taskId,window:due,expiredWindow:expired}));
   // Actual loss after atomic admission but before registering any timer.
   process.kill(process.pid,'SIGKILL');
  }
  const ids=JSON.parse(readFileSync(marker(dir),'utf8'));
  dispatch=createCopMcpTasksScheduledPilot({pilot,store:s,authorizationForTask:async()=>auth}).start();
  const recovered=await dispatch.recover();
  assert.equal((await pilot.adapter.get({taskId:ids.expired,auth})).statusMessage,'temporal_review_required');
  if(mode==='time-recover'){
   assert.equal(recovered.scheduled,1);
   assert.equal(recovered.temporal_review_required,1);
   assert.equal(dispatch.jobs.jobs.get(ids.due).nextRunAt,ids.window.not_before);
   assert(Date.now()<Date.parse(ids.window.not_before),'fixture must restart before due time');
   assert.equal((await pilot.adapter.get({taskId:ids.due,auth})).statusMessage,'not_due');
   assert.equal(phase(s.listTopic(packetTopicForMcpTask(ids.due)),'claimed').length,0);
   const deadline=Date.now()+10000;
   while((await pilot.adapter.get({taskId:ids.due,auth})).status!=='completed'){
    assert(Date.now()<deadline,'due task did not complete');
    await new Promise(r=>setTimeout(r,15));
   }
  }else{
   assert.equal(recovered.scheduled,0);
   assert.equal(recovered.temporal_review_required,1);
  }
  assert.equal((await pilot.adapter.get({taskId:ids.due,auth})).result.value,42);
  assert(s.auditCommitments().ok);
  return recovered;
 }finally{dispatch?.stop();s.close();}
}

function child(dir,mode,{killed=false}={}){
 const r=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--fixture',mode,dir],
  {env:{HOME:dir,PATH:process.env.PATH,LANG:'C.UTF-8'},encoding:'utf8',timeout:18000});
 assert.ifError(r.error);
 if(killed){assert.equal(r.signal,'SIGKILL',r.stderr+r.stdout);return;}
 assert.equal(r.status,0,r.stderr+r.stdout);
 return JSON.parse(r.stdout.trim().split('\n').at(-1));
}
function inspect(dir,fn){const s=open(file(dir));try{assert(s.auditCommitments().ok);return fn(s);}finally{s.close();}}
if(process.argv[2]==='--fixture'){
 const [, , ,mode,dir]=process.argv;
 const result=await (mode.startsWith('data-')?dataWorker(mode,dir):temporalWorker(mode,dir));
 console.log(JSON.stringify(result));
}else{
 test('data dependency survives actual process death and consumes only its matching observation',
  {timeout:30000,skip:process.platform!=='linux'},()=>{
   const dir=mkdtempSync(join(tmpdir(),'cop-data-restart-'));
   try{
    child(dir,'data-admit',{killed:true});
    inspect(dir,s=>{assert.equal(s.listTopic(source).length,2);for(const id of dataIds)assert.equal(phase(s.listTopic('continuation:'+id),'dispatch_intent').length,0);});
    const first=child(dir,'data-recover');
    assert.equal(first.work_executed,1);
    assert.equal(first.event_waits.find(e=>e.id==='data-b').status,'waiting');
    const before=inspect(dir,s=>{
     const a=s.listTopic('continuation:data-a'),consumed=consumedEventWait(s,continuation('data-a'));
     assert.equal(consumed.event_ref,s.listTopic(source).find(e=>e.correlation_id==='data-a').event_id);
     assert.equal(s.listTopic('fixture:computed:data-a')[0].payload.value,42);
     assert.equal(phase(a,'handler_completed').length,1);return a;
    });
    inspect(dir,s=>{assert(observation(s,'data-b',7).ok);assert(observation(s,'data-b',7).duplicate);});
    const second=child(dir,'data-recover');assert.equal(second.work_executed,1);
    assert.equal(child(dir,'data-recover').work_executed,0);
    inspect(dir,s=>{
     assert.deepEqual(s.listTopic('continuation:data-a'),before);
     assert.equal(s.listTopic('fixture:computed:data-b')[0].payload.value,17);
     assert.equal(phase(s.listTopic('continuation:data-b'),'handler_completed').length,1);
    });
    assert.deepEqual(readCalls(dir),[{id:'data-a',value:42},{id:'data-b',value:17}]);
   }finally{rmSync(dir,{recursive:true,force:true});}
  });
 test('absolute temporal window survives actual process death: due work resumes, expired work parks',
  {timeout:30000,skip:process.platform!=='linux'},async()=>{
   const dir=mkdtempSync(join(tmpdir(),'cop-time-restart-'));
   try{
    child(dir,'time-admit',{killed:true});
    const ids=JSON.parse(readFileSync(marker(dir),'utf8'));
    const expiredBefore=inspect(dir,s=>{
     assert.equal(phase(s.listTopic(packetTopicForMcpTask(ids.due)),'claimed').length,0);
     return s.listTopic(packetTopicForMcpTask(ids.expired));
    });
    // Let real wall time cross the review boundary while no worker exists.
    await new Promise(r=>setTimeout(r,Math.max(0,Date.parse(ids.expiredWindow.review_at)-Date.now()+10)));
    child(dir,'time-recover');
    const before=inspect(dir,s=>{
     const h=s.listTopic(packetTopicForMcpTask(ids.due));
     assert.equal(phase(h,'claimed').length,1);
     assert.equal(phase(h,'completed').length,1);
     assert.deepEqual(s.listTopic(packetTopicForMcpTask(ids.expired)),expiredBefore);
     return h;
    });
    child(dir,'time-recheck');
    inspect(dir,s=>{
     assert.deepEqual(s.listTopic(packetTopicForMcpTask(ids.due)),before);
     assert.deepEqual(s.listTopic(packetTopicForMcpTask(ids.expired)),expiredBefore);
    });
    const executed=readCalls(dir);assert.equal(executed.length,1);
    assert.equal(executed[0].id,ids.due);
    assert(executed[0].at>=Date.parse(ids.window.not_before));
    assert(executed[0].at<Date.parse(ids.window.review_at));
   }finally{rmSync(dir,{recursive:true,force:true});}
  });
}
