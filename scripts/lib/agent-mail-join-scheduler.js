// Private COP projection. Only a trusted local producer can arm a delivery
// verification. No polling of JMAP, dynamic callback, or caller-selected store.
import {createHash} from 'node:crypto';
import {COPBus} from '../../../inseme/packages/cop-kernel/src/bus.js';
import {COPScheduler} from '../../../inseme/packages/cop-kernel/src/scheduler.js';
import {projectParentJoin} from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';
import {evaluateMandate,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createMailPacketBridge} from './agent-mail-packet.js';

const topic='mail:joins:jhn',profile='cop.mail-join/v1',root='mandate:jhn:john-root';
const principal='principal:jhn',john='agent:jhn',worker='agent:jhn.subagent:worker';
const capability='cogentia.continuation.result.submit';
const hash=x=>createHash('sha256').update(x).digest('hex');
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9._-]{1,70}$/.test(x);
function requireOk(ok,reason){if(!ok)throw Error(reason)}
export function mailJoinBinding(run){
  requireOk(valid(run),'invalid_run');
  return {principal,project:'project:jhn',twin:'twin:jhn',sender_ref:john,recipient_ref:worker,
    from:'john@mail.fractavolta.com',to:'john-worker@mail.fractavolta.com',
    parent_ref:'packet:mail-parent-'+run,child_ref:'packet:mail-child-'+run,join_id:'inbox-'+run};
}

function record(store,run,phase,details={},parents=[]){
  const r=store.append({topic_id:topic,actor_id:john,subject_ref:mailJoinBinding(run).parent_ref,
    visibility:'restricted',epistemic_status:'observed',mandate_ref:root,parent_event_ids:parents,
    idempotency_key:'mail-join:'+phase+':'+run,payload:{profile,run,phase,...details}});
  requireOk(r.ok,'mail_join_record_failed');
  return r;
}

// Opt in after a real authorized read. Historical checkpoints do not opt in.
export function armMailJoin(store,{run,mandate_ref,checkpoint,read_attempt=null}){
  const binding=mailJoinBinding(run),row=store.eventByIdempotency(checkpoint);
  requireOk(/^mandate:jhn:[A-Za-z0-9._:-]{1,160}$/.test(mandate_ref)&&mandate_ref!==root,'bad_worker');
  requireOk(row?.topic.id===binding.child_ref&&row.actor_ref===worker&&
    row.payload.profile==='cop.mail-inbox/v1'&&row.payload.receipt==='read:'+run,'bad_checkpoint');
  const view=projectParentJoin(store,binding);
  requireOk(view.ok&&view.mode==='all'&&view.expected===1&&view.children[0].child_ref===binding.child_ref,'bad_join');
  requireOk(read_attempt===null||Number.isInteger(read_attempt)&&read_attempt>=0&&read_attempt<3,'bad_read_attempt');
  const r=record(store,run,'armed',{mandate_ref,checkpoint,...(read_attempt===null?{}:{read_attempt})},[row.event_id]);
  requireOk(r.event.payload.mandate_ref===mandate_ref&&r.event.payload.checkpoint===checkpoint,'conflicting_arm');
  return r;
}

function verifyDelivery(store,binding,job,source){
  const {run,mandate_ref,checkpoint}=job;
  const request=store.eventByIdempotency('request:'+run),inbox=store.eventByIdempotency(checkpoint);
  const n=job.read_attempt;
  requireOk(n==null||Number.isInteger(n)&&n>=0&&n<3,'bad_read_attempt');
  const suffix=n==null?'':':scan-'+n;
  const localId='budget:'+mandate_ref+':'+run+suffix;
  const local=store.listTopic('execution-budget:'+localId);
  const summary='sha256:'+hash(JSON.stringify(local));
  const settled=local.find(e=>e.event_type==='ExecutionBudgetSettlement');
  const read=settled?.payload.evidence;
  const paid=store.eventByIdempotency('execution-budget:settle:budget:'+root+
    ':delegate:close:delegate:'+localId+':'+request?.payload.correlation_id+suffix);
  const p=source.payload;
  requireOk(request?.topic.id===binding.child_ref&&request.actor_ref===john&&
    request.payload.action==='agent.mail.receive'&&inbox?.actor_ref===worker&&
    inbox.topic.id===binding.child_ref&&inbox.payload.body_sha256===request.payload.expected&&
    source.topic.id===binding.child_ref&&source.actor_ref===john&&
    p.profile==='cop.continuation-dispatch/v1'&&p.phase==='handler_completed'&&
    p.parent_packet_status==='completed'&&p.digest===inbox.payload.body_sha256&&p.budget_hash===summary&&
    local[0]?.payload.mandate_ref===mandate_ref&&local[0].payload.principal_ref===principal&&
    local.at(-1)?.event_type==='ExecutionBudgetSeal'&&read?.actor_ref===worker&&
    read.capability==='agent.mail.receive'&&read.outcome==='completed'&&
    paid?.payload.evidence?.source_hash===summary&&paid.payload.evidence.child_budget_id===localId&&
    paid.payload.usage.max_steps===1&&[request,inbox,settled,paid].every(e=>source.parent_event_ids.includes(e.event_id)),
    'invalid_delivery_evidence');
}

export function createMailJoinHandler({store,verifyChildIssuer,now=()=>new Date()}){
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
  return async job=>{
    const {run,mandate_ref}=job,binding=mailJoinBinding(run),receipt='read:'+run;
    const source=store.eventByIdempotency(receipt);
    if(!source)return 'waiting_for_receipt';
    const current=resolveMandate(store,root),child=resolveMandate(store,mandate_ref);
    const proof=verifyChildIssuer({store,mandate_ref,mandate:child,parent_mandate:current});
    requireOk(proof?.verified&&proof.delegation_depth===1&&proof.principal_ref===principal&&
      proof.parent_mandate_ref===root&&proof.parent_mandate_version===current.version&&
      child.logical_agent_ref===worker&&child.scope.allowed_actions.includes('agent.mail.receive'),'issuer_denied');
    const allowed=()=>{
      const snapshot=ledger.snapshot();
      return snapshot.has_grant&&snapshot.mandate_ref===root&&snapshot.available.max_steps>=1&&
        snapshot.limits.max_steps<=current.scope.budget_ceiling.max_steps&&
        evaluateMandate(store,{mandate_ref:root,version_pin:current.version,expected_principal_ref:principal,
          expected_actor_ref:john,at_time:now(),capability,demand:{max_steps:1}}).granted===true;
    };
    const view=projectParentJoin(store,binding);
    requireOk(view.ok&&view.mode==='all'&&view.expected===1&&view.children[0].child_ref===binding.child_ref,'bad_join');
    verifyDelivery(store,binding,job,source);
    const bridge=createMailPacketBridge({store,binding,
      authorize:(_,action,id)=>id===receipt&&['observe','verify','resume'].includes(action)&&allowed(),
      execute:async view=>{
        requireOk(allowed()&&view.expected===1&&view.successes===1&&view.children[0].result_ref===receipt,'not_admitted');
        const reservation=ledger.reserve({idempotency_key:'mail-join:'+run,
          expected_version:ledger.snapshot().version,demand:{max_steps:1}});
        requireOk(reservation.ok&&!reservation.duplicate,'budget_denied');
        const key='done:'+run;
        const result=store.append({topic_id:binding.parent_ref,actor_id:john,subject_ref:binding.parent_ref,
          mandate_ref:root,visibility:'restricted',epistemic_status:'observed',idempotency_key:key,
          parent_event_ids:[source.event_id],payload:{profile,phase:'delivery_verified',run,digest:source.payload.digest}});
        const paid=ledger.settle({reservation_id:reservation.reservation.reservation_id,
          expected_version:ledger.snapshot().version,usage:{max_steps:result.ok?1:0},
          evidence:{profile,capability,receipt_ref:result.ok?key:null}});
        return {ok:result.ok&&!result.duplicate&&paid.ok,receipt_ref:key};
      }});
    return (await bridge.retryDispatch(receipt)).status;
  };
}

// The kernel reevaluates deferred timers on its normal heartbeat. An idle
// pass reads only the topic head; a waiting pass looks up bounded receipt keys.
export function createMailJoinScheduler({store,runJoin}){
  let head,active=false,busy=false,cursor=0,ready,queue=[];
  const cooldown=new Map();
  function candidate(){
    const next=store.topicCommitment(topic)?.seq??0;
    if(next!==head){
      const pending=new Map();
      for(const row of store.listTopic(topic)){
        const p=row.payload;
        if(p.profile!==profile||!valid(p.run)||row.actor_ref!==john||row.mandate_ref!==root)continue;
        if(p.phase==='armed')pending.set(p.run,p);
        else if(['parent_resumed','already_resumed','needs_reconciliation','cancelled'].includes(p.phase))
          pending.delete(p.run);
      }
      queue=[...pending.values()];head=next;
      for(const id of cooldown.keys())if(!pending.has(id))cooldown.delete(id);
    }
    for(let i=0;i<Math.min(32,queue.length);i++){
      cursor%=queue.length;
      const job=queue[cursor++];
      if((cooldown.get(job.run)||0)<=Date.now()&&store.eventByIdempotency('read:'+job.run))return job;
    }
  }
  function arm(){
    if(active)scheduler.register({continuationId:'mail-join-recovery',resumeTo:'handler:mail-join',
      conditions:{resumeAfter:new Date(Date.now()+250).toISOString()}});
  }
  const scheduler=new COPScheduler(new COPBus({name:'agent-mail'}),{
    admissionResolver:(_,context)=>{
      if(!active||busy)return false;
      try{
        if(context.phase!=='pre_execution')ready=candidate();
        return !!ready;
      }catch{console.error('mail_join_projection_failed');return false}
    },
    handlerResolver:async()=>async()=>{
      if(!active||busy||!ready)return;
      const job=ready;busy=true;
      try{
        const status=await runJoin(job);
        if(['parent_resumed','already_resumed','needs_reconciliation'].includes(status))
          record(store,job.run,status);
        else cooldown.set(job.run,Date.now()+30000);
      }catch(error){
        cooldown.set(job.run,Date.now()+60000);
        const reason=['issuer_denied','invalid_delivery_evidence','mail_packet_not_authorized',
          'missing_mail_checkpoint','mail_receipt_unverified','bad_join'].includes(error?.message)
          ? error.message : 'check_failed';
        try{record(store,job.run,'deferred',{reason})}catch{console.error('mail_join_defer_failed')}
      }finally{
        busy=false;ready=null;
        // Let COPScheduler retire the completed slot before registering it again.
        setImmediate(arm);
      }
    }
  });
  return {
    start(){if(!active){active=true;scheduler.start();arm()}},
    stop(){if(active){active=false;scheduler.stop()}}
  };
}
