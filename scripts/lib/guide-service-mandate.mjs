/** Principal-ratified service authority, distinct from John host authority.
 * The funding link names an existing signed pool policy, NOT delegation of
 * John's capabilities. No budget or external effect is created by issuance.
 */
import {canonicalProposalBytes,proposalHash,RESERVED_ACTIONS} from './john-root-mandate.js';
import {verifyRawSshSignature} from './john-mandate-amendment-proof.js';
import {matchesJohnNativeResourcePolicy} from './john-native-resource-scope.mjs';
import {resolveMandate,evaluateMandate,recordMandateDeclaration,readMandateEvents} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export const GUIDE_REF='mandate:fractavolta-public-guide:semantic';
export const GUIDE_ACTOR='agent:fractavolta-public-guide';
export const GUIDE_CAPABILITY='corpus.query.embed.public';
export const GUIDE_NAMESPACE='cogentia-guide-service-mandate-v1';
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
 return {root,ref:{mandate_ref:ROOT,version:root.version,declaration_event_id:e.event_id,
  policy_hash:hashPayload(root.scope.native_resource_allowance)}};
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
function plan(f,from,until){
 return {kind:'cop.guide-service-mandate.proposal/v1',mandate_id:GUIDE_REF,version:'v1',
  principal_ref:PRINCIPAL,logical_agent_ref:GUIDE_ACTOR,valid_from:from,valid_until:until,
  scope:scope(),funding:f.ref};
}
function inspect(store,p,verifyIssuer,now){
 const f=funding(store,verifyIssuer,now);
 if(!f)return deny('guide_parent_pool_authority_unverified');
 const a=Date.parse(p?.valid_from),b=Date.parse(p?.valid_until),t=+now;
 if(!Number.isFinite(t)||!Number.isFinite(a)||!Number.isFinite(b)||a>t||t>=b||b<=a||b-a>30*DAY||
  a<Date.parse(f.root.valid_from)||b>Date.parse(f.root.valid_until))return deny('guide_pilot_validity_invalid');
 if(!same(p,plan(f,new Date(a).toISOString(),new Date(b).toISOString())))return deny('guide_service_proposal_mismatch');
 return {ok:true};
}
export function prepareGuideServiceMandate({store,verifyIssuer,valid_from,valid_until,now=new Date()}={}){
 try{
  const f=funding(store,verifyIssuer,now);if(!f)return deny('guide_parent_pool_authority_unverified');
  const p=plan(f,valid_from,valid_until),r=inspect(store,p,verifyIssuer,now);
  if(!r.ok)return r;
  return {ok:true,proposal:p,proposal_hash:proposalHash(p),signing_namespace:GUIDE_NAMESPACE,grants_authority:false};
 }catch{return deny('guide_proposal_unavailable')}
}
function signatureVerified(p,signature,keys){
 return verifyRawSshSignature({bytes:canonicalProposalBytes(p),signature,
  trustedPublicKey:keys.trustedSshPublicKey,expectedFingerprint:keys.expectedSshFingerprint,namespace:GUIDE_NAMESPACE});
}
function declaration(p,signature){
 return {mandate_id:GUIDE_REF,version:'v1',principal_ref:PRINCIPAL,logical_agent_ref:GUIDE_ACTOR,
  valid_from:p.valid_from,valid_until:p.valid_until,scope:p.scope,
  metadata:{service_ratification:{proposal:p,signature,proposal_hash:proposalHash(p),scheme:'sshsig',namespace:GUIDE_NAMESPACE}}};
}
export function verifyGuideServiceMandate({store,verifyIssuer,now=new Date(),...keys}={}){
 try{
  const m=resolveMandate(store,GUIDE_REF);
  if(!m||!verifiedHistory(store,GUIDE_REF))return deny('guide_service_history_unverified');
  const {proposal:p,signature,proposal_hash}=m.metadata?.service_ratification||{};
  if(!p||proposal_hash!==proposalHash(p)||!inspect(store,p,verifyIssuer,now).ok||!signatureVerified(p,signature,keys))
   return deny('guide_service_proof_unverified');
  const expected=declaration(p,signature);
  if(Object.keys(expected).some(k=>!same(expected[k],m[k]))||m.parent_mandate_ref!==null||
    m.principal_subject_id!==PRINCIPAL||m.representative_subject_id!==GUIDE_ACTOR||m.representative_kind!=='agent')
   return deny('guide_service_declaration_mismatch');
  if(!evaluateMandate(store,{mandate_ref:GUIDE_REF,version_pin:'v1',expected_principal_ref:PRINCIPAL,
   expected_actor_ref:GUIDE_ACTOR,capability:GUIDE_CAPABILITY,at_time:now}).granted)return deny('guide_service_inactive');
  return {ok:true,verified:true,mandate_ref:GUIDE_REF,principal_ref:PRINCIPAL,actor_ref:GUIDE_ACTOR,
   version:'v1',proposal_hash,scope:m.scope,funding:p.funding};
 }catch{return deny('guide_service_authority_unavailable')}
}
export function issueGuideServiceMandate({store,proposal,signature,verifyIssuer,now=new Date(),...keys}={}){
 if(store?.kind!=='sqlite'||typeof store.transaction!=='function')return deny('canonical_atomic_store_required');
 try{
  if(!signatureVerified(proposal,signature,keys))return deny('guide_service_signature_unverified');
  const r=store.transaction(tx=>{
   // These read methods use the SAME SQLite connection and therefore the
   // already held write transaction. No nested transaction or external reader.
   const locked={...tx,auditTopicCommitment:store.auditTopicCommitment,
    listMandateEvents:store.listMandateEvents,eventById:store.eventById};
   const checked=inspect(locked,proposal,verifyIssuer,now);if(!checked.ok)throw Error(checked.error);
   const previous=resolveMandate(tx,GUIDE_REF);
   if(previous){
    const v=verifyGuideServiceMandate({store:locked,verifyIssuer,now,...keys});
    if(!v.ok||!same(previous.metadata.service_ratification.proposal,proposal)||
      previous.metadata.service_ratification.signature!==signature)throw Error('guide_service_existing_conflict');
    return {ok:true,duplicate:true,mandate_ref:GUIDE_REF,budget_funded:false,proposal_hash:v.proposal_hash};
   }
   const result=recordMandateDeclaration(tx,declaration(proposal,signature));
   if(!result.ok)throw Error('guide_service_declaration_failed');
   return {ok:true,duplicate:false,mandate_ref:GUIDE_REF,budget_funded:false,proposal_hash:proposalHash(proposal),receipt:result.receipt};
  });
  return r.ok?r.value:deny(r.error||'guide_service_issuance_failed');
 }catch{return deny('guide_service_issuance_failed')}
}
