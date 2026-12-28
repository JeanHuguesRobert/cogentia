/** First-depth John delegation over existing COP MandateDeclaration and
 * LogicalAgent journals. The Principal may ratify an exact child or bind
 * an independent John signing identity once for the current parent.
 * Neither path creates budget or an implicit grant. The host supplies
 * custody and the signer; importing this module opens no issuing surface.
 */
import {createPublicKey,verify} from 'node:crypto';
import {canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {verifyRawSshSignature} from './john-mandate-amendment-proof.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {verifiedJohnDelegationDepth} from './john-subwork-commissioning.js';
import {routeInSignedScope,validNormalWorkRoute,exactKeys} from './commissioned-work-routes.js';
import {resolveMandate,evaluateMandate,recordMandateDeclaration,readMandateEvents} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {projectLogicalAgent,declareLogicalAgent,transitionLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_TRANSPORT_LABEL} from './john-standing-host-policy.js';
import {onlyAllowedActionAdditions} from './commissioned-mandate-continuity.mjs';
import {onlyStepCeilingIncrease} from './john-step-budget-extension.mjs';

export const CHILD_KIND='cop.mandate-delegation.proposal/v1';
export const CHILD_PROOF='cogentia.principal-ratified-delegation/v1';
export const CHILD_SSH_NAMESPACE='cogentia-john-child-mandate-v1';
export const ISSUER_BINDING_KIND='cogentia.john-delegation-issuer-binding/v1';
export const ISSUER_BINDING_PROOF='cogentia.principal-issuer-binding-proof/v1';
export const ISSUER_BINDING_NAMESPACE='cogentia-john-delegation-issuer-v1';
export const DELEGATED_CHILD_PROOF='cogentia.john-delegated-child-proof/v1';
export const CANONICAL_CHILD_PROOF='cogentia.john-canonical-delegation/v1';
const ROOT='mandate:jhn:john-root',PRINCIPAL='principal:jhn',JOHN='agent:jhn',TWIN='twin:jhn';
const RETURN='cogentia.continuation.result.submit';
const mailActions=new Set(['agent.mail.receive','agent.mail.send']);
const supported=new Set([RETURN,...mailActions,'host.process.run','browser.navigation.instances']);
const deny=error=>({ok:false,error,grants_authority:false});
const ref=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_.:/-]{1,200}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const unique=a=>new Set(a).size===a.length;
const same=(a,b)=>hashPayload(a)===hashPayload(b);

function parentContext(store,verifyIssuer){
 const root=resolveMandate(store,ROOT);
 const declaration=store.listTopic('mandate:'+ROOT).filter(e=>e.payload?.kind==='MandateDeclaration').at(-1);
 const depth=verifiedJohnDelegationDepth({store,verifyIssuer});
 if(!root||!declaration||!same(root,declaration.payload)||!depth.ok||depth.max_delegation_depth<1||
    root.principal_ref!==PRINCIPAL||root.logical_agent_ref!==JOHN)return null;
 return {root,declaration};
}
function scopeFor(root,capabilities,routes,maxSteps,agent){
 // Internal JMAP has its own broker. A mail-only worker gets no host routes.
 const mail=Array.isArray(capabilities)&&capabilities.some(c=>mailActions.has(c));
 if(mail&&(agent!=='agent:jhn.subagent:worker'||!capabilities.every(c=>mailActions.has(c))||
    !Array.isArray(routes)||routes.length))return null;
 if(!Array.isArray(capabilities)||!capabilities.length||!unique(capabilities)||
    !capabilities.every(c=>supported.has(c)&&root.scope?.allowed_actions?.includes(c)&&
      !root.scope?.forbidden_actions?.includes(c))||
    !Array.isArray(root.scope?.forbidden_actions)||!Number.isSafeInteger(maxSteps)||maxSteps<1||
    !Number.isSafeInteger(root.scope?.budget_ceiling?.max_steps)||maxSteps>root.scope.budget_ceiling.max_steps||
    !Array.isArray(routes)||routes.length>16||!unique(routes.map(hashPayload))||
    !routes.every(r=>validNormalWorkRoute(r)&&capabilities.includes(r.capability)&&routeInSignedScope(root.scope,r))||
    (!mail&&capabilities.some(c=>c!==RETURN&&!routes.some(r=>r.capability===c))))return null;
 const standing=(root.scope.standing_operations||[]).filter(op=>routes.some(r=>
    r.capability===op.capability&&r.target===op.target&&r.provider===op.provider&&
    r.execution_mode===op.execution_mode&&op.profile==='host.process-general/v1'));
 // A normal-host child must not drop any additional signed parent
 // policy constraints. Result-only children receive no host policy.
 const inherited=capabilities.includes('host.process.run')?structuredClone(root.scope):{};
 delete inherited.standing_operations;
 return {...inherited,allowed_actions:[...capabilities],forbidden_actions:[...root.scope.forbidden_actions],
   budget_ceiling:{max_steps:maxSteps},...(standing.length?{standing_operations:standing}:{})};
}
// An existing child retains its immutable scope across compatible parent
// amendments. Reuse the qualified comparisons, retaining the historical
// provision-only case. New proposals still require the exact current
// parent. parentContext independently verifies the root lineage and
// inspectProposal checks exact attenuation against the current scope.
function existingParentContinuity(store,p,root,declaration){
 const events=readMandateEvents(store,ROOT);
 const start=events.findIndex(e=>e.event_id===p.parent_declaration_ref&&
   e.payload?.kind==='MandateDeclaration'&&e.payload.version===p.parent_mandate_version);
 if(start<0||p.scope?.allowed_actions?.includes('agent.mail.provision'))return false;
 const chain=events.slice(start);
 if(chain.some(e=>e.payload?.kind==='MandateControl'))return false;
 const versions=chain.filter(e=>e.payload?.kind==='MandateDeclaration'&&e.payload.mandate_id===ROOT);
 if(versions.length<2||versions.at(-1).event_id!==declaration.event_id)return false;
 const withoutProvision=m=>({...m.scope,allowed_actions:m.scope.allowed_actions.filter(a=>a!=='agent.mail.provision')});
 for(let i=1;i<versions.length;i++){
  const a=versions[i-1].payload,b=versions[i].payload;
  if(b.status!=='active'||a.status!=='active'||
     b.metadata?.amendment?.previous_event_id!==versions[i-1].event_id||
     b.metadata?.amendment?.previous_version!==a.version||
     b.version!=='v'+(Number(a.version.slice(1))+1)||
     ['principal_ref','logical_agent_ref','parent_mandate_ref','representative_kind','valid_from','valid_until']
       .some(k=>a[k]!==b[k])||
     !(onlyAllowedActionAdditions(a,b)||onlyStepCeilingIncrease(a,b)||
       same(withoutProvision(a),withoutProvision(b))))return false;
 }
 return same(versions.at(-1).payload,root);
}
function inspectProposal(store,p,verifyIssuer,now,{existing=false}={}){
 if(!exactKeys(p,['kind','mandate_id','version','principal_ref','logical_agent_ref','twin_root_ref',
   'parent_mandate_ref','parent_mandate_version','parent_declaration_ref','issuer_agent_ref',
   'delegation_depth','max_delegation_depth','valid_from','valid_until','scope','routes','enrollment'])||
    p.kind!==CHILD_KIND||p.version!=='v1'||p.principal_ref!==PRINCIPAL||p.twin_root_ref!==TWIN||
    p.parent_mandate_ref!==ROOT||p.issuer_agent_ref!==JOHN||p.delegation_depth!==1||p.max_delegation_depth!==0||
    !ref(p.mandate_id,'mandate:jhn:')||p.mandate_id===ROOT||!ref(p.logical_agent_ref,'agent:')||
    p.logical_agent_ref===JOHN||!iso(p.valid_from)||!iso(p.valid_until)||
    Date.parse(p.valid_from)>+now||Date.parse(p.valid_until)<=+now||
    Date.parse(p.valid_from)>=Date.parse(p.valid_until))return deny('invalid_child_proposal');
 const parent=parentContext(store,verifyIssuer);
 if(!parent)return deny('parent_delegation_unverified');
 const {root,declaration}=parent;
 const sameParent=p.parent_mandate_version===root.version&&p.parent_declaration_ref===declaration.event_id;
 if((!sameParent&&!(existing&&existingParentContinuity(store,p,root,declaration)))||
    Date.parse(p.valid_from)<Date.parse(root.valid_from)||Date.parse(p.valid_until)>Date.parse(root.valid_until))
   return deny('parent_version_or_validity_changed');
 const scope=scopeFor(root,p.scope?.allowed_actions,p.routes,p.scope?.budget_ceiling?.max_steps,p.logical_agent_ref);
 if(!scope||!same(scope,p.scope))return deny('child_scope_not_attenuated');
 for(const capability of scope.allowed_actions){
  const grant=evaluateMandate(store,{mandate_ref:ROOT,version_pin:root.version,
    expected_principal_ref:PRINCIPAL,expected_actor_ref:JOHN,capability,
    demand:scope.budget_ceiling,at_time:now});
  if(!grant.granted)return deny(grant.error||'parent_mandate_denied');
 }
 if(p.enrollment!==null&&(!exactKeys(p.enrollment,['profile_ref'])||!ref(p.enrollment.profile_ref,'profile:')))
  return deny('invalid_child_enrollment');
 const member=projectLogicalAgent(store,{agent_ref:p.logical_agent_ref});
 if(!member.ok||(!member.exists&&!p.enrollment)||
    (member.exists&&(member.status!=='available'||member.reports_to!==JOHN||member.twin_root_ref!==TWIN||
      (p.enrollment&&member.profile_ref!==p.enrollment.profile_ref))))return deny('child_member_unavailable');
 return {ok:true,member,root};
}

export function prepareJohnChildMandate({store,verifyIssuer,mandate_id,logical_agent_ref,
 capabilities,routes=[],max_steps,valid_from,valid_until,enrollment=null,now=new Date()}={}){
 try{
  const parent=parentContext(store,verifyIssuer);
  if(!parent)return deny('parent_delegation_unverified');
  const scope=scopeFor(parent.root,capabilities,routes,max_steps,logical_agent_ref);
  if(!scope)return deny('child_scope_not_attenuated');
  const proposal={kind:CHILD_KIND,mandate_id,version:'v1',principal_ref:PRINCIPAL,logical_agent_ref,
   twin_root_ref:TWIN,parent_mandate_ref:ROOT,parent_mandate_version:parent.root.version,
   parent_declaration_ref:parent.declaration.event_id,issuer_agent_ref:JOHN,
   delegation_depth:1,max_delegation_depth:0,valid_from,valid_until,scope,routes,enrollment};
  const checked=inspectProposal(store,proposal,verifyIssuer,now);
  return checked.ok?{ok:true,proposal,proposal_hash:proposalHash(proposal),
    signing_namespace:CHILD_SSH_NAMESPACE,grants_authority:false}:checked;
 }catch{return deny('child_proposal_unavailable')}
}

function verifyPrincipalSignature(p,a,keys,kind,namespace){
 if(!a||a.kind!==kind||a.proposal_hash!==proposalHash(p))return false;
 try{
  if(a.signature_scheme==='ed25519'&&keys.trustedPublicKeyPem&&
     exactKeys(a,['kind','proposal_hash','issuer_fingerprint','signature_scheme','signature_base64'])&&
     typeof a.signature_base64==='string'&&a.signature_base64.length===88){
    const raw=Buffer.from(a.signature_base64||'','base64');
    return a.issuer_fingerprint===publicKeyFingerprint(keys.trustedPublicKeyPem)&&raw.length===64&&
      verify(null,canonicalProposalBytes(p),keys.trustedPublicKeyPem,raw);
  }
  if(a.signature_scheme==='sshsig'&&a.issuer_fingerprint===keys.expectedSshFingerprint&&
     exactKeys(a,['kind','proposal_hash','issuer_fingerprint','signature_scheme','signature']))
    return verifyRawSshSignature({bytes:canonicalProposalBytes(p),signature:a.signature,
      trustedPublicKey:keys.trustedSshPublicKey,expectedFingerprint:keys.expectedSshFingerprint,
      namespace});
 }catch{}
 return false;
}
// This binding authenticates a John issuer, not a second mandate. The
// independently pinned Principal signs its exact public key once for the
// current parent declaration; actual child scope still comes from COP.
function publicEd25519(pem){
 if(typeof pem!=='string'||pem.length>256||!pem.startsWith('-----BEGIN PUBLIC KEY-----'))return null;
 try{
  const k=createPublicKey(pem);
  return k.asymmetricKeyType==='ed25519'&&k.export({type:'spki',format:'pem'})===pem?k:null;
 }catch{return null}
}
function validBinding(b,root,declaration,now){
 return exactKeys(b,['kind','principal_ref','issuer_agent_ref','twin_root_ref',
  'parent_mandate_ref','parent_mandate_version','parent_declaration_ref','public_key_pem',
  'valid_from','valid_until'])&&b.kind===ISSUER_BINDING_KIND&&
  b.principal_ref===PRINCIPAL&&b.issuer_agent_ref===JOHN&&b.twin_root_ref===TWIN&&
  b.parent_mandate_ref===ROOT&&b.parent_mandate_version===root.version&&
  b.parent_declaration_ref===declaration.event_id&&!!publicEd25519(b.public_key_pem)&&
  iso(b.valid_from)&&iso(b.valid_until)&&Date.parse(b.valid_from)>=Date.parse(root.valid_from)&&
  Date.parse(b.valid_until)<=Date.parse(root.valid_until)&&Date.parse(b.valid_from)<=+now&&
  Date.parse(b.valid_until)>+now;
}
export function prepareJohnIssuerBinding({store,verifyIssuer,public_key_pem,valid_from,
 valid_until,now=new Date()}={}){
 try{
  const parent=parentContext(store,verifyIssuer);
  if(!parent||!Number.isFinite(+now))return deny('parent_delegation_unverified');
  const {root,declaration}=parent;
  const binding={kind:ISSUER_BINDING_KIND,principal_ref:PRINCIPAL,issuer_agent_ref:JOHN,
   twin_root_ref:TWIN,parent_mandate_ref:ROOT,parent_mandate_version:root.version,
   parent_declaration_ref:declaration.event_id,public_key_pem,valid_from,valid_until};
  if(!validBinding(binding,root,declaration,now))return deny('invalid_issuer_binding');
  // A root with all actions revoked must not produce an active binding.
  if(!root.scope.allowed_actions.some(capability=>supported.has(capability)&&evaluateMandate(store,{
   mandate_ref:ROOT,version_pin:root.version,expected_principal_ref:PRINCIPAL,
   expected_actor_ref:JOHN,capability,at_time:now}).granted))return deny('parent_mandate_denied');
  return {ok:true,binding,proposal_hash:proposalHash(binding),
   signing_namespace:ISSUER_BINDING_NAMESPACE,grants_authority:false};
 }catch{return deny('issuer_binding_unavailable')}
}
function verifyBinding(store,b,proof,keys,verifyIssuer,now){
 const parent=parentContext(store,verifyIssuer);
 return !!parent&&validBinding(b,parent.root,parent.declaration,now)&&
   verifyPrincipalSignature(b,proof,keys,ISSUER_BINDING_PROOF,ISSUER_BINDING_NAMESPACE);
}
/** Read-only qualification of the exact independently signed binding. */
export function inspectJohnIssuerBinding({store,binding,bindingProof,verifyIssuer,now=new Date(),...keys}={}){
 try{
  if(!verifyBinding(store,binding,bindingProof,keys,verifyIssuer,now))return deny('issuer_binding_unverified');
  return {ok:true,issuer_agent_ref:binding.issuer_agent_ref,parent_mandate_version:binding.parent_mandate_version,
   binding_hash:proposalHash(binding),issuer_fingerprint:publicKeyFingerprint(binding.public_key_pem),
   valid_until:binding.valid_until,grants_authority:false};
 }catch{return deny('issuer_binding_unverified')}
}

// Native delegation is an attributed event in the same trusted canonical
// journal as the existing authenticated Principal intents. It is not a
// portable signature or a new Principal approval. The root lineage and
// attenuation are independently checked again by inspectProposal.
const delegationTopic=p=>'john-delegation:'+proposalHash(p);
const delegationIntent=p=>({kind:'JohnDelegatedMandateIntent',principal_ref:PRINCIPAL,
 issuer_agent_ref:JOHN,parent_mandate_ref:ROOT,parent_mandate_version:p.parent_mandate_version,
 parent_declaration_ref:p.parent_declaration_ref,child_mandate_ref:p.mandate_id,
 child_agent_ref:p.logical_agent_ref,proposal_hash:proposalHash(p),
 authentication:'resolved-jhn-standing-mission',transport_mandate_ref:STANDING_TRANSPORT_LABEL});
function verifyCanonicalChildProof(p,a,store){
 if(!exactKeys(a,['kind','proposal_hash','evidence_ref'])||a.kind!==CANONICAL_CHILD_PROOF||
    a.proposal_hash!==proposalHash(p)||typeof a.evidence_ref!=='string')return false;
 const rows=store.listTopic(delegationTopic(p)),e=rows[0];
 return rows.length===1&&e.event_id===a.evidence_ref&&e.topic.seq===1&&
   e.event_type==='JohnDelegatedMandateIntent'&&e.actor_ref===JOHN&&e.subject_ref===p.logical_agent_ref&&
   e.mandate_ref===ROOT&&e.visibility==='restricted'&&same(e.payload,delegationIntent(p));
}
function verifyProof(p,a,keys,store,verifyIssuer,now){
 if(a?.kind===CANONICAL_CHILD_PROOF)return verifyCanonicalChildProof(p,a,store);
 if(a?.kind===CHILD_PROOF)return verifyPrincipalSignature(p,a,keys,CHILD_PROOF,CHILD_SSH_NAMESPACE);
 if(!exactKeys(a,['kind','proposal_hash','issuer_fingerprint','signature_scheme','signature_base64',
   'issuer_binding','issuer_binding_proof'])||a.kind!==DELEGATED_CHILD_PROOF||
   a.signature_scheme!=='ed25519'||a.proposal_hash!==proposalHash(p)||
   typeof a.signature_base64!=='string'||a.signature_base64.length!==88)return false;
 const b=a.issuer_binding;
 if(!verifyBinding(store,b,a.issuer_binding_proof,keys,verifyIssuer,now)||
   Date.parse(p.valid_from)<Date.parse(b.valid_from)||Date.parse(p.valid_until)>Date.parse(b.valid_until))
   return false;
 try{
  const k=publicEd25519(b.public_key_pem),raw=Buffer.from(a.signature_base64,'base64');
  return a.issuer_fingerprint===publicKeyFingerprint(b.public_key_pem)&&raw.length===64&&
   verify(null,canonicalProposalBytes(p),k,raw);
 }catch{return false}
}

/** Internal host composition. The signer is a trusted host dependency, never
 * an MCP argument. A proof is checked again inside the existing append
 * transaction, so revocation during signing cannot create a child. */
export function createJohnChildIssuer({store,verifyIssuer,binding,bindingProof,signChild,
 now=()=>new Date(),...keys}={}){
 if(typeof signChild!=='function'||typeof verifyIssuer!=='function')throw TypeError('trusted_child_issuer_required');
 // Isolate the trusted binding from mutable caller/closure data.
 const b=structuredClone(binding),bp=structuredClone(bindingProof);
 return async function issue(proposal){
  try{
   const p=structuredClone(proposal),at=now();
   if(!inspectProposal(store,p,verifyIssuer,at).ok||
      !verifyBinding(store,b,bp,keys,verifyIssuer,at)||
      Date.parse(p.valid_from)<Date.parse(b.valid_from)||Date.parse(p.valid_until)>Date.parse(b.valid_until))
     return deny('delegated_child_not_admitted');
   const prior=resolveMandate(store,p.mandate_id);
   if(prior){
     const verified=createJohnDelegatedIssuerVerifier({verifyIssuer,...keys,now})({
       store,mandate:prior,mandate_ref:p.mandate_id});
     if(!verified.verified||!same(prior.metadata?.delegation?.proposal,p))return deny('existing_child_mandate_conflict');
     return {ok:true,duplicate:true,mandate_ref:p.mandate_id,version:p.version,budget_funded:false};
   }
   const signature=await signChild(canonicalProposalBytes(p));
   const proof={kind:DELEGATED_CHILD_PROOF,proposal_hash:proposalHash(p),
     issuer_fingerprint:publicKeyFingerprint(b.public_key_pem),signature_scheme:'ed25519',
     signature_base64:Buffer.from(signature).toString('base64'),issuer_binding:b,issuer_binding_proof:bp};
   return issueVerifiedJohnChild({store,proposal:p,proof,verifyIssuer,...keys,now:now()});
  }catch{return deny('delegated_child_issuance_failed')}
 };
}
function declaration(p,proof){
 return {mandate_id:p.mandate_id,version:p.version,principal_ref:p.principal_ref,
   logical_agent_ref:p.logical_agent_ref,parent_mandate_ref:p.parent_mandate_ref,
   valid_from:p.valid_from,valid_until:p.valid_until,scope:p.scope,
   metadata:{delegation:{proposal:p,proof},max_delegation_depth:0}};
}

/** Import exact independently verified child once; membership bootstrap is also
 * signed if requested. No budget is granted here: commission allocates
 * from an existing funded parent work. All records or none.
 */
function commitChild(tx,proposal,proof,verifyIssuer,now,keys){
    if(!verifyProof(proposal,proof,keys,tx,verifyIssuer,now))throw Error('child_issuer_evidence_unverified');
    const checked=inspectProposal(tx,proposal,verifyIssuer,now);
    if(!checked.ok)throw Error(checked.error);
    const previous=resolveMandate(tx,proposal.mandate_id);
    if(previous){
      if(!same(previous.metadata?.delegation?.proposal,proposal)||
         !same(previous.metadata?.delegation?.proof,proof)||
         !createJohnDelegatedIssuerVerifier({verifyIssuer,...keys,now:()=>now})({
           store:tx,mandate:previous,mandate_ref:proposal.mandate_id}).verified)
        throw Error('existing_child_mandate_conflict');
      return {ok:true,duplicate:true,mandate_ref:proposal.mandate_id,version:'v1',budget_funded:false};
    }
    if(!checked.member.exists){
      // These existing helpers each take a transaction. Use the already
      // held synchronous transaction rather than creating a nested DB lock.
      const nested={...tx,transaction:fn=>({ok:true,value:fn(tx)})};
      const d=declareLogicalAgent(nested,{agent_ref:proposal.logical_agent_ref,
       twin_root_ref:TWIN,profile_ref:proposal.enrollment.profile_ref,member_of:[],
       reports_to:JOHN,spawned_by:JOHN,issued_by_ref:proof.kind===CHILD_PROOF?PRINCIPAL:JOHN,
       declaration_id:'delegation-'+proposalHash(proposal).slice(7,39)});
      if(!d.ok)throw Error(d.status);
      const a=transitionLogicalAgent(nested,{agent_ref:proposal.logical_agent_ref,to_status:'available',
       expected_revision:1,issued_by_ref:proof.kind===CHILD_PROOF?PRINCIPAL:JOHN,operation_id:'delegation-'+proposalHash(proposal).slice(7,39)});
      if(!a.ok)throw Error(a.status);
    }
    const result=recordMandateDeclaration(tx,declaration(proposal,proof));
    if(!result.ok)throw Error('child_declaration_failed');
    return {ok:true,duplicate:false,mandate_ref:proposal.mandate_id,version:'v1',budget_funded:false,
      proposal_hash:proposalHash(proposal),receipt:result.receipt};
}
export function issueVerifiedJohnChild({store,proposal,proof,verifyIssuer,now=new Date(),...keys}={}){
 if(store?.kind!=='sqlite'||typeof store.transaction!=='function')return deny('canonical_atomic_store_required');
 // Historical portable proof import is not a path for caller-supplied native
 // evidence. Only the authenticated host below can originate that event.
 if(![CHILD_PROOF,DELEGATED_CHILD_PROOF].includes(proof?.kind))return deny('portable_child_proof_required');
 try{
  const r=store.transaction(tx=>commitChild(tx,proposal,proof,verifyIssuer,now,keys));
  return r.ok?r.value:deny(r.error||'child_issuance_failed');
 }catch{return deny('child_issuance_failed')}
}

/** Default host path: exercise John's already authorised depth of delegation.
 * No new credential, Principal ceremony, or root amendment. The trusted MCP
 * host supplies its resolved auth object, not a caller-declared proof. */
export function createCanonicalJohnChildIssuer({store,verifyIssuer,now=()=>new Date()}={}){
 if(store?.kind!=='sqlite'||typeof store.transaction!=='function'||typeof verifyIssuer!=='function')
   throw TypeError('canonical_child_issuer_configuration_required');
 return function issue({auth,proposal}={}){
  if(!isResolvedCallerAuth(auth)||auth.auth!=='jhn'||auth.allowMutate!==true||
     auth.actor!==JOHN||auth.logical_agent_ref!==JOHN||auth.principal_ref!==PRINCIPAL||
     auth.reason!=='jhn_attested'||auth.mandate_ref!==STANDING_TRANSPORT_LABEL)return deny('authenticated_john_delegation_required');
  try{
   const p=structuredClone(proposal),at=now();
   const r=store.transaction(tx=>{
    const checked=inspectProposal(tx,p,verifyIssuer,at);
    if(!checked.ok)throw Error(checked.error);
    const previous=resolveMandate(tx,p.mandate_id);
    if(previous){
      const a=previous.metadata?.delegation?.proof;
      if(a?.kind!==CANONICAL_CHILD_PROOF||!same(previous.metadata?.delegation?.proposal,p)||
         !createJohnDelegatedIssuerVerifier({verifyIssuer,now:()=>at})({store:tx,mandate:previous,mandate_ref:p.mandate_id}).verified)
        throw Error('existing_child_mandate_conflict');
      return {ok:true,duplicate:true,mandate_ref:p.mandate_id,version:p.version,budget_funded:false,evidence_ref:a.evidence_ref};
    }
    const topic=delegationTopic(p);
    if(tx.listTopic(topic).length)throw Error('orphan_delegation_evidence');
    const event=tx.append({event_type:'JohnDelegatedMandateIntent',topic:{id:topic,seq:1},
      actor_ref:JOHN,subject_ref:p.logical_agent_ref,mandate_ref:ROOT,visibility:'restricted',
      epistemic_status:'decided',payload:delegationIntent(p),idempotency_key:topic});
    if(!event.ok||event.duplicate)throw Error('delegation_evidence_append_failed');
    const proof={kind:CANONICAL_CHILD_PROOF,proposal_hash:proposalHash(p),evidence_ref:event.event.event_id};
    return {...commitChild(tx,p,proof,verifyIssuer,at,{}),evidence_ref:proof.evidence_ref};
   });
   return r.ok?r.value:deny(r.error||'child_issuance_failed');
  }catch{return deny('child_issuance_failed')}
 };
}

/** One verifier for the existing subwork commissioner and OAuth receipt host.
 * Root proof is unchanged. For the bootstrap the Principal ratifies the
 * exact parent-agent delegation; issuer_agent_ref is the delegated chain,
 * not a claim that John possessed the signing key.
 */
export function createJohnDelegatedIssuerVerifier({verifyIssuer,now=()=>new Date(),...keys}={}){
 const rootVerifier=verifyIssuer||createOfflineJohnIssuerVerifier({...keys,now});
 return function verifyChild({store,mandate,mandate_ref,parent_mandate}={}){
  const fail=()=>({verified:false});
  try{
   if(mandate_ref===ROOT){
    const r=rootVerifier({store,mandate,mandate_ref});
    return r?.verified===true?{...r,delegation_depth:0}:fail();
   }
   if(!mandate||mandate.version!=='v1'||mandate.mandate_id!==mandate_ref||
      !same(resolveMandate(store,mandate_ref),mandate))return fail();
   const {proposal:p,proof}=mandate.metadata?.delegation||{};
   const at=now();
   if(!p||!verifyProof(p,proof,keys,store,rootVerifier,at)||!inspectProposal(store,p,rootVerifier,at,{existing:true}).ok)return fail();
   const d=declaration(p,proof);
   for(const k of Object.keys(d))if(!same(d[k],mandate[k]))return fail();
   if(mandate.status!=='active'||mandate.principal_subject_id!==p.principal_ref||
      mandate.representative_subject_id!==p.logical_agent_ref||mandate.representative_kind!=='agent'||
      mandate_ref!==p.mandate_id||(parent_mandate&&!same(parent_mandate,resolveMandate(store,ROOT))))return fail();
   for(const capability of p.scope.allowed_actions)
    if(!evaluateMandate(store,{mandate_ref,version_pin:'v1',expected_principal_ref:PRINCIPAL,
      expected_actor_ref:p.logical_agent_ref,capability,at_time:now()}).granted)return fail();
   return {verified:true,principal_ref:PRINCIPAL,mandate_ref,issuer_agent_ref:JOHN,
     parent_mandate_ref:ROOT,parent_mandate_version:resolveMandate(store,ROOT).version,
     signed_parent_mandate_version:p.parent_mandate_version,delegation_depth:1,
     scheme:proof.kind,proposal_hash:proposalHash(p),
     ...(proof.kind===CANONICAL_CHILD_PROOF?{issuing_agent_ref:JOHN,issuer_evidence_ref:proof.evidence_ref,authority_basis:'verified_parent_delegation'}:{attestation_principal_ref:PRINCIPAL}),
     ...(proof.kind===DELEGATED_CHILD_PROOF?{signing_agent_ref:JOHN,issuer_binding_hash:proposalHash(proof.issuer_binding)}:{})};
  }catch{return fail()}
 };
}
