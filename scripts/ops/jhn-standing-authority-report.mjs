#!/usr/bin/env node
/** Review evidence for an existing mandate. Read-only; not an authority export,
 * ratification, grant, or instruction to import any event into another store. */
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createConfiguredStandingIssuerVerifier} from '../lib/cogentia-mcp-standing-mission-runtime.js';
import {evaluateMandate,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {matchesStandingAdministrativePolicy,STANDING_ADMIN_PROFILE} from '../lib/john-standing-host-policy.js';
const REF='mandate:jhn:john-root', TOPIC='mandate:'+REF;
const fail=error=>({ok:false,error,grants_authority:false});
export function inspectStandingAuthority({store,verifyIssuer,now=new Date()}={}){
 try{
  const mandate=resolveMandate(store,REF);
  const proof=verifyIssuer({store,mandate,mandate_ref:REF});
  if(proof?.verified!==true||proof.principal_ref!=='principal:jhn'||proof.mandate_ref!==REF)return fail('canonical_lineage_unverified');
  const topics=new Map();
  const audit=topic=>{
   const a=store.auditTopicCommitment(topic);
   if(a?.ok!==true||!a.head)throw Error('evidence_topic_unverified');
   topics.set(topic,a.head);
   return a.head;
  };
  const head=audit(TOPIC),events=store.replay();
  const versions=store.listTopic(TOPIC).filter(e=>e.payload?.kind==='MandateDeclaration'&&e.payload.mandate_id===REF);
  if(!versions.length||hashPayload(versions.at(-1).payload)!==hashPayload(mandate))return fail('canonical_version_unverified');
  const lineage=versions.map(row=>{
   const p=row.payload,a=p.metadata?.amendment,scheme=a?.approval_scheme||p.metadata?.signature_scheme;
   const entry={version:p.version,declaration_event_id:row.event_id,declaration_sha256:hashPayload(row),approval_scheme:scheme};
   if(scheme?.startsWith('supabase_')){
    const e=events.find(e=>e.event_id===a.approval_evidence_ref);
    if(!e)throw Error('consent_evidence_missing');
    entry.consent_topic_head=audit(e.topic.id);
    entry.consent_event_id=e.event_id;
   }
   return entry;
  });
  const controls=events.filter(e=>e.payload?.kind==='MandateControl'&&(e.payload.mandate_ref===REF||e.mandate_ref===REF)).map(e=>({event_id:e.event_id,action:e.payload.action,topic_head:audit(e.topic.id)}));
  const verdict=evaluateMandate(store,{mandate_ref:REF,version_pin:mandate.version,expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:now});
  const current=resolveMandate(store,REF);
  if(hashPayload(current)!==hashPayload(mandate)||[...topics].some(([topic,h])=>{const a=store.auditTopicCommitment(topic);return !a?.ok||a.head!==h;}))return fail('evidence_changed_during_read');
  // New control topics may appear independently of the declaration topic.
  const currentControls=store.replay().filter(e=>e.payload?.kind==='MandateControl'&&(e.payload.mandate_ref===REF||e.mandate_ref===REF));
  if(hashPayload(currentControls.map(e=>e.event_id))!==hashPayload(controls.map(e=>e.event_id)))return fail('controls_changed_during_read');
  // A ratified scope is not a protected custody check or effect admission.
  const adminScope=matchesStandingAdministrativePolicy(mandate,{...STANDING_ADMIN_PROFILE,mandate_version:mandate.version});
  return {ok:true,schema:'cogentia.standing-authority-review/v1',mandate_ref:REF,version:mandate.version,valid_from:mandate.valid_from,valid_until:mandate.valid_until,principal_ref:mandate.principal_ref,actor_ref:mandate.logical_agent_ref,scope_sha256:hashPayload(mandate.scope),mandate_topic_head:head,lineage,controls,host_process_admitted_by_normal_mandate:verdict.granted===true,administrative_policy:mandate.scope.administrative_policy,standing_operations:mandate.scope.standing_operations,administrative_scope_matches_ratified_policy:adminScope,administrative_mandate_active_in_reviewed_store:adminScope&&verdict.granted===true,independent_root_custody_verified:false,independent_root_custody_status:'not_checked_by_this_report',effect_admission_status:'not_requested',grants_authority:false};
 }catch(e){return fail(['evidence_topic_unverified','consent_evidence_missing'].includes(e?.message)?e.message:'authority_review_unavailable');}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 const opened=openExistingJohnCopStore('/var/lib/cogentia/cop/john-root-v1.sqlite');
 let result;
 if(!opened.ok)result=fail(opened.error);
 else try{result=inspectStandingAuthority({store:opened.store,verifyIssuer:createConfiguredStandingIssuerVerifier('/home/ubuntu/.ssh/authorized_keys')});}catch{result=fail('authority_review_unavailable');}finally{opened.close()}
 console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
}
