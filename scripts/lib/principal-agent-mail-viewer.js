/** Human-owned, read-only view of the Twin's independently enrolled mailboxes.
 * Authentication is supplied by the host. COP proofs and budgets remain canonical.
 */
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createAgentMail} from './agent-mail.js';
import {projectMailThread} from './agent-mail-observation.js';
import {reserveMail} from './agent-mail-cop-authority.js';

const ROOT='mandate:jhn:john-root', PRINCIPAL='principal:jhn';
const boxes=[
 {address:'john@mail.fractavolta.com',label:'John',actor:'agent:jhn',mandate:ROOT},
 {address:'john-worker@mail.fractavolta.com',label:'John worker',actor:'agent:jhn.subagent:worker',mandate:ROOT}
];
// These Principal-owned views are available only after canonical provisioning
// is confirmed. Reading still requires the live Principal session and root grant.
const privateMembers=[
 {address:'john-chatgpt@mail.fractavolta.com',label:'ChatGPT',actor:'agent:jhn:chatgpt',mandate:ROOT},
 {address:'john-claude@mail.fractavolta.com',label:'Claude',actor:'agent:jhn:claude',mandate:ROOT},
 {address:'john-mistral@mail.fractavolta.com',label:'Mistral',actor:'agent:jhn:mistral',mandate:ROOT}
];
const fail=code=>{throw Object.assign(Error(code),{error_class:code});};
export function createPrincipalAgentMailViewer({store,verifyIssuer,credentialBroker,authenticate,isEnrolled=()=>false,isOwnedMailbox=()=>false,makeMail=createAgentMail}={}){
 function availableBoxes(){
  return [boxes[0],...boxes.slice(1).filter(box=>isOwnedMailbox(box.address)===true),
    ...privateMembers.filter(box=>isEnrolled(box.address)===true&&isOwnedMailbox(box.address)===true)];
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
  async observeThread({session,thread}){
   await owner(session);
   if(isOwnedMailbox('john-worker@mail.fractavolta.com')!==true)fail('mail_owner_access_denied');
   check(boxes[0]);
   return projectMailThread(store,thread);
  },
  async receive({session,address,limit=20}){
   await owner(session);
   const box=availableBoxes().find(b=>b.address===address);
   if(!box||!Number.isInteger(limit)||limit<1||limit>50)fail('invalid_mailbox_request');
   const ledger=check(box);
   const authorize=async request=>{
    if(request.capability!=='agent.mail.receive'||request.agent!==box.address)fail('mail_view_scope_denied');
    return reserveMail({request,caller:{actor_ref:PRINCIPAL,mailbox:box.address},ledger,
     capability:'agent.mail.receive',mandate_ref:ROOT,viewer_ref:PRINCIPAL});
   };
   return makeMail({credentialBroker,authorize,isEnrolled}).receive({agent:box.address,limit});
  }
 });
}
