/** Bind MCP caller identity to a Twin mailbox before COP dispatch.
 * No caller-controlled 'from'/'agent' can switch the resolved identity.
 * Actual mandate, issuer provenance and budget must still be verified by the
 * injected canonical COP authorizer; this only binds verified caller identity.
 */
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';

const ACTORS=Object.freeze({
  'agent:jhn':'john@mail.fractavolta.com',
  'agent:jhn.subagent:worker':'john-worker@mail.fractavolta.com',
});
function fail(code){throw Object.assign(new Error(code),{error_class:code});}
// A parent may read a minor's mailbox. The canonical agent projection
// supplies both the relationship and the independently recorded majority.
export function isJohnOwnedMailbox(address,{store,isEnrolled=()=>false}={}){
  if(!store||typeof address!=='string'||!/^john-[a-z][a-z0-9-]{0,56}@mail\.fractavolta\.com$/.test(address))return false;
  const name=address.slice('john-'.length,-'@mail.fractavolta.com'.length);
  const refs=address==='john-worker@mail.fractavolta.com'
    ?['agent:jhn.subagent:worker']:['agent:jhn:'+name,'agent:jhn.subagent:'+name];
  const matches=refs.filter(agent_ref=>{
    const agent=projectLogicalAgent(store,{agent_ref});
    if(!agent.ok||!agent.exists||agent.twin_root_ref!=='twin:jhn'||agent.reports_to!=='agent:jhn'||
       agent.status==='retired')return false;
    if(address==='john-worker@mail.fractavolta.com')return true;
    const receipt=store.eventByIdempotency('mail-provision:'+agent_ref+':completed');
    return isEnrolled(address)===true&&receipt?.payload?.address===address&&receipt.payload.agent_ref===agent_ref;
  });
  return matches.length===1&&projectLogicalAgent(store,{agent_ref:matches[0]}).majority==='minor';
}
export function bindAgentMailCaller(auth,operation,args={},isOwnedMailbox=()=>false){
  if(!isResolvedCallerAuth(auth) || auth.auth!=='jhn' || auth.principal_ref!=='principal:jhn')fail('mail_verified_jhn_caller_required');
  const mailbox=ACTORS[auth.actor];
  if(!mailbox)fail('mail_agent_identity_unbound');
  if(operation==='send'&&auth.allowMutate!==true)fail('mail_mutation_authentication_required');
  const requested=operation==='send'?args.from:args.agent;
  if(requested!==mailbox && !(operation==='receive' && auth.actor==='agent:jhn' &&
      isOwnedMailbox(requested)===true))fail('mail_actor_sender_mismatch');
  return Object.freeze({principal_ref:auth.principal_ref,actor_ref:auth.actor,mailbox,
    target_mailbox:requested,mandate_ref:auth.mandate_ref,operation,auth});
}
