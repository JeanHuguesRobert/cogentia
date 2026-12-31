/** Principal-ratified service authority, distinct from John host authority.
 * The funding link names an existing signed pool policy, NOT delegation of
 * John's capabilities. No budget or external effect is created by issuance.
 */
import {canonicalProposalBytes,proposalHash,RESERVED_ACTIONS} from './john-root-mandate.js';
import {verifyRawSshSignature} from './john-mandate-amendment-proof.js';
import {matchesJohnNativeResourcePolicy,JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY} from './john-native-resource-scope.mjs';
import {resolveMandate,evaluateMandate,recordMandateDeclaration,readMandateEvents} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export const GUIDE_REF='mandate:fractavolta-public-guide:semantic';
export const GUIDE_ACTOR='agent:fractavolta-public-guide';
export const GUIDE_CAPABILITY='corpus.query.embed.public';
export const GUIDE_SYNTHESIS_REF='mandate:fractavolta-public-guide:synthesis';
export const GUIDE_SYNTHESIS_CAPABILITY='guide.synthesis';
export const CIVIC_SYNTHESIS_REF='mandate:civic-public-guide:synthesis';
export const CIVIC_GUIDE_ACTOR='agent:civic-public-guide';
const synthesisRef=ref=>[GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF].includes(ref);
export const GUIDE_NAMESPACE='cogentia-guide-service-mandate-v1';
export const GUIDE_CONSENT_SCHEME='supabase_authenticated_exact_service_consent_v1';
const ROOT='mandate:jhn:john-root',PRINCIPAL='principal:jhn';
const DAY=86400000;
const deny=error=>({ok:false,error,grants_authority:false});
const same=(a,b)=>hashPayload(a)===hashPayload(b);
function verifiedHistory(store,ref){
 const topic='mandate:'+ref;
 if(store.auditTopicCommitment(topic)?.ok!==true)return false;
 return [...new Set(readMandateEvents(store,ref).map(e=>e.topic.id))].every(id=>id===topic||store.auditTopicCommitment(id)?.ok===true);
}
function funding(store,verifyIssuer,now){
 const root=resolveMandate(store,ROOT);
 if(!root||root.principal_ref!==PRINCIPAL||root.logical_agent_ref!=='agent:jhn'||
   !matchesJohnNativeResourcePolicy(root.scope)||!verifiedHistory(store,ROOT))return null;
 const proof=verifyIssuer({store,mandate:root,mandate_ref:ROOT});
 if(proof?.verified!==true||proof.principal_ref!==PRINCIPAL||proof.mandate_ref!==ROOT)return null;
 if(!evaluateMandate(store,{mandate_ref:ROOT,version_pin:root.version,expected_principal_ref:PRINCIPAL,
  expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:now}).granted)return null;
 const e=store.listTopic('mandate:'+ROOT).filter(x=>x.payload?.kind==='MandateDeclaration').at(-1);
 if(!e||!same(root,e.payload))return null;
 return {root,ref:fundingRef(e)};
}
function fundingRef(e){
 return {mandate_ref:ROOT,version:e.payload.version,declaration_event_id:e.event_id,
  policy_hash:hashPayload(e.payload.scope.native_resource_allowance)};
}
// A signed service references a historical funding declaration, not a
// dynamically rewritten proposal. The existing issuer verifier validates
// the entire root lineage; only explicitly compatible native policies can
// preserve an allocation across that lineage. Other changes need ratification.
function preservedFunding(store,p,f){
 const declarations=readMandateEvents(store,ROOT).filter(e=>e.payload?.kind==='MandateDeclaration'&&e.payload.mandate_id===ROOT);
 const index=declarations.findIndex(e=>e.event_id===p?.funding?.declaration_event_id);
 if(index<0||!same(fundingRef(declarations[index]),p.funding)||!same(fundingRef(declarations.at(-1)),f.ref))return null;
 const from=Date.parse(p.valid_from),until=Date.parse(p.valid_until);
 let observed=false;
 for(const {payload:m} of declarations.slice(index)){
  const policy=m.scope?.native_resource_allowance;
  if(m.principal_ref!==PRINCIPAL||m.logical_agent_ref!=='agent:jhn'||
   !m.scope?.allowed_actions?.includes('host.process.run')||m.scope?.forbidden_actions?.includes('host.process.run')||
   !Number.isFinite(Date.parse(m.valid_from))||!Number.isFinite(Date.parse(m.valid_until))||
   from<Date.parse(m.valid_from)||until>Date.parse(m.valid_until))return null;
  if(same(policy,JOHN_NATIVE_OBSERVATION_POLICY))observed=true;
  else if(observed||!same(policy,JOHN_NATIVE_RESOURCE_POLICY))return null;
 }
 return {signed_version:p.funding.version,current_version:f.ref.version,
  mode:p.funding.version===f.ref.version?'exact':'preserved_explicit_allocation'};
}
function scope(){
 return {allowed_actions:[GUIDE_CAPABILITY],forbidden_actions:[...RESERVED_ACTIONS,'host.process.run','vault.secret.read','corpus.private.read','guide.synthesis'],
   service_policy:{profile:'guide-public-gemma/v1',surface:'fractavolta-public-guide',repo:'FractaVolta',
    source_visibility:'public',require_explicit_query_disclosure:true,query_max_utf16:2000,result_limit:20,
    provider:'cloudflare_workers_free',model:'@cf/google/embeddinggemma-2',embedding_policy:'cloudflare-gemma2-public-search-v1',
    cache_visitor_queries:false,allow_paid_fallback:false,allow_synthesis:false},
   native_allocation:{resource:'neurons',unit:'neurons',scale:4,window:'utc-day',
    ceiling:'500',per_attempt_ceiling:'50',maximum_billable_usd:'0',parent_pool_ceiling:'10000',
    minimum_parent_available_after_allocation:'2000',require_durable_reservation:true,require_measured_settlement:true},
   max_delegation_depth:0};
}
function synthesisScope(){
 return {allowed_actions:[GUIDE_SYNTHESIS_CAPABILITY],forbidden_actions:[...RESERVED_ACTIONS,'host.process.run',
   'vault.secret.read','corpus.private.read',GUIDE_CAPABILITY],
   service_policy:{profile:'guide-public-synthesis/v1',surface:'fractavolta-public-guide',repo:'FractaVolta',
    source_visibility:'public',require_explicit_query_disclosure:true,query_max_utf16:2000,
    request_max_utf16:24000,completion_max_tokens:1024,provider:'cloudflare_workers_free',
    model:'@cf/zai-org/glm-4.7-flash',execution_surface:'magistral-resident',
    allow_paid_fallback:false,allow_auxiliary_inference:false,allow_tool_execution:false,
    cache_visitor_queries:false,allow_synthesis:true},
   native_allocation:{resource:'neurons',unit:'neurons',scale:4,window:'utc-day',
    ceiling:'500',per_attempt_ceiling:'100',maximum_billable_usd:'0',parent_pool_ceiling:'10000',
    minimum_parent_available_after_allocation:'2000',require_durable_reservation:true,require_measured_settlement:true},
   max_delegation_depth:0};
}
// One shared civic documentary service, not a grant for every incarnation.
// The proposal is inert until the existing issuer/consent journal admits it.
function civicSynthesisScope(){
 const s=synthesisScope();
 return {...s,service_policy:{...s.service_policy,profile:'civic-public-synthesis/v1',
   surface:'civic-public-guide',repo:'situated-public-profile'}};
}
function profileFor(ref){
 if(ref===GUIDE_REF)return {ref,actor:GUIDE_ACTOR,capability:GUIDE_CAPABILITY,scope};
 if(ref===GUIDE_SYNTHESIS_REF)return {ref,actor:GUIDE_ACTOR,capability:GUIDE_SYNTHESIS_CAPABILITY,scope:synthesisScope};
 if(ref===CIVIC_SYNTHESIS_REF)return {ref,actor:CIVIC_GUIDE_ACTOR,capability:GUIDE_SYNTHESIS_CAPABILITY,scope:civicSynthesisScope};
 return null;
}
function plan(f,from,until,profile=profileFor(GUIDE_REF)){
 return {kind:'cop.guide-service-mandate.proposal/v1',mandate_id:profile.ref,version:'v1',
  principal_ref:PRINCIPAL,logical_agent_ref:profile.actor,valid_from:from,valid_until:until,
  scope:profile.scope(),funding:f.ref};
}
function inspect(store,p,verifyIssuer,now,{historical=false}={}){
 const profile=profileFor(p?.mandate_id);if(!profile)return deny('guide_service_profile_unknown');
 const f=funding(store,verifyIssuer,now);
 if(!f)return deny('guide_parent_pool_authority_unverified');
 const a=Date.parse(p?.valid_from),b=Date.parse(p?.valid_until),t=+now;
 if(!Number.isFinite(t)||!Number.isFinite(a)||!Number.isFinite(b)||a>t||t>=b||b<=a||b-a>30*DAY||
  a<Date.parse(f.root.valid_from)||b>Date.parse(f.root.valid_until))return deny('guide_pilot_validity_invalid');
 const continuation=historical?preservedFunding(store,p,f):null;
 if(historical&&!continuation)return deny('guide_funding_continuity_unverified');
 const reference=historical?{...f,ref:p.funding}:f;
 if(!same(p,plan(reference,new Date(a).toISOString(),new Date(b).toISOString(),profile)))return deny('guide_service_proposal_mismatch');
 return {ok:true,...(continuation?{continuation}:{})};
}
export function prepareGuideServiceMandate({store,verifyIssuer,valid_from,valid_until,mandate_ref=GUIDE_REF,now=new Date()}={}){
 try{
  const f=funding(store,verifyIssuer,now);if(!f)return deny('guide_parent_pool_authority_unverified');
  const profile=profileFor(mandate_ref);if(!profile)return deny('guide_service_profile_unknown');
  const p=plan(f,valid_from,valid_until,profile),r=inspect(store,p,verifyIssuer,now);
  if(!r.ok)return r;
  return {ok:true,proposal:p,proposal_hash:proposalHash(p),signing_namespace:GUIDE_NAMESPACE,grants_authority:false};
 }catch{return deny('guide_proposal_unavailable')}
}
function signatureVerified(p,signature,keys){
 return verifyRawSshSignature({bytes:canonicalProposalBytes(p),signature,
  trustedPublicKey:keys.trustedSshPublicKey,expectedFingerprint:keys.expectedSshFingerprint,namespace:GUIDE_NAMESPACE});
}
function declaration(p,signature,evidenceRef=null){
 return {mandate_id:p.mandate_id,version:'v1',principal_ref:PRINCIPAL,logical_agent_ref:profileFor(p.mandate_id).actor,
  valid_from:p.valid_from,valid_until:p.valid_until,scope:p.scope,
  metadata:{service_ratification:{proposal:p,proposal_hash:proposalHash(p),...(evidenceRef
   ?{scheme:GUIDE_CONSENT_SCHEME,approval_evidence_ref:evidenceRef}
   :{signature,scheme:'sshsig',namespace:GUIDE_NAMESPACE})}}};
}
// Cold-read the same custody-controlled COP consent journal used for root
// amendments. No additional key, verifier service or authority store.
function consentVerified(store,p,ref){
 if(!synthesisRef(p.mandate_id)||typeof ref!=='string')return false;
 const used=typeof store.eventById==='function'?store.eventById(ref):store.replay().find(e=>e.event_id===ref);
 const topic=used?.topic?.id;
 if(!/^principal-consent:[a-f0-9-]{36}$/.test(topic||'')||!store.auditTopicCommitment(topic)?.ok)return false;
 const history=store.listTopic(topic);
 if(history.length!==3)return false;
 const [r,a,u]=history,h=proposalHash(p);
 return history.every((e,i)=>e.topic.seq===i+1&&e.actor_ref===PRINCIPAL&&e.subject_ref===PRINCIPAL&&e.visibility==='restricted')&&
  r.payload?.kind==='PrincipalConsentRequested'&&r.payload.action_class==='cop.guide-service-mandate.issue'&&
  same(r.payload.proposal,p)&&r.payload.payload_hash===h&&r.payload.principal_ref===PRINCIPAL&&
  a.payload?.kind==='PrincipalConsentApproved'&&a.payload.principal_ref===PRINCIPAL&&a.payload.channel==='supabase-auth-session'&&
  a.payload.decision==='approve'&&a.payload.payload_hash===h&&a.payload.request_event_id===r.event_id&&
  u.payload?.kind==='PrincipalConsentConsumed'&&u.event_id===ref&&u.payload.payload_hash===h&&
  u.payload.approved_event_id===a.event_id&&u.payload.request_event_id===r.event_id;
}
// Called solely within the existing authenticated consent transaction,
// after approval and consumption have been recorded there.
export function commitConsentedGuideService({store,proposal,verifyIssuer,approval_evidence_ref,now=new Date()}={}){
 if(!consentVerified(store,proposal,approval_evidence_ref))return deny('guide_service_consent_unverified');
 if(resolveMandate(store,proposal.mandate_id))return deny('guide_service_already_declared');
 const checked=inspect(store,proposal,verifyIssuer,now);if(!checked.ok)return checked;
 const result=recordMandateDeclaration(store,declaration(proposal,null,approval_evidence_ref));
 if(!result.ok)return deny('guide_service_declaration_failed');
 return {ok:true,mandate_ref:proposal.mandate_id,mandate_version:'v1',budget_funded:false,approval_evidence_ref};
}
export function checkGuideServiceConsentProposal({store,proposal,verifyIssuer,now=new Date()}={}){
 if(!synthesisRef(proposal?.mandate_id))return deny('guide_service_profile_unknown');
 if(resolveMandate(store,proposal.mandate_id))return deny('guide_service_already_declared');
 return inspect(store,proposal,verifyIssuer,now);
}
export function verifyGuideServiceMandate({store,verifyIssuer,mandate_ref=GUIDE_REF,now=new Date(),...keys}={}){
 try{
  const profile=profileFor(mandate_ref);if(!profile)return deny('guide_service_profile_unknown');
  const m=resolveMandate(store,profile.ref);
  if(!m||!verifiedHistory(store,profile.ref))return deny('guide_service_history_unverified');
  const {proposal:p,signature,proposal_hash,scheme,approval_evidence_ref}=m.metadata?.service_ratification||{};
  if(!p||p.mandate_id!==profile.ref||proposal_hash!==proposalHash(p)||
    !(scheme===GUIDE_CONSENT_SCHEME?consentVerified(store,p,approval_evidence_ref):
      scheme==='sshsig'&&signatureVerified(p,signature,keys)))
   return deny('guide_service_proof_unverified');
  const checked=inspect(store,p,verifyIssuer,now,{historical:true});
  if(!checked.ok)return checked;
  const expected=declaration(p,signature,scheme===GUIDE_CONSENT_SCHEME?approval_evidence_ref:null);
  if(Object.keys(expected).some(k=>!same(expected[k],m[k]))||m.parent_mandate_ref!==null||
    m.principal_subject_id!==PRINCIPAL||m.representative_subject_id!==profile.actor||m.representative_kind!=='agent')
   return deny('guide_service_declaration_mismatch');
  if(!evaluateMandate(store,{mandate_ref:profile.ref,version_pin:'v1',expected_principal_ref:PRINCIPAL,
   expected_actor_ref:profile.actor,capability:profile.capability,at_time:now}).granted)return deny('guide_service_inactive');
  return {ok:true,verified:true,mandate_ref:profile.ref,principal_ref:PRINCIPAL,actor_ref:profile.actor,
   version:'v1',proposal_hash,scope:m.scope,funding:p.funding,funding_continuity:checked.continuation};
 }catch{return deny('guide_service_authority_unavailable')}
}
export function issueGuideServiceMandate({store,proposal,signature,verifyIssuer,now=new Date(),...keys}={}){
 if(store?.kind!=='sqlite'||typeof store.transaction!=='function')return deny('canonical_atomic_store_required');
 try{
  const profile=profileFor(proposal?.mandate_id);if(!profile)return deny('guide_service_profile_unknown');
  if(!signatureVerified(proposal,signature,keys))return deny('guide_service_signature_unverified');
  const r=store.transaction(tx=>{
   // These read methods use the SAME SQLite connection and therefore the
   // already held write transaction. No nested transaction or external reader.
   const locked={...tx,auditTopicCommitment:store.auditTopicCommitment,
    listMandateEvents:store.listMandateEvents,eventById:store.eventById};
   const previous=resolveMandate(tx,profile.ref);
   if(previous){
    const v=verifyGuideServiceMandate({store:locked,verifyIssuer,mandate_ref:profile.ref,now,...keys});
    if(!v.ok||!same(previous.metadata.service_ratification.proposal,proposal)||
      previous.metadata.service_ratification.signature!==signature)throw Error('guide_service_existing_conflict');
    return {ok:true,duplicate:true,mandate_ref:profile.ref,budget_funded:false,proposal_hash:v.proposal_hash};
   }
   const checked=inspect(locked,proposal,verifyIssuer,now);if(!checked.ok)throw Error(checked.error);
   const result=recordMandateDeclaration(tx,declaration(proposal,signature));
   if(!result.ok)throw Error('guide_service_declaration_failed');
   return {ok:true,duplicate:false,mandate_ref:profile.ref,budget_funded:false,proposal_hash:proposalHash(proposal),receipt:result.receipt};
  });
  return r.ok?r.value:deny(r.error||'guide_service_issuance_failed');
 }catch{return deny('guide_service_issuance_failed')}
}
