/** Native OAuth result return uses the existing COP continuation/receipt
 * protocol. Current session admission identifies the transport actor; the
 * independently verified, exact assigned mandate is the authority.
 * This module neither issues mandates nor commissions/distributes work.
 */
import {admitSupabaseMcpSession,readAdmittedMcpOAuthContext} from './mcp-oauth-admission.js';
import {RESULT_RETURN_CAPABILITY} from './cogentia-mcp-judgment-result-host.js';
import {evaluateMandate,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {continuationContextFromRecords} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import * as receiptAdapter from '../../../inseme/packages/cop-core/src/sqlite-mcp-result-receipt-store.js';
// Older deployed Inseme releases can still serve the legacy ingress.
// Native OAuth may be composed only with the versioned transaction guard.
export const hasOAuthResultAuthorityGuard=()=>receiptAdapter.MCP_RESULT_RECEIPT_AUTHORITY_GUARD_VERSION===1;
const {createSqliteMcpResultReceiptStore}=receiptAdapter;
import {projectPacketCoordination,validateCurrentPacketClaim} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {createCopEventEnvelope,hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';

export const OAUTH_RESULT_ASSIGNMENT='cogentia.oauth-result-assignment/v1';
export const OAUTH_ASSIGNMENT_IDENTITY_FIELDS=Object.freeze(['principal_ref','twin_root_ref','logical_agent_ref','client_ref','oauth_client_id','oauth_session_ref']);
const identityFields=OAUTH_ASSIGNMENT_IDENTITY_FIELDS;
const text=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const sameIdentity=(a,b)=>a&&b&&identityFields.every(k=>text(a[k])&&a[k]===b[k]);

function activeReservation(store,budgetId,reservationId){
  let active=null;
  for(const event of store.listTopic('execution-budget:'+budgetId)){
    const p=event.payload||{};
    if(event.event_type==='ExecutionBudgetReservation'&&p.reservation?.reservation_id===reservationId&&
        p.reservation.budget_id===budgetId)active=p.reservation;
    if(['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(event.event_type)&&
        (p.reservation_id===reservationId||p.reservation?.reservation_id===reservationId))active=null;
    if(event.event_type==='ExecutionBudgetSeal')active=null;
  }
  return active;
}

/** Shared authority check for an already funded, claimed declaration.
 * It does not allocate or issue authority. Only trusted server composition
 * may supply the verifier and the reviewed channel policy.
 */
export function inspectOAuthCpsAuthority(source,c,context,{verifyIssuer,channelPermission}){
  // The commission and exact target are durable. No submitted metadata can
  // change the actor, provider, session, mandate, budget, or assignment.
  const actor=context.logical_agent_ref;
  const permitted=channelPermission({provider:c.provider,channel:c.channel,continuation:c,context})===true;
  const mandate=resolveMandate(source,c.mandate_ref);
  let valid=false,funded=false;
  if(mandate&&mandate.version===c.version_pin&&mandate.principal_ref===context.principal_ref&&
    mandate.logical_agent_ref===actor){
    const reservation=activeReservation(source,c.budget_id,c.budget_reservation_id);
    const demand=reservation?.demand;
    let current=mandate,seen=new Set(),depth=null;
    valid=true;
    while(current){
      if(seen.has(current.mandate_id)||seen.size>=16||current.principal_ref!==context.principal_ref){
        valid=false;break;
      }
      seen.add(current.mandate_id);
      const parent=current.parent_mandate_ref?resolveMandate(source,current.parent_mandate_ref):null;
      const proof=verifyIssuer({store:source,mandate:current,mandate_ref:current.mandate_id,parent_mandate:parent});
      const grant=evaluateMandate(source,{mandate_ref:current.mandate_id,version_pin:current.version,
        expected_principal_ref:context.principal_ref,expected_actor_ref:current.logical_agent_ref,
        capability:RESULT_RETURN_CAPABILITY,...(demand?{demand}:{})});
      if(depth===null)depth=proof?.delegation_depth;
      const expectedDepth=Number.isSafeInteger(depth)?depth-seen.size+1:null;
      if(!Number.isSafeInteger(expectedDepth)||expectedDepth<0||
        proof?.delegation_depth!==expectedDepth||(parent?expectedDepth<1:expectedDepth!==0)||
        proof?.verified!==true||proof.principal_ref!==context.principal_ref||
        proof.mandate_ref!==current.mandate_id||grant.granted!==true||
        (current.parent_mandate_ref&&(!parent||proof.parent_mandate_ref!==parent.mandate_id||
          proof.parent_mandate_version!==parent.version||proof.issuer_agent_ref!==parent.logical_agent_ref))){
        valid=false;break;
      }
      current=parent;
    }
    const balance=createEventSourcedExecutionBudgetLedger({store:source,budget_id:c.budget_id,
      require_authority_grant:true}).snapshot();
    const ceiling=mandate.scope?.budget_ceiling;
    funded=valid&&balance.has_grant===true&&balance.mandate_ref===c.mandate_ref&&
      !!reservation&&Number.isSafeInteger(demand?.max_steps)&&demand.max_steps>0&&
      !!ceiling&&Object.entries(balance.limits||{}).every(([k,v])=>v===0||
        (Number.isSafeInteger(ceiling[k])&&v<=ceiling[k]));
  }
  const projection=projectPacketCoordination(source.listTopic('packet-coordination:'+c.packet_ref)
    .map(e=>e.payload?.packet_coordination_event).filter(Boolean));
  const witness=c.claim;
  const claimValid=!!witness&&projection.generation===witness.expected_generation&&
    validateCurrentPacketClaim(projection,{claimId:witness.claim_id,handlerRef:actor,
      epoch:witness.epoch,now:new Date()}).ok;
  return {authenticated_actor:actor,receipt_read_authorized:permitted,channel_permitted:permitted,
    mandate_valid:valid,budget_admitted:funded,claim_valid:claimValid,continuation:c,
    claim:claimValid?{packet_ref:c.packet_ref,claim_id:witness.claim_id,handler_ref:actor,
      epoch:witness.epoch,expected_generation:witness.expected_generation}:null};
}

/** verifyIssuer is a trusted synchronous verifier of the complete applicable
 * declaration/lineage, not a model flag. For a delegated mandate its result
 * also binds the current parent version and issuer agent. The existing John
 * root-only verifier does not satisfy this contract for an unissued child.
 */
export function createCanonicalOAuthMcpResultHost({store,verifyIssuer,channelPermission,
    freshAdmission=admitSupabaseMcpSession}={}){
  if(!hasOAuthResultAuthorityGuard()||store?.kind!=='sqlite'||typeof store.transaction!=='function'||
      [verifyIssuer,channelPermission,freshAdmission].some(f=>typeof f!=='function'))
    throw TypeError('oauth_result_host_dependencies_required');

  function inspect(source,submission,context){
    const id=submission?.continuation_id;
    if(!text(id)||!context)return null;
    const records=source.listTopic('continuation:'+id);
    const declarations=records.filter(e=>e.payload?.profile==='cop/continuation');
    if(declarations.length!==1)return null;
    const c=continuationContextFromRecords(declarations,
      records.filter(e=>e.payload?.profile==='cop.continuation-result/v1')).continuations[id];
    const a=c?.state?.oauth_result_assignment;
    if(!c||a?.schema!==OAUTH_RESULT_ASSIGNMENT||c.channel!=='mcp'||!text(c.provider)||
      !sameIdentity(a,context)||!text(c.packet_ref)||!text(c.mandate_ref)||
      !text(c.version_pin)||!text(c.budget_id)||!text(c.budget_reservation_id)||
      !text(a.assignment_ref)||!/^[a-f0-9]{64}$/.test(a.scope_sha256||'')||
      !text(a.idempotency_key)||a.idempotency_key!==submission.idempotency_key||
      String(c.version)!==submission.continuation_version||
      c.attempt_id!==submission.attempt_id||c.execution_binding_ref!==submission.execution_binding_ref||
      !text(c.correlation?.challenge)||c.correlation.challenge!==submission.step_result?.challenge)
      return null;
    return inspectOAuthCpsAuthority(source,c,context,{verifyIssuer,channelPermission});
  }

  return async function resultHost({token,admission,env}={}){
    const initial=readAdmittedMcpOAuthContext(admission,token);
    if(!initial||env?.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE!=='instance_config')return null;
    const refresh=async()=>{
      const next=await freshAdmission(token,{env});
      const context=readAdmittedMcpOAuthContext(next,token);
      return sameIdentity(initial,context)?context:null;
    };
    let current=null,originalSubmission=null,originalAssignmentHash=null;
    const receiptStore=createSqliteMcpResultReceiptStore(store,{
      validateAppend(tx,event,receipt){
        if(!current||!originalSubmission||event.actor_ref!==current.logical_agent_ref||
          receipt.authenticated_actor!==current.logical_agent_ref||token.claims.exp*1000<=Date.now())return false;
        const checked=inspect(tx,originalSubmission,current);
        return !!checked&&hashPayload(checked.continuation)===originalAssignmentHash&&
          checked.continuation.lifecycle==='suspended'&&checked.channel_permitted&&
          checked.mandate_valid&&checked.budget_admitted&&checked.claim_valid;
      }
    });
    return {
      async admit(submission){
        originalSubmission=submission;
        current=await refresh();
        const control=inspect(store,submission,current);
        originalAssignmentHash=control?hashPayload(control.continuation):null;
        return control;
      },
      store:{
        readReceipt:receiptStore.readReceipt,
        readConfirmedReceipt:receiptStore.readConfirmedReceipt,
        async appendUnique(key,event,receipt){
          // Recheck the remote admission before the synchronous SQLite
          // boundary. The separate issuer/Vault and COP stores do not
          // participate in a distributed atomic transaction.
          current=await refresh();
          const control=inspect(store,originalSubmission,current);
          if(!control||hashPayload(control.continuation)!==originalAssignmentHash||
             !control.channel_permitted||!control.mandate_valid||
             !control.budget_admitted||!control.claim_valid)
            throw Error('result_authority_changed');
          const {payload_hash,...base}=event;
          const c=control.continuation,a=c.state.oauth_result_assignment;
          const decorated=createCopEventEnvelope({...base,mandate_ref:c.mandate_ref,
            payload:{...event.payload,authenticated_transport:{
              authentication:'oauth',...Object.fromEntries(identityFields.map(k=>[k,current[k]])),
              oauth_admission_version:current.oauth_admission_version,
              assignment_ref:a.assignment_ref,scope_sha256:a.scope_sha256,
              mandate_version:c.version_pin,provider:c.provider,channel:c.channel
            }}});
          return receiptStore.appendUnique(key,decorated,receipt);
        }
      }
      // Observation only. Assimilation, settlement and resumption stay
      // with the commissioned continuation's actual supervising handler.
    };
  };
}
