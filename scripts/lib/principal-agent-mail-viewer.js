/** Human-owned, read-only view of the Twin's independently enrolled mailboxes.
 * Authentication is supplied by the host. COP proofs and budgets remain canonical.
 */
import {randomUUID} from 'node:crypto';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {createAgentMail} from './agent-mail.js';
import {createWorkerMailAuthorizer,reserveMail} from './agent-mail-cop-authority.js';

const ROOT='mandate:jhn:john-root', CHILD='mandate:jhn:worker-mail-304', PRINCIPAL='principal:jhn';
const boxes=[
 {address:'john@mail.fractavolta.com',label:'John',actor:'agent:jhn',mandate:ROOT},
 {address:'john-worker@mail.fractavolta.com',label:'John worker',actor:'agent:jhn.subagent:worker',mandate:CHILD}
];
// These Principal-owned views are available only after canonical provisioning
// is confirmed. Reading still requires the live Principal session and root grant.
const privateMembers=[
 {address:'john-chatgpt@mail.fractavolta.com',label:'ChatGPT',actor:'agent:jhn:chatgpt',mandate:ROOT},
 {address:'john-claude@mail.fractavolta.com',label:'Claude',actor:'agent:jhn:claude',mandate:ROOT},
 {address:'john-mistral@mail.fractavolta.com',label:'Mistral',actor:'agent:jhn:mistral',mandate:ROOT}
];
const fail=code=>{throw Object.assign(Error(code),{error_class:code});};
export function createPrincipalAgentMailViewer({store,verifyIssuer,verifyChildIssuer,credentialBroker,authenticate,isEnrolled=()=>false,makeMail=createAgentMail}={}){
 function availableBoxes(){
  return [...boxes,...privateMembers.filter(box=>isEnrolled(box.address)===true)];
 }
 function check(box){
  const root=resolveMandate(store,ROOT);
  const proof=verifyIssuer({store,mandate:root,mandate_ref:ROOT});
  if(!root||proof?.verified!==true||proof.principal_ref!==PRINCIPAL||proof.mandate_ref!==ROOT)
   fail('mail_root_issuer_unverified');
  const rootGrant=evaluateMandate(store,{mandate_ref:ROOT,version_pin:root.version,
   expected_principal_ref:PRINCIPAL,expected_actor_ref:'agent:jhn',capability:'agent.mail.receive',demand:{max_steps:1}});
  if(!rootGrant.granted)fail('mail_root_mandate_denied');
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ROOT,
   limits:{max_steps:2048},require_authority_grant:true});
  const budget=ledger.snapshot(),ceiling=root.scope?.budget_ceiling?.max_steps;
  if(!budget.has_grant||budget.mandate_ref!==ROOT||!Number.isSafeInteger(ceiling)||
     !Number.isSafeInteger(budget.limits?.max_steps)||budget.limits.max_steps>ceiling)
   fail('mail_root_budget_denied');
  if(box.mandate!==ROOT){
   const child=resolveMandate(store,box.mandate);
   const childProof=verifyChildIssuer({store,mandate:child,mandate_ref:box.mandate,parent_mandate:root});
   if(!child||childProof?.verified!==true||childProof.delegation_depth!==1||
      childProof.parent_mandate_ref!==ROOT||childProof.parent_mandate_version!==root.version||
      childProof.mandate_ref!==box.mandate||childProof.principal_ref!==PRINCIPAL||
      child.logical_agent_ref!==box.actor)fail('mail_child_issuer_unverified');
   const grant=evaluateMandate(store,{mandate_ref:box.mandate,version_pin:child.version,
    expected_principal_ref:PRINCIPAL,expected_actor_ref:box.actor,capability:'agent.mail.receive',demand:{max_steps:1}});
   if(!grant.granted)fail('mail_child_mandate_denied');
  }
  return ledger;
 }
 async function owner(session){
  const result=await authenticate({session});
  if(result?.authenticated!==true||result.principal_ref!==PRINCIPAL)fail('principal_authentication_required');
 }
 return Object.freeze({
  async list({session}){
   await owner(session);
   return availableBoxes().filter(box=>{try{check(box);return true;}catch{return false;}})
    .map(({address,label})=>({address,label}));
  },
  async receive({session,address,limit=20}){
   await owner(session);
   const box=availableBoxes().find(b=>b.address===address);
   if(!box||!Number.isInteger(limit)||limit<1||limit>50)fail('invalid_mailbox_request');
   const ledger=check(box);
   let delegation;
   if(box.mandate!==ROOT){
    const id=randomUUID();
    delegation=reserveEventSourcedDelegatedBudget({store,parent_ledger:ledger,
     child_budget_id:'budget:'+box.mandate+':viewer:'+id,child_mandate_ref:box.mandate,
     principal_ref:PRINCIPAL,allocation:{max_steps:1},idempotency_key:'principal-view:'+id});
    if(!delegation.ok||delegation.duplicate)fail('mail_child_budget_unavailable');
   }
   try{
    const childAuthorize=delegation?createWorkerMailAuthorizer({store,verifyChildIssuer,
     mandate_ref:box.mandate,delegation,viewer_ref:PRINCIPAL}):null;
    const authorize=async request=>{
     if(request.capability!=='agent.mail.receive'||request.agent!==box.address)fail('mail_view_scope_denied');
     if(childAuthorize){
      const grant=await childAuthorize(request);
      return grant;
     }
     return reserveMail({request,caller:{actor_ref:PRINCIPAL,mailbox:box.address},ledger,
      capability:'agent.mail.receive',mandate_ref:ROOT,viewer_ref:PRINCIPAL});
    };
    return await makeMail({credentialBroker,authorize}).receive({agent:box.address,limit});
   }finally{
    if(delegation){const closed=delegation.close();if(!closed.ok)fail('mail_child_budget_settlement_unconfirmed');}
   }
  }
 });
}
