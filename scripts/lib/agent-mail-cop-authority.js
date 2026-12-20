/**
 * Inseme canonical admission adapter for intra-Twin JMAP messaging.
 * Reuses the independently verified John mandate, event-sourced budget and
 * optimistic reservations. Does not issue any mandate or synthesize rights.
 * No COP decision is made from the supplied email address or model claims.
 */
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {randomUUID,createHash} from 'node:crypto';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';

const REF='mandate:jhn:john-root';
const BUDGET='budget:'+REF;
const DIMENSION='max_steps';
const CONTRACT='cogentia.agent_mail_cop.v1';
const fail=code=>{throw Object.assign(new Error(code),{error_class:code});};
export function createCanonicalAgentMailAuthorizer({store,verifyIssuer,isOwnedMailbox=()=>false,transportMandateLabel='mandate:chatgpt-corpus-coding'}={}) {
  if(!store?.replay||!store?.listTopic||!store?.append||typeof verifyIssuer!=='function')fail('canonical_mail_authority_not_configured');
  // John reads owned sub-agent mailboxes under John's own mandate.
  return async function admit({request,caller}={}) {
    if(!request||!caller||caller.principal_ref!=='principal:jhn'||
       caller.actor_ref!=='agent:jhn'||caller.mailbox!=='john@mail.fractavolta.com')fail('mail_canonical_agent_binding_missing');
    const capability=request.capability;
    if(!['agent.mail.send','agent.mail.receive'].includes(capability))fail('mail_canonical_capability_invalid');
    if(capability==='agent.mail.send') {
      if(request.actor!==caller.mailbox||request.principal!=='principal:jhn')fail('mail_actor_scope_mismatch');
    } else if(request.agent!==caller.mailbox &&
      !(caller.target_mailbox===request.agent && isOwnedMailbox(request.agent)===true))
      fail('mail_actor_scope_mismatch');
    const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:BUDGET,limits:{max_steps:2048},require_authority_grant:true});
    const activeMandate=resolveMandate(store,REF);
    if(!activeMandate?.version)fail('mail_canonical_mandate_absent');
    const pre=assessJohnCopAuthority({store,auth:caller.auth,
      mandate_ref:REF,version_pin:activeMandate.version,capability,ledger,verifyIssuer,
      transport_mandate_label:transportMandateLabel});
    if(pre.preflight_ok!==true)fail(pre.error||'mail_canonical_mandate_denied');
    return reserveMail({request,caller,ledger,capability,mandate_ref:REF});
  };
}

// Internal worker composition only. The trusted host supplies the delegated
// ledger returned by reserveEventSourcedDelegatedBudget and the pinned
// createJohnDelegatedIssuerVerifier. Neither comes from MCP arguments.
export function createWorkerMailAuthorizer({store,verifyChildIssuer,mandate_ref,delegation,viewer_ref,now=()=>new Date()}={}){
  const actor_ref='agent:jhn.subagent:worker',mailbox='john-worker@mail.fractavolta.com';
  const ledger=delegation?.child_ledger;
  if(!store||!mandate_ref||mandate_ref===REF||typeof verifyChildIssuer!=='function'||
     delegation?.ok!==true||!ledger)fail('mail_worker_delegation_required');
  return async function authorize(request){
    const capability=request?.capability;
    if(capability==='agent.mail.send'){
      if(request.actor!==mailbox||request.principal!=='principal:jhn'||
         request.to!=='john@mail.fractavolta.com')fail('mail_actor_scope_mismatch');
    }else if(capability!=='agent.mail.receive'||request.agent!==mailbox)
      fail('mail_actor_scope_mismatch');
    const mandate=resolveMandate(store,mandate_ref);
    const parent=resolveMandate(store,REF);
    const proof=verifyChildIssuer({store,mandate,mandate_ref,parent_mandate:parent});
    if(!mandate||!parent||proof?.verified!==true||proof.delegation_depth!==1||
       proof.parent_mandate_ref!==REF||proof.parent_mandate_version!==parent.version||
       proof.mandate_ref!==mandate_ref||proof.principal_ref!=='principal:jhn'||
       mandate.logical_agent_ref!==actor_ref)fail('mail_worker_issuer_unverified');
    const grant=evaluateMandate(store,{mandate_ref,version_pin:mandate.version,
      expected_actor_ref:actor_ref,expected_principal_ref:'principal:jhn',at_time:now(),capability,demand:{max_steps:1}});
    if(!grant.granted)fail(grant.error||'mail_worker_denied');
    const budget=ledger.snapshot(),ceiling=mandate.scope.budget_ceiling.max_steps;
    if(!budget.has_grant||budget.mandate_ref!==mandate_ref||
       !Number.isSafeInteger(budget.limits?.max_steps)||budget.limits.max_steps>ceiling)
      fail('mail_worker_budget_mismatch');
    return reserveMail({request,caller:{actor_ref,mailbox},ledger,capability,mandate_ref,viewer_ref});
  };
}

export function reserveMail({request,caller,ledger,capability,mandate_ref,viewer_ref}){
    const correlationId=capability==='agent.mail.send'?request.correlation_id:`read:${request.agent}:${randomUUID()}`;
    if(typeof correlationId!=='string'||!correlationId||correlationId.length>160)fail('mail_correlation_invalid');
    const reservation=ledger.reserve({idempotency_key:`agent-mail:${capability}:${correlationId}`,
      expected_version:ledger.snapshot().version,demand:{[DIMENSION]:1}});
    if(!reservation.ok||reservation.duplicate)fail(reservation.error||'mail_duplicate_or_reserved');
    let completed=false;
    const reservationId=reservation.reservation.reservation_id;
    const decision={
      authorized:true,
      capability,
      principal:'principal:jhn',
      actor:request.actor||caller.mailbox,
      actor_ref:caller.actor_ref,mailbox:request.agent,
      agent:request.agent,
      to:request.to,subject:request.subject,body:request.body,
      correlation_id:request.correlation_id,
      authorization_id:reservationId,
      budget_reservation_id:reservationId,
      mandate_ref,
      schema:CONTRACT,
      async finalize({outcome,submission_id}={}) {
        if(completed)fail('mail_reservation_already_finalized');
        completed=true;
        const usage={max_steps:outcome==='submitted'||outcome==='completed'?1:0};
        const result=ledger.settle({reservation_id:reservationId,
          expected_version:ledger.snapshot().version,usage,
          evidence:{schema:CONTRACT,capability,outcome:outcome||'failed',
            actor_ref:caller.actor_ref,...(request.agent?{mailbox_ref:request.agent}:{}),...(viewer_ref?{viewer_ref}:{}),recipient:request.to||null,
            correlation_id:request.correlation_id||null,
            subject_hash:request.subject?createHash('sha256').update(request.subject).digest('hex'):null,
            submission_id:typeof submission_id==='string'&&submission_id.length<256?submission_id:null}});
        if(!result.ok)fail('mail_canonical_settlement_unconfirmed');
        return {ok:true,reservation_id:reservationId,usage};
      }
    };
    return decision;
}
