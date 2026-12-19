/** Owner-consented extension of the EXISTING Step ledger. No issuer or MCP
 * capability is created here. The funding callback runs only inside the
 * authenticated consent transaction, after the exact mandate amendment. */
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger,recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {rootStepBudgetId} from './john-root-step-budget.mjs';
const REF='mandate:jhn:john-root',BUDGET='budget:'+REF,PRINCIPAL='principal:jhn';
const deny=error=>({ok:false,error,mandate_amended:false});
const same=(a,b)=>hashPayload(a)===hashPayload(b);
const ledger=store=>createEventSourcedExecutionBudgetLedger({store,budget_id:BUDGET,require_authority_grant:true});
export function onlyStepCeilingIncrease(before,after){
 if(!before||!after||before.mandate_id!==REF||after.mandate_id!==REF||
    before.principal_ref!==PRINCIPAL||after.principal_ref!==PRINCIPAL||
    before.logical_agent_ref!=='agent:jhn'||after.logical_agent_ref!==before.logical_agent_ref||
    before.valid_from!==after.valid_from||before.valid_until!==after.valid_until||
    before.status!=='active'||after.status!=='active')return false;
 const a=before.scope?.budget_ceiling,b=after.scope?.budget_ceiling;
 if(!a||!b||Object.keys(a).length!==1||Object.keys(b).length!==1||
    !Number.isSafeInteger(a.max_steps)||!Number.isSafeInteger(b.max_steps)||b.max_steps<=a.max_steps)return false;
 return same({...before.scope,budget_ceiling:b},after.scope);
}
export function johnStepBudgetPlan({store,verifyIssuer,maxSteps,atTime=new Date()}={}){
 try{
  if(!Number.isSafeInteger(maxSteps)||maxSteps<1)return deny('invalid_step_ceiling');
  const current=resolveMandate(store,REF);
  if(!current||current.principal_ref!==PRINCIPAL||current.logical_agent_ref!=='agent:jhn'||
     !/^v[1-9]\d*$/.test(current.version)||current.status!=='active')return deny('root_authority_unverified');
  const proof=verifyIssuer({store,mandate:current,mandate_ref:REF});
  if(proof?.verified!==true||proof.principal_ref!==PRINCIPAL||proof.mandate_ref!==REF||
     !evaluateMandate(store,{mandate_ref:REF,version_pin:current.version,expected_principal_ref:PRINCIPAL,
       expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:atTime}).granted)return deny('root_authority_unverified');
  if(typeof store.auditTopicCommitment==='function'&&
     (!store.auditTopicCommitment('mandate:'+REF)?.ok||!store.auditTopicCommitment('execution-budget:'+BUDGET)?.ok))
   return deny('root_budget_history_unverified');
  if(rootStepBudgetId(store,current)!==BUDGET)return deny('canonical_step_budget_ambiguous');
  const budget=ledger(store).snapshot(),prior=current.scope?.budget_ceiling?.max_steps;
  if(!budget.has_grant||budget.mandate_ref!==REF||Object.keys(current.scope.budget_ceiling||{}).length!==1||
     Object.keys(budget.limits||{}).length!==1||budget.limits.max_steps!==prior||
     !Number.isSafeInteger(prior)||!Number.isSafeInteger(budget.authority_version)||
     budget.authority_version<1||!Number.isSafeInteger(budget.authority_version+1))return deny('step_budget_scope_mismatch');
  if(maxSteps===prior){
   const grant=store.listTopic('execution-budget:'+BUDGET).findLast(e=>e.payload?.kind==='ExecutionBudgetGrant');
   const evidence=current.metadata?.amendment?.approval_evidence_ref;
   const prefix='owner-consented-step-ceiling:'+current.version+':'+evidence+':';
   const hash=grant?.payload?.reason?.startsWith(prefix)?grant.payload.reason.slice(prefix.length):null;
   if(!evidence||!/^sha256:[a-f0-9]{64}$/.test(hash||'')||grant.payload.authority_version!==budget.authority_version)
    return deny('step_ceiling_must_increase');
   return {ok:true,already_applied:true,plan_hash:hash,mandate_ref:REF,mandate_version:current.version,
    approval_evidence_ref:evidence,budget:{budget_id:BUDGET,grant_event_id:grant.event_id,
     authority_version:budget.authority_version,limits:budget.limits,settled:budget.settled,
     reserved:budget.reserved,available:budget.available}};
  }
  if(maxSteps<prior)return deny('step_ceiling_must_increase');
  const scope={...structuredClone(current.scope),budget_ceiling:{max_steps:maxSteps}};
  const mandate={mandate_ref:REF,principal_ref:PRINCIPAL,expected_version:current.version,scope,
   valid_from:current.valid_from,valid_until:current.valid_until,
   reason:`Extension du plafond cumulé du budget COP Steps de ${prior} à ${maxSteps}, même registre, consommations et réservations conservées, aucune autre modification de droits ni du quota natif.`};
  const nextVersion='v'+(Number(current.version.slice(1))+1);
  const binding={mandate,budget_id:BUDGET,previous_ceiling:prior,next_authority_version:budget.authority_version+1};
  return {ok:true,ready_for_issuance:true,requires_owner_consent:true,mandate_ref:REF,
   previous_version:current.version,next_version:nextVersion,mandate,plan_hash:hashPayload(binding),
   previous_ceiling:prior,max_steps:maxSteps,budget_id:BUDGET,next_authority_version:budget.authority_version+1,
   budget_snapshot_for_review:{limits:budget.limits,settled:budget.settled,reserved:budget.reserved,available:budget.available,
    projected_available:maxSteps-budget.settled.max_steps-budget.reserved.max_steps},mandate_amended:false};
 }catch{return deny('step_budget_plan_unavailable')}
}
// Called by protected consent composition under the same BEGIN IMMEDIATE
// transaction. Any failure rolls back the consent, amendment and grant.
export function fundConsentedStepExtension(tx,proposal,result,plan){
 const current=resolveMandate(tx,REF),versions=tx.listTopic('mandate:'+REF).filter(e=>e.payload?.kind==='MandateDeclaration');
 const previous=versions.at(-2)?.payload,latest=versions.at(-1)?.payload;
 const before=ledger(tx).snapshot();
 if(!plan?.ok||result?.ok!==true||result.version!==plan.next_version||
    proposal.previous_version!==plan.previous_version||proposal.new_version!==plan.next_version||
    !same(proposal.scope,plan.mandate.scope)||proposal.reason!==plan.mandate.reason||
    !current||!same(current,latest)||!onlyStepCeilingIncrease(previous,current)||
    current.version!==result.version||current.scope.budget_ceiling.max_steps!==plan.max_steps||
    current.metadata?.amendment?.approval_evidence_ref!==result.receipt?.approval_evidence_ref||
    before.limits.max_steps!==plan.previous_ceiling||before.authority_version+1!==plan.next_authority_version)
  throw Error('step_budget_extension_precondition_failed');
 const grant=recordExecutionBudgetGrant(tx,{budget_id:BUDGET,mandate_ref:REF,principal_ref:PRINCIPAL,
   limits:{max_steps:plan.max_steps},authority_version:plan.next_authority_version,
   reason:'owner-consented-step-ceiling:'+result.version+':'+result.receipt.approval_evidence_ref+':'+plan.plan_hash});
 const after=ledger(tx).snapshot();
 if(after.limits.max_steps!==plan.max_steps||after.authority_version!==plan.next_authority_version||
    !same(before.reserved,after.reserved)||!same(before.settled,after.settled)||
    after.available.max_steps!==before.available.max_steps+plan.max_steps-plan.previous_ceiling)
  throw Error('step_budget_extension_readback_failed');
 return {budget:{budget_id:BUDGET,grant_event_id:grant.event.event_id,authority_version:after.authority_version,
   limits:after.limits,settled:after.settled,reserved:after.reserved,available:after.available}};
}
