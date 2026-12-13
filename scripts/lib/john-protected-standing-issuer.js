/** Read-only bridge to independently held evidence for the existing John mandate.
 * A matching writable journal is not itself proof of Principal consent.
 * The host supplies the independent authority reader and custody verifier;
 * neither dependency is a tool argument or a caller-selected file path.
 * No grant, mandate, budget, replication or effect is created here.
 */
import {evaluateMandate,resolveMandate,readMandateEvents} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const REF='mandate:jhn:john-root';
const TOPIC='mandate:'+REF;
const refuse=reason=>({verified:false,reason,principal_ref:null,mandate_ref:null});
function controlFingerprint(store){
 // Inseme records revocation in mandate-control:<ref>, not in the
 // declaration topic. Include the actual control events from all topics.
 const controls=readMandateEvents(store,REF).filter(e=>e.payload?.kind==='MandateControl'&&
   (e.payload.mandate_ref===REF||e.mandate_ref===REF));
 for(const topic of new Set(controls.map(e=>e.topic.id)))if(store.auditTopicCommitment(topic)?.ok!==true)throw Error('control_history_unverified');
 return hashPayload(controls);
}
function currentDeclaration(store){
 const events=store.listTopic(TOPIC);
 return events.filter(e=>e.payload?.kind==='MandateDeclaration'&&e.payload.mandate_id===REF).at(-1);
}
export function createProtectedStandingIssuerVerifier({readProtectedAuthority,verifyProtectedCustody,verifyProtectedIssuer,now=()=>new Date()}={}){
 return function verify({store,mandate,mandate_ref}={}){
  if(typeof readProtectedAuthority!=='function'||typeof verifyProtectedCustody!=='function'||typeof verifyProtectedIssuer!=='function')return refuse('independent_authority_reader_required');
  let protectedSource;
  try{
   if(mandate_ref!==REF||mandate?.principal_ref!=='principal:jhn'||mandate.logical_agent_ref!=='agent:jhn'||!/^v[1-9]\d*$/.test(mandate.version||''))return refuse('standing_identity_invalid');
   protectedSource=readProtectedAuthority();
   const independent=protectedSource?.store;
   if(!independent||independent===store||verifyProtectedCustody(protectedSource)!==true)return refuse('independent_authority_custody_unverified');
   const protectedAudit=independent.auditTopicCommitment(TOPIC),localAudit=store.auditTopicCommitment(TOPIC);
   if(protectedAudit?.ok!==true||localAudit?.ok!==true||!protectedAudit.head||!localAudit.head)return refuse('standing_authority_history_unverified');
   if(protectedAudit.head!==localAudit.head)return refuse('standing_authority_not_synchronized');
   const protectedControls=controlFingerprint(independent),localControls=controlFingerprint(store);
   if(protectedControls!==localControls)return refuse('standing_controls_not_synchronized');
   const local=currentDeclaration(store),trusted=currentDeclaration(independent);
   const latest=resolveMandate(store,REF),anchor=resolveMandate(independent,REF);
   if(!local||!trusted||!latest||!anchor||local.event_id!==trusted.event_id||hashPayload(local)!==hashPayload(trusted)||hashPayload(latest)!==hashPayload(mandate)||hashPayload(anchor)!==hashPayload(mandate))return refuse('standing_authority_not_synchronized');
   const proof=verifyProtectedIssuer({store:independent,mandate:anchor,mandate_ref:REF});
   if(proof?.verified!==true||proof.principal_ref!==mandate.principal_ref||proof.mandate_ref!==REF)return refuse('independent_principal_proof_unverified');
   const query={mandate_ref:REF,version_pin:mandate.version,expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:now()};
   // Either authority view can deny. Neither a stale protected version nor
   // a locally restored/replaced declaration may authorize a current effect.
   for(const source of [independent,store]){
    const result=evaluateMandate(source,query);
    if(result.granted!==true)return refuse(result.error||'standing_authority_inactive');
   }
   // Detect a control or declaration change during the read. The broker will
   // still need a fresh authority check at issuance and consumption time.
   const lastProtected=independent.auditTopicCommitment(TOPIC),lastLocal=store.auditTopicCommitment(TOPIC);
   if(lastProtected?.ok!==true||lastLocal?.ok!==true||lastProtected.head!==protectedAudit.head||lastLocal.head!==localAudit.head)return refuse('standing_authority_changed_during_read');
   if(controlFingerprint(independent)!==protectedControls||controlFingerprint(store)!==localControls)return refuse('standing_controls_changed_during_read');
   return {verified:true,principal_ref:'principal:jhn',mandate_ref:REF,mandate_version:mandate.version,declaration_event_id:trusted.event_id,declaration_sha256:hashPayload(trusted),grants_authority:false};
  }catch{return refuse('independent_authority_unavailable');}
  finally{try{protectedSource?.close?.();}catch{}}
 };
}
