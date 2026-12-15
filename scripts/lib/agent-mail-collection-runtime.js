import {createHash} from 'node:crypto';
import {linkPacketChild,registerParentJoin} from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {createMailPacketBridge} from './agent-mail-packet.js';
import {createAgentMail} from './agent-mail.js';
import {createWorkerMailAuthorizer} from './agent-mail-cop-authority.js';
import {watchLocalJmapMail} from './agent-mail-jmap-hints.js';
import {collectRequestedMail} from './agent-mail-collect.js';
import {armMailJoin,mailJoinBinding} from './agent-mail-join-scheduler.js';
import {COPBus} from '../../../inseme/packages/cop-kernel/src/bus.js';
import {COPScheduler} from '../../../inseme/packages/cop-kernel/src/scheduler.js';

const root='mandate:jhn:john-root',principal='principal:jhn',topic='mail:collection:jhn';
const digest=s=>createHash('sha256').update(s).digest('hex');
const valid=s=>typeof s==='string'&&/^[A-Za-z0-9._-]{1,70}$/.test(s);
function requireOk(ok,code){if(!ok)throw Error(code)}
function append(store,run,phase,details={}){
 const r=store.append({topic_id:topic,actor_id:'agent:jhn',mandate_ref:root,
  visibility:'restricted',epistemic_status:'observed',idempotency_key:'mail-collect:'+phase+':'+run,
  payload:{profile:'cop.mail-collection/v1',run,phase,...details}});
 requireOk(r.ok,'collection_record_failed');return r;
}
// Called by the trusted local producer after preparing the dispatch. No MCP
// argument or incoming email can register work.
export async function queueMailCollection({store,run,mandate_ref,verifyChildIssuer,requires_submission=false}){
 requireOk(valid(run),'invalid_run');
 const ctx=authority(store,mandate_ref,verifyChildIssuer);
 const binding=mailJoinBinding(run),receipt='read:'+run;
 const request=store.eventByIdempotency('request:'+run);
 const bridge=createMailPacketBridge({store,binding,authorize:()=>ctx.allowed(),execute:()=>{throw Error('unused')}});
 const msg=await bridge.prepareDispatch(receipt);
 requireOk(request?.topic.id===binding.child_ref&&request.actor_ref==='agent:jhn'&&request.mandate_ref===root&&
  request.payload.action==='agent.mail.receive'&&request.payload.expected===digest(msg.body)&&
  request.payload.correlation_id===msg.correlation_id,'invalid_collection_request');
 return append(store,run,'queued',{mandate_ref,requires_submission});
}
// Trusted server composition for an explicitly requested packet dispatch.
// A durable intent prevents resubmission after an ambiguous transport failure.
export function createMailDispatchProducer({store,verifyChildIssuer}){
 return async function dispatch({run,mandate_ref,mail}){
  requireOk(valid(run)&&typeof mail?.send==='function','invalid_dispatch');
  const ctx=authority(store,mandate_ref,verifyChildIssuer),binding=mailJoinBinding(run);
  const current=resolveMandate(store,root);
  requireOk(evaluateMandate(store,{mandate_ref:root,version_pin:current.version,
   expected_principal_ref:principal,expected_actor_ref:'agent:jhn',
   capability:'agent.mail.send',demand:{max_steps:1}}).granted===true,'dispatch_denied');
  const bridge=createMailPacketBridge({store,binding,authorize:()=>ctx.allowed(),execute:()=>{throw Error('unused')}});
  const msg=await (async()=>{
   requireOk(linkPacketChild(store,{parent_ref:binding.parent_ref,child_ref:binding.child_ref}).ok,'link_failed');
   requireOk(registerParentJoin(store,binding).ok,'join_failed');
   return bridge.prepareDispatch('read:'+run);
  })();
  const expected=digest(msg.body);
  const saved=store.append({topic_id:binding.child_ref,actor_id:'agent:jhn',mandate_ref:root,
   visibility:'restricted',epistemic_status:'observed',idempotency_key:'request:'+run,
   payload:{action:'agent.mail.receive',expected,correlation_id:msg.correlation_id}});
  requireOk(saved.ok&&saved.event.payload.expected===expected&&saved.event.payload.correlation_id===msg.correlation_id&&saved.event.actor_ref==='agent:jhn'&&saved.event.mandate_ref===root,'request_conflict');
  const intent=store.append({topic_id:binding.child_ref,actor_id:'agent:jhn',mandate_ref:root,
   visibility:'restricted',epistemic_status:'observed',idempotency_key:'mail-dispatch:intent:'+run,
   parent_event_ids:[saved.event.event_id],payload:{profile:'cop.mail-send/v1',phase:'intent',mandate_ref}});
  requireOk(intent.ok&&intent.event.payload.mandate_ref===mandate_ref,'dispatch_conflict');
  await queueMailCollection({store,run,mandate_ref,verifyChildIssuer,requires_submission:true});
  if(intent.duplicate){
   const receipt=store.eventByIdempotency('mail-dispatch:submitted:'+run);
   return {ok:!!receipt,status:receipt?'already_submitted':'submission_needs_reconciliation'};
  }
  // The caller supplies the existing COP-authorized mail transport.
  const result=await mail.send(msg);
  requireOk(result?.ok&&result.status==='submitted_not_delivery_verified','submission_needs_reconciliation');
  const recorded=store.append({topic_id:binding.child_ref,actor_id:'agent:jhn',mandate_ref:root,
   visibility:'restricted',epistemic_status:'observed',idempotency_key:'mail-dispatch:submitted:'+run,
   parent_event_ids:[intent.event.event_id],payload:{profile:'cop.mail-send/v1',phase:'submitted',
    submission_id:result.submission_id??null}});
  requireOk(recorded.ok,'submission_needs_reconciliation');
  return {ok:true,status:'submitted_not_delivery_verified',run};
 };
}
function authority(store,mandate_ref,verifyChildIssuer){
 const parent=resolveMandate(store,root),child=resolveMandate(store,mandate_ref);
 const proof=verifyChildIssuer({store,mandate:child,mandate_ref,parent_mandate:parent});
 requireOk(proof?.verified&&proof.delegation_depth===1&&proof.parent_mandate_ref===root&&
   proof.parent_mandate_version===parent?.version&&child.logical_agent_ref==='agent:jhn.subagent:worker'&&
   child.scope.allowed_actions.includes('agent.mail.receive'),'issuer_denied');
 const allowed=()=>{
  const current=resolveMandate(store,root);
  const p=verifyChildIssuer({store,mandate:resolveMandate(store,mandate_ref),mandate_ref,parent_mandate:current});
  return p?.verified===true&&current?.version===parent.version&&
   ['agent.mail.receive','cogentia.continuation.result.submit'].every(capability=>
    evaluateMandate(store,{mandate_ref:root,version_pin:current.version,expected_principal_ref:principal,
      expected_actor_ref:'agent:jhn',capability,demand:{max_steps:1}}).granted===true);
 };
 requireOk(allowed(),'collection_authority_denied');
 return {allowed};
}

// Retry transport failures only while the explicit request remains live.
// connect must settle its own allocation before returning or throwing.
export async function runBoundedMailConnections({connect,shouldContinue,
 pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 for(let connection=0;connection<3&&shouldContinue();connection++){
  try{await connect(connection)}
  catch(error){
   const transient=error instanceof TypeError||['jmap_session_failed','jmap_eventsource_failed'].includes(error?.message);
   if(!transient||connection===2)throw error;
  }
  if(connection<2&&shouldContinue())await pause(250*(connection+1));
 }
}

// One bounded attempt per explicit request. An interrupted attempt is
// reconciled from its journal instead of silently spending again.
export function createMailCollectionRunner({store,verifyChildIssuer,credentialBroker}){
 return async function collect({run,mandate_ref}){
  const ctx=authority(store,mandate_ref,verifyChildIssuer),binding=mailJoinBinding(run),receipt='read:'+run;
  const bridge=createMailPacketBridge({store,binding,authorize:()=>ctx.allowed(),execute:()=>{throw Error('unused')}});
  const msg=await bridge.prepareDispatch(receipt);
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
  function allocate(id,key){
   requireOk(ctx.allowed(),'collection_authority_denied');
   const d=reserveEventSourcedDelegatedBudget({store,parent_ledger:ledger,child_budget_id:id,
    child_mandate_ref:mandate_ref,principal_ref:principal,allocation:{max_steps:1},idempotency_key:key});
   requireOk(d.ok&&!d.duplicate,'collection_allocation_failed');
   return d;
  }
  let attempts=0,status='waiting_for_mail';
  // Reconnect only inside this bounded request. Every connection and scan
  // has a distinct allocation; interrupted allocations require reconciliation.
  await runBoundedMailConnections({shouldContinue:()=>attempts<3&&status!=='staged',connect:async connection=>{
   const controller=new AbortController();
   const watch=allocate('budget:'+mandate_ref+':watch-'+run+':'+connection,'watch-'+run+':'+connection);
   const timer=setTimeout(()=>controller.abort(),15000);
   try{
    const authorize=createWorkerMailAuthorizer({store,verifyChildIssuer,mandate_ref,delegation:watch});
    await watchLocalJmapMail({agent:binding.to,authorize,credentialBroker,signal:controller.signal,
     onConnected:async()=>scan(),onChange:async()=>scan()});
   }finally{
    clearTimeout(timer);
    const closed=watch.close();requireOk(closed.ok,'watch_settlement_unknown');
   }
   async function scan(){
    if(controller.signal.aborted||attempts>=3)return;
    const n=attempts++,suffix=':scan-'+n;
    const d=allocate('budget:'+mandate_ref+':'+run+suffix,msg.correlation_id+suffix);
    let result,checkpoint;
    try{
     result=await collectRequestedMail({bridge,receipt,
      readInbox:()=>createAgentMail({credentialBroker,
       authorize:createWorkerMailAuthorizer({store,verifyChildIssuer,mandate_ref,delegation:d})})
        .receive({agent:binding.to,limit:50}),
      arm:async cp=>{checkpoint=cp}});
    }finally{const closed=d.close();requireOk(closed.ok,'read_settlement_unknown')}
    if(checkpoint)armMailJoin(store,{run,mandate_ref,checkpoint,read_attempt:n});
    status=result.status;
    if(status==='staged'||attempts>=3)controller.abort();
   }
  }});
  return status;
 };
}

// Publish the verified read result after the delegated ledger is sealed.
// The join scheduler independently checks the same causal evidence.
export function publishCollectedMail({store,run,mandate_ref,verifyChildIssuer}){
 const ctx=authority(store,mandate_ref,verifyChildIssuer),binding=mailJoinBinding(run);
 const armed=store.eventByIdempotency('mail-join:armed:'+run)?.payload;
 requireOk(armed?.mandate_ref===mandate_ref&&Number.isInteger(armed.read_attempt)&&
   armed.read_attempt>=0&&armed.read_attempt<3,'invalid_armed_read');
 const request=store.eventByIdempotency('request:'+run),inbox=store.eventByIdempotency(armed.checkpoint);
 const suffix=':scan-'+armed.read_attempt,localId='budget:'+mandate_ref+':'+run+suffix;
 const local=store.listTopic('execution-budget:'+localId);
 const summary='sha256:'+digest(JSON.stringify(local));
 const settled=local.find(e=>e.event_type==='ExecutionBudgetSettlement');
 const paid=store.eventByIdempotency('execution-budget:settle:budget:'+root+
   ':delegate:close:delegate:'+localId+':'+request?.payload.correlation_id+suffix);
 requireOk(request?.topic.id===binding.child_ref&&request.actor_ref==='agent:jhn'&&request.mandate_ref===root&&
   inbox?.topic.id===binding.child_ref&&inbox.actor_ref==='agent:jhn.subagent:worker'&&
   inbox.payload.body_sha256===request.payload.expected&&local[0]?.payload.mandate_ref===mandate_ref&&
   local[0].payload.principal_ref===principal&&local.at(-1)?.event_type==='ExecutionBudgetSeal'&&
   settled?.payload.evidence?.actor_ref==='agent:jhn.subagent:worker'&&
   settled.payload.evidence.capability==='agent.mail.receive'&&settled.payload.evidence.outcome==='completed'&&
   paid?.payload.evidence?.source_hash===summary&&paid.payload.evidence.child_budget_id===localId&&
   paid.payload.usage.max_steps===1,'invalid_collection_evidence');
 if(store.eventByIdempotency('read:'+run))return 'already_published';
 requireOk(ctx.allowed(),'collection_authority_denied');
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
 const reservation=ledger.reserve({idempotency_key:'mail-receipt:'+run,expected_version:ledger.snapshot().version,demand:{max_steps:1}});
 requireOk(reservation.ok&&!reservation.duplicate,'receipt_needs_reconciliation');
 const r=store.append({topic_id:binding.child_ref,actor_id:'agent:jhn',mandate_ref:root,
  visibility:'restricted',epistemic_status:'observed',idempotency_key:'read:'+run,
  parent_event_ids:[request.event_id,inbox.event_id,settled.event_id,paid.event_id],
  payload:{profile:'cop.continuation-dispatch/v1',phase:'handler_completed',parent_packet_status:'completed',
   digest:inbox.payload.body_sha256,budget_hash:summary}});
 const paidResult=ledger.settle({reservation_id:reservation.reservation.reservation_id,
  expected_version:ledger.snapshot().version,usage:{max_steps:r.ok?1:0},
  evidence:{capability:'cogentia.continuation.result.submit',receipt_ref:r.ok?'read:'+run:null}});
 requireOk(r.ok&&paidResult.ok,'receipt_needs_reconciliation');
 return 'published';
}

export function createMailCollectionScheduler({store,collect,publish}){
 let active=false,busy=false,ready,head=-1,queue=[];
 function candidate(){
  const seq=store.topicCommitment(topic)?.seq??0;
  if(seq!==head){
   const states=new Map();
   for(const e of store.listTopic(topic)){
    const p=e.payload;
    if(e.actor_ref!=='agent:jhn'||e.mandate_ref!==root||p.profile!=='cop.mail-collection/v1'||!valid(p.run))continue;
    states.set(p.run,{...states.get(p.run),...p});
   }
   queue=[...states.values()].filter(p=>p.phase==='queued'||p.phase==='started'||p.phase==='collected');head=seq;
  }
  return queue.find(p=>p.phase!=='queued'||!p.requires_submission||
   store.eventByIdempotency('mail-dispatch:submitted:'+p.run));
 }
 function arm(){
  if(active)scheduler.register({continuationId:'mail-collection-recovery',resumeTo:'handler:mail-collection',
   conditions:{resumeAfter:new Date(Date.now()+250).toISOString()}});
 }
 const scheduler=new COPScheduler(new COPBus({name:'mail-collection'}),{
  admissionResolver:(_,context)=>{
   if(!active||busy)return false;
   try{if(context.phase!=='pre_execution')ready=candidate();return !!ready}catch{return false}
  },
  handlerResolver:async()=>async()=>{
   if(!active||busy||!ready)return;
   const job=ready;busy=true;
   try{
    if(job.phase==='collected'||job.phase==='started'&&store.eventByIdempotency('mail-join:armed:'+job.run)){
     await publish(job);
     append(store,job.run,'completed');return;
    }
    if(job.phase==='started'){
     append(store,job.run,'needs_reconciliation',{reason:'interrupted_attempt'});
     return;
    }
    append(store,job.run,'started',{mandate_ref:job.mandate_ref});
    const result=await collect(job);
    append(store,job.run,result==='staged'?'collected':'needs_reconciliation',
      {mandate_ref:job.mandate_ref,reason:result==='staged'?'matched':'bounded_watch_expired'});
   }catch{
    try{append(store,job.run,'needs_reconciliation',{reason:'collection_failed'})}
    catch{console.error('mail_collection_record_failed')}
   }finally{busy=false;ready=null;setImmediate(arm)}
  }
 });
 return {start(){if(!active){active=true;scheduler.start();arm()}},
  stop(){active=false;scheduler.stop()}};
}
