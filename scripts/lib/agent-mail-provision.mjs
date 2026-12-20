import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {createLocalStalwartCredentialBroker} from './agent-mail-credential-broker.js';

const root='mandate:jhn:john-root',capability='agent.mail.provision';
const agentPattern=/^agent:jhn(?:[.]subagent)?:([a-z][a-z0-9-]{0,56})$/;
function agentName(ref){
 const match=typeof ref==='string'&&agentPattern.exec(ref);
 if(!match)throw Error('mail_provision_agent_invalid');
 return 'john-'+match[1];
}
function matchingRefs(name){
 const suffix=name.slice(5);
 return ['agent:jhn:'+suffix,'agent:jhn.subagent:'+suffix];
}
// The service is confined with NoNewPrivileges. Privileged Stalwart recovery
// is an explicit node-owner operation. Never invoke sudo from the MCP service.
async function verifyLocalMailbox(address){
 const broker=createLocalStalwartCredentialBroker();
 let password;
 try{({password}=await broker(address));}
 catch(e){if(e.error_class==='mail_agent_not_enrolled')return false;throw e;}
 const basic=Buffer.from(address+':'+password).toString('base64');
 const response=await fetch('http://127.0.0.1:8080/jmap/session',{
  headers:{authorization:'Basic '+basic},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('mail_provision_session_unverified');
 const session=await response.json(),account=session?.primaryAccounts?.['urn:ietf:params:jmap:mail'];
 if(!account||!session?.accounts?.[account])throw Error('mail_provision_session_unverified');
 return true;
}
export function createAgentMailProvisioner({store,verifyIssuer,verifyMailbox=verifyLocalMailbox}={}){
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+root,require_authority_grant:true});
 const settled=key=>store.listTopic('execution-budget:budget:'+root).some(e=>
  e.event_type==='ExecutionBudgetSettlement'&&e.payload.evidence?.receipt_ref===key+':completed');
 function preflight(auth,agent_ref){
  if(auth?.actor!=='agent:jhn')throw Error('mail_provision_actor_denied');
  const current=resolveMandate(store,root);
  const pre=assessJohnCopAuthority({store,auth,mandate_ref:root,version_pin:current?.version,
   capability,ledger,verifyIssuer,transport_mandate_label:'mandate:chatgpt-corpus-coding'});
  if(!pre.preflight_ok)throw Error(pre.error||'mail_provision_denied');
  return agentName(agent_ref);
 }
 function mailboxBound(address,includeSuspended=false){
  if(typeof address!=='string'||!address.endsWith('@mail.fractavolta.com'))return false;
  const name=address.slice(0,-'@mail.fractavolta.com'.length);
  if(!/^john-[a-z][a-z0-9-]{0,56}$/.test(name))return false;
  return matchingRefs(name).some(agent_ref=>{
   const key='mail-provision:'+agent_ref,agent=projectLogicalAgent(store,{agent_ref});
   const completed=store.eventByIdempotency(key+':completed');
   return agent.ok&&agent.exists&&agent.twin_root_ref==='twin:jhn'&&agent.reports_to==='agent:jhn'&&
    (['declared','available','hibernated'].includes(agent.status)||(includeSuspended&&agent.status==='suspended'))&&
    completed?.payload?.address===address&&settled(key);
  });
 }
 function enrolled(address){return mailboxBound(address);}
 function readable(address){return mailboxBound(address,true);}
 async function provision({auth,agent_ref}){
  const name=preflight(auth,agent_ref),address=name+'@mail.fractavolta.com';
  const agent=projectLogicalAgent(store,{agent_ref});
  if(!agent.ok||!agent.exists||!['declared','available'].includes(agent.status)||
     agent.twin_root_ref!=='twin:jhn'||agent.reports_to!=='agent:jhn')
   throw Error('mail_provision_agent_unbound');
  for(const other of matchingRefs(name)){
   if(other!==agent_ref && store.eventByIdempotency('mail-provision:'+other+':intent'))
    throw Error('mail_provision_address_already_bound');
  }
  const key='mail-provision:'+agent_ref,completed=store.eventByIdempotency(key+':completed');
  if(completed){
   if(!settled(key))throw Error('mail_provision_needs_reconciliation');
   return {ok:true,status:'already_provisioned',agent_ref,address};
  }
  let intent=store.eventByIdempotency(key+':intent');
  const record=(phase,extra={})=>store.append({topic_id:'mail:provision:jhn',actor_id:'agent:jhn',mandate_ref:root,
   visibility:'restricted',epistemic_status:'observed',idempotency_key:key+':'+phase,
   payload:{profile:'cop.agent-mail-provision/v1',phase,agent_ref,address,...extra}});
  if(!intent){
   const reservation=ledger.reserve({idempotency_key:key,expected_version:ledger.snapshot().version,demand:{max_steps:1}});
   if(!reservation.ok||reservation.duplicate)throw Error('mail_provision_budget_denied');
   const saved=record('intent',{reservation_id:reservation.reservation.reservation_id});
   if(!saved.ok||saved.duplicate)throw Error('mail_provision_needs_reconciliation');
   intent={payload:{reservation_id:reservation.reservation.reservation_id}};
  }
  const reservation_id=intent.payload?.reservation_id;
  if(typeof reservation_id!=='string')throw Error('mail_provision_needs_reconciliation');
  if(!await verifyMailbox(address)){
   return {ok:false,status:'owner_action_required',agent_ref,address,
    next:'Run the node-owner Stalwart provisioning command, then repeat this operation to verify the mailbox.',
    owner_command:"ssh -tt fracta2 'sudo python3 /srv/cogentia/repos/operium/scripts/ops/provision-stalwart-jhn-private-fracta2.py --account "+name+" --apply'"};
  }
  const receipt=record('completed',{reservation_id});
  if(!receipt.ok)throw Error('mail_provision_needs_reconciliation');
  const settlement=ledger.settle({reservation_id,expected_version:ledger.snapshot().version,
   usage:{max_steps:1},evidence:{capability,receipt_ref:key+':completed'}});
  if(!settlement.ok)throw Error('mail_provision_needs_reconciliation');
  return {ok:true,status:'provisioned',agent_ref,address};
 }
 return Object.assign(provision,{preflight,enrolled,readable});
}
