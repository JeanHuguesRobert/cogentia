import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';

const root='mandate:jhn:john-root',principal='principal:jhn',capability='agent.mail.provision';
const run=promisify(execFile);
const agentPattern=/^agent:jhn\.subagent:([a-z][a-z0-9-]{0,56})$/;
function agentName(ref){
 const match=typeof ref==='string'&&agentPattern.exec(ref);
 if(!match)throw Error('mail_provision_agent_invalid');
 return 'john-'+match[1];
}
const providerPath='/srv/cogentia/repos/operium/scripts/ops/provision-stalwart-jhn-private-fracta2.py';
// The local provider owns Stalwart recovery mode and credentials. Its output
// stays on the server. No secret is returned by this adapter.
export async function provisionStalwartMailbox(name){
 if(!/^john-[a-z][a-z0-9-]{0,56}$/.test(name))throw Error('mail_provision_name_invalid');
 const {stdout}=await run('sudo',['-n','python3',providerPath,'--account',name,'--apply'],
  {timeout:120000,maxBuffer:65536,encoding:'utf8'});
 if(!stdout.includes('PASS: provisioned/reconciled private mailboxes')||
    !(stdout.includes('CREATED '+name+'@mail.fractavolta.com')||stdout.includes('ALREADY_PRESENT '+name+' ')))
  throw Error('mail_provision_outcome_unknown');
 return {ok:true};
}
export function createAgentMailProvisioner({store,verifyIssuer,provider=provisionStalwartMailbox}={}){
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
 function preflight(auth,agent_ref){
  if(auth?.actor!=='agent:jhn')throw Error('mail_provision_actor_denied');
  const current=resolveMandate(store,root);
  const pre=assessJohnCopAuthority({store,auth,mandate_ref:root,version_pin:current?.version,
   capability,ledger,verifyIssuer,transport_mandate_label:'mandate:chatgpt-corpus-coding'});
  if(!pre.preflight_ok)throw Error(pre.error||'mail_provision_denied');
  return agentName(agent_ref);
 }
 async function provision({auth,agent_ref}){
  const name=preflight(auth,agent_ref);
  const agent=projectLogicalAgent(store,{agent_ref});
  if(!agent.ok||!agent.exists||!['declared','available'].includes(agent.status)||
     agent.twin_root_ref!=='twin:jhn'||agent.reports_to!=='agent:jhn')
   throw Error('mail_provision_agent_unbound');
  const address=name+'@mail.fractavolta.com',key='mail-provision:'+agent_ref;
  const previous=store.eventByIdempotency(key+':completed');
  if(previous){
   const paid=store.listTopic('execution-budget:budget:'+root).some(e=>
    e.event_type==='ExecutionBudgetSettlement'&&e.payload.evidence?.receipt_ref===key+':completed');
   if(!paid)throw Error('mail_provision_needs_reconciliation');
   return {ok:true,status:'already_provisioned',agent_ref,address};
  }
  if(store.eventByIdempotency(key+':intent'))throw Error('mail_provision_needs_reconciliation');
  const reservation=ledger.reserve({idempotency_key:key,expected_version:ledger.snapshot().version,demand:{max_steps:1}});
  if(!reservation.ok||reservation.duplicate)throw Error('mail_provision_budget_denied');
  const record=phase=>store.append({topic_id:'mail:provision:jhn',actor_id:'agent:jhn',mandate_ref:root,
   visibility:'restricted',epistemic_status:'observed',idempotency_key:key+':'+phase,
   payload:{profile:'cop.agent-mail-provision/v1',phase,agent_ref,address}});
  const intent=record('intent');
  if(!intent.ok||intent.duplicate)throw Error('mail_provision_needs_reconciliation');
  // A failure may occur after the provider changed Stalwart. Keep the
  // reservation and intent for reconciliation instead of retrying.
  let outcome;
  try{outcome=await provider(name);}catch{throw Error('mail_provision_needs_reconciliation');}
  if(!outcome?.ok)throw Error('mail_provision_needs_reconciliation');
  const receipt=record('completed');
  const settled=ledger.settle({reservation_id:reservation.reservation.reservation_id,
   expected_version:ledger.snapshot().version,usage:{max_steps:1},
   evidence:{capability,receipt_ref:key+':completed'}});
  if(!receipt.ok||!settled.ok)throw Error('mail_provision_needs_reconciliation');
  return {ok:true,status:'provisioned',agent_ref,address};
 };
 return Object.assign(provision,{preflight});
}
