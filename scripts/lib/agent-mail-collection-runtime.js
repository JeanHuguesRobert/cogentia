import {createHash} from 'node:crypto';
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
export async function queueMailCollection({store,run,mandate_ref,verifyChildIssuer}){
 requireOk(valid(run),'invalid_run');
 const ctx=authority(store,mandate_ref,verifyChildIssuer);
 const binding=mailJoinBinding(run),receipt='read:'+run;
 const request=store.eventByIdempotency('request:'+run);
 const bridge=createMailPacketBridge({store,binding,authorize:()=>ctx.allowed(),execute:()=>{throw Error('unused')}});
 const msg=await bridge.prepareDispatch(receipt);
 requireOk(request?.topic.id===binding.child_ref&&request.actor_ref==='agent:jhn'&&request.mandate_ref===root&&
  request.payload.action==='agent.mail.receive'&&request.payload.expected===digest(msg.body)&&
  request.payload.correlation_id===msg.correlation_id,'invalid_collection_request');
 return append(store,run,'queued',{mandate_ref});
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

// One bounded attempt per explicit request. An interrupted attempt is
// reconciled from its journal instead of silently spending again.
export function createMailCollectionRunner({store,verifyChildIssuer,credentialBroker}){
 return async function collect({run,mandate_ref}){
  const ctx=authority(store,mandate_ref,verifyChildIssuer),binding=mailJoinBinding(run),receipt='read:'+run;
  const bridge=createMailPacketBridge({store,binding,authorize:()=>ctx.allowed(),execute:()=>{throw Error('unused')}});
  const msg=await bridge.prepareDispatch(receipt);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
  function allocate(id,key){
   requireOk(ctx.allowed(),'collection_authority_denied');
   const d=reserveEventSourcedDelegatedBudget({store,parent_ledger:ledger,child_budget_id:id,
    child_mandate_ref:mandate_ref,principal_ref:principal,allocation:{max_steps:1},idempotency_key:key});
   requireOk(d.ok&&!d.duplicate,'collection_allocation_failed');
   return d;
  }
  const watch=allocate('budget:'+mandate_ref+':watch-'+run,'watch-'+run);
  let attempts=0,status='waiting_for_mail';
  try{
   const authorize=createWorkerMailAuthorizer({store,verifyChildIssuer,mandate_ref,delegation:watch});
   await watchLocalJmapMail({agent:binding.to,authorize,credentialBroker,signal:controller.signal,
    onConnected:async()=>scan(),onChange:async()=>scan()});
   return status;
  }finally{clearTimeout(timer);const closed=watch.close();requireOk(closed.ok,'watch_settlement_unknown')}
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
 };
}

export function createMailCollectionScheduler({store,collect}){
 let active=false,busy=false,ready,head=-1,queue=[];
 function candidate(){
  const seq=store.topicCommitment(topic)?.seq??0;
  if(seq!==head){
   const states=new Map();
   for(const e of store.listTopic(topic)){
    const p=e.payload;
    if(e.actor_ref!=='agent:jhn'||e.mandate_ref!==root||p.profile!=='cop.mail-collection/v1'||!valid(p.run))continue;
    states.set(p.run,p);
   }
   queue=[...states.values()].filter(p=>p.phase==='queued'||p.phase==='started');head=seq;
  }
  return queue[0];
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
    if(job.phase==='started'){
     append(store,job.run,'needs_reconciliation',{reason:'interrupted_attempt'});
     return;
    }
    append(store,job.run,'started',{mandate_ref:job.mandate_ref});
    const result=await collect(job);
    append(store,job.run,result==='staged'?'collected':'needs_reconciliation',
      {reason:result==='staged'?'matched':'bounded_watch_expired'});
   }catch{
    try{append(store,job.run,'needs_reconciliation',{reason:'collection_failed'})}
    catch{console.error('mail_collection_record_failed')}
   }finally{busy=false;ready=null;setImmediate(arm)}
  }
 });
 return {start(){if(!active){active=true;scheduler.start();arm()}},
  stop(){active=false;scheduler.stop()}};
}
