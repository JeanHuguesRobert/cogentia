/** Internal composition: bind an existing funded review request to an
 * admitted OAuth session. No MCP mutation tool, token extraction, allocation,
 * claim acquisition, delegation, browser dispatch or scheduler.
 *
 * The supervisor first commissions the work and reserves its specific step
 * under the canonical child budget. This module declares the return target
 * only when that reservation and the matching exclusive claim already exist.
 */
import {createHash,randomUUID} from 'node:crypto';
import {admitSupabaseMcpSession,readAdmittedMcpOAuthContext} from './mcp-oauth-admission.js';
import {inspectOAuthCpsAuthority,hasOAuthResultAuthorityGuard,
  OAUTH_RESULT_ASSIGNMENT,OAUTH_ASSIGNMENT_IDENTITY_FIELDS as FIELDS} from './cogentia-mcp-oauth-result-host.js';
import {declaredContinuationRecord} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import {projectPacketCoordination} from '../../../inseme/packages/cop-core/src/packet-coordination.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';

const deny=error=>({ok:false,error,grants_authority:false});
const ref=x=>typeof x==='string'&&/^[A-Za-z0-9_:./@#-]{3,256}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const providerId=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,40}$/.test(x);
const sameIdentity=(a,b)=>a&&b&&FIELDS.every(k=>typeof a[k]==='string'&&a[k]&&a[k]===b[k]);

// Identity and scope changes cannot silently produce a new continuation for
// the same task. A separately commissioned new task is needed for reassignment.
export function oauthCpsAssignmentId({provider,assignment_ref}={}){
  if(!providerId(provider)||!ref(assignment_ref))throw Error('invalid_oauth_assignment_key');
  return 'ctn_oauth_'+createHash('sha256').update(JSON.stringify([provider,assignment_ref]))
    .digest('hex').slice(0,32);
}
export function oauthCpsReservationKey(id){return 'oauth-assignment:'+id+':reserve';}

export function createOAuthCpsAssignmentPreparer({store,verifyIssuer,channelPermission,
  freshAdmission=admitSupabaseMcpSession}={}){
  if(!hasOAuthResultAuthorityGuard()||store?.kind!=='sqlite'||typeof store.transaction!=='function'||
    [verifyIssuer,channelPermission,freshAdmission].some(f=>typeof f!=='function'))
    throw TypeError('oauth_assignment_dependencies_required');
  return async function prepare({token,admission,env,request,checkOffer=null}={}){
    const initial=readAdmittedMcpOAuthContext(admission,token);
    if(!initial||env?.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE!=='instance_config')
      return deny('oauth_assignment_identity_required');
    if(!request||!providerId(request.provider)||!ref(request.assignment_ref)||
      !digest(request.scope_sha256)||typeof request.question!=='string'||
      !request.question.trim()||request.question.length>4500||
      !ref(request.mandate_ref)||!/^v[1-9][0-9]*$/.test(request.version_pin||'')||
      !ref(request.budget_id)||!ref(request.budget_reservation_id))
      return deny('invalid_oauth_assignment_request');
    // Client profiles are operator-defined, not supplied by the conversational
    // model. This first adapter accepts the existing client:<provider> profile
    // convention only; other profiles need an explicit trusted route.
    const r=Object.freeze({...request});
    if(initial.client_ref!=='client:'+r.provider)
      return deny('oauth_assignment_provider_mismatch');
    let fresh;
    try{fresh=readAdmittedMcpOAuthContext(await freshAdmission(token,{env}),token);}
    catch{return deny('oauth_assignment_admission_unavailable')}
    if(!sameIdentity(initial,fresh))return deny('oauth_assignment_admission_changed');
    const id=oauthCpsAssignmentId(r),packet='packet:'+id;
    const txResult=store.transaction(tx=>{
      if(!readAdmittedMcpOAuthContext(admission,token))throw Error('oauth_assignment_identity_expired');
      if(checkOffer!==null&&(typeof checkOffer!=='function'||checkOffer(tx,fresh,r)!==true))
        throw Error('oauth_assignment_offer_changed');
      const history=tx.listTopic('continuation:'+id);
      const declarations=history.filter(e=>e.payload?.profile==='cop/continuation');
      if(declarations.length>1)throw Error('oauth_assignment_declaration_conflict');
      const previous=declarations[0]?.payload?.continuation;
      const projection=projectPacketCoordination(tx.listTopic('packet-coordination:'+packet)
        .map(e=>e.payload?.packet_coordination_event).filter(Boolean));
      const claim=projection.active_claim;
      if(!claim||claim.handler_ref!==fresh.logical_agent_ref)throw Error('oauth_assignment_claim_unavailable');
      // Bind the reservation to THIS task; don't borrow a reservation from
      // another continuation just because the same reviewer owns its budget.
      const reservation=tx.listTopic('execution-budget:'+r.budget_id).find(e=>
        e.event_type==='ExecutionBudgetReservation'&&
        e.payload?.reservation?.reservation_id===r.budget_reservation_id&&
        e.payload.reservation.idempotency_key===oauthCpsReservationKey(id));
      if(!reservation)throw Error('oauth_assignment_reservation_not_bound');
      const assignment={schema:OAUTH_RESULT_ASSIGNMENT,
        ...Object.fromEntries(FIELDS.map(k=>[k,fresh[k]])),
        assignment_ref:r.assignment_ref,scope_sha256:r.scope_sha256,
        idempotency_key:id+':final'};
      const c={continuation_id:id,packet_ref:packet,version:1,attempt_id:'a1',
        execution_binding_ref:'binding:'+id,lifecycle:'suspended',
        provider:r.provider,channel:'mcp',mandate_ref:r.mandate_ref,version_pin:r.version_pin,
        budget_id:r.budget_id,budget_reservation_id:r.budget_reservation_id,
        correlation:{challenge:previous?.correlation?.challenge||'oauth-'+randomUUID()},
        claim:{claim_id:claim.claim_id,epoch:claim.epoch,expected_generation:projection.generation},
        expected_result:{schema:'cogentia.step_result/v1'},
        state:{oauth_result_assignment:assignment,question:r.question}};
      if(previous&&hashPayload(previous)!==hashPayload(c))throw Error('oauth_assignment_declaration_conflict');
      // An observed result is already past delivery. Do not return a template
      // that could trigger another send; reconciliation belongs to the owner.
      if(history.some(e=>e.payload?.surface==='mcp'||
        e.payload?.profile==='cop.continuation-result/v1'||
        e.payload?.profile==='cop.continuation-abandonment/v1'))
        throw Error('oauth_assignment_already_has_result_or_terminal_event');
      // The reviewer must possess its own independently delegated mandate.
      if(!resolveMandate(tx,c.mandate_ref)?.parent_mandate_ref)
        throw Error('oauth_assignment_child_mandate_required');
      const control=inspectOAuthCpsAuthority(tx,c,fresh,{verifyIssuer,channelPermission});
      if(!control.channel_permitted||!control.mandate_valid||!control.budget_admitted||!control.claim_valid)
        throw Error('oauth_assignment_authority_unavailable');
      const saved=previous?{ok:true,event:declarations[0]}:tx.append(declaredContinuationRecord(c));
      if(!saved.ok)throw Error('oauth_assignment_declaration_failed');
      return {ok:true,duplicate:!!previous,status:previous?'assignment_already_declared':'assigned_not_dispatched',
        continuation_id:id,packet_ref:packet,declaration_receipt_ref:saved.event.idempotency_key,
        // Trusted server must deliver this template only to the exact bound
        // session; it is not a bearer grant or authorization to retry a send.
        // It is never published in an issue.
        submission:{protocol:'cop.continuation-result-submit/v0',continuation_id:id,
          attempt_id:c.attempt_id,execution_binding_ref:c.execution_binding_ref,
          continuation_version:String(c.version),idempotency_key:assignment.idempotency_key,
          step_result:{protocol:'cogentia.step_result/v1',continuation_id:id,
            challenge:c.correlation.challenge,status:'answered',result:{answer:'[rapport réel]'}}}};
    });
    return txResult.ok?txResult.value:deny(txResult.error||'oauth_assignment_declaration_failed');
  };
}
