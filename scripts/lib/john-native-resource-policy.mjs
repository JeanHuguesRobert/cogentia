/** #350/#163: proposal and issuer-side materialization of a recurrent
 * free native resource allowance under the existing John root mandate.
 * Never mounted as an MCP operation. No browser/caller-supplied budget or
 * account identifier is trusted. The protected issuer owns this composition.
 */
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {encodeNativeBudgetQuantity} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {JOHN_NATIVE_RESOURCE_POLICY as POLICY,JOHN_NATIVE_OBSERVATION_POLICY as OBSERVED_POLICY,matchesJohnNativeResourcePolicy} from './john-native-resource-scope.mjs';
import {cloudflareDailyPoolRef,cloudflareQuantity,resolveCloudflareDailyPool} from './cloudflare-native-pool.mjs';
import {STANDING_MANDATE_REF,STANDING_GENERAL_HOST_PROFILE} from './john-standing-mission-authority.js';
import {onlyStepCeilingIncrease} from './john-step-budget-extension.mjs';
import {onlyAllowedActionAdditions} from './commissioned-mandate-continuity.mjs';

const REF=STANDING_MANDATE_REF;
const deny=error=>({ok:false,error,mandate_amended:false});
const equal=(a,b)=>hashPayload(a)===hashPayload(b);
export {matchesJohnNativeResourcePolicy} from './john-native-resource-scope.mjs';
function checkedMandate(store,verifyIssuer,now){
 try{
   if(store.auditTopicCommitment('mandate:'+REF)?.ok!==true)return null;
   const m=resolveMandate(store,REF);
   if(!m||m.principal_ref!=='principal:jhn'||m.logical_agent_ref!=='agent:jhn'||
      !/^v[1-9]\d*$/.test(m.version)||m.scope?.vault_policy?.agent_visible_values!==false||
      !m.scope?.standing_operations?.some(o=>o.profile===STANDING_GENERAL_HOST_PROFILE&&
        o.capability==='host.process.run'&&o.target==='node:fracta2'&&
        o.provider==='unix-process'&&o.execution_mode==='normal'))return null;
   const issuer=verifyIssuer({store,mandate:m,mandate_ref:REF});
   if(issuer?.verified!==true||issuer.principal_ref!==m.principal_ref||issuer.mandate_ref!==REF)return null;
   for(const capability of ['host.process.run','vault.secret.use']){
     if(!evaluateMandate(store,{mandate_ref:REF,version_pin:m.version,capability,
       expected_principal_ref:m.principal_ref,expected_actor_ref:m.logical_agent_ref,
       at_time:new Date(now())}).granted)return null;
   }
   return m;
 }catch{return null}
}
// Read-only operational preflight. Do not invalidate a funded work's
// pinned mandate while it is non-terminal.
export function nativeResourceAmendmentWorkClear(workStore,version){
 if(typeof workStore?.replay!=='function'||typeof workStore?.listTopic!=='function')return false;
 try{
   for(const e of workStore.replay()){
     const p=e.payload;
     if(p?.phase!=='created'||p.access_context?.authority?.mandate_ref!==REF)continue;
     if(p.access_context.authority.version!==version)continue;
     if(workStore.auditTopicCommitment?.(e.topic.id)?.ok!==true)return false;
     if(!workStore.listTopic(e.topic.id).some(row=>['completed','failed','cancelled'].includes(row.payload?.phase)))
       return false;
   }
   return true;
 }catch{return false}
}
export function johnNativeResourcePlan({store,verifyIssuer,now=Date.now,observation=false,expected_version}={}){
 const m=checkedMandate(store,verifyIssuer,now);
 if(!m)return deny('root_authority_unverified');
 if(observation){
   if(equal(m.scope.native_resource_allowance,OBSERVED_POLICY))
     return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,version:m.version,mandate_amended:false};
   if(expected_version!==m.version||!equal(m.scope.native_resource_allowance,POLICY))
     return deny('native_observation_plan_version_or_scope_changed');
   const scope={...structuredClone(m.scope),native_resource_allowance:structuredClone(OBSERVED_POLICY)};
   return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
     mandate_ref:REF,previous_version:m.version,next_version:'v'+(Number(m.version.slice(1))+1),
     added_capabilities:[],budget_ceiling_unchanged:true,forbidden_actions_unchanged:true,
     mandate:{mandate_ref:REF,principal_ref:m.principal_ref,expected_version:m.version,scope,
       valid_from:m.valid_from,valid_until:m.valid_until,
       reason:'Comptabilisation des Neurons Cloudflare Free sur observation du coût réel, engagement durable exclusif sans montant prévisionnel pour les travaux directs non alloués. Quota journalier 10000, zéro USD, données publiques, admission indépendante et allocations explicites conservés ; aucune création ni réinitialisation de crédit.'},
     mandate_amended:false};
 }
 if(matchesJohnNativeResourcePolicy(m.scope))
   return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,version:m.version,mandate_amended:false};
 if(m.version!=='v8'||m.scope.native_resource_allowance!==undefined)
   return deny('native_resource_scope_requires_review');
 const scope={...structuredClone(m.scope),native_resource_allowance:structuredClone(POLICY)};
 return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
   mandate_ref:REF,previous_version:m.version,next_version:'v9',added_capabilities:[],
   budget_ceiling_unchanged:true,forbidden_actions_unchanged:true,
   mandate:{mandate_ref:REF,principal_ref:m.principal_ref,expected_version:m.version,
     scope,valid_from:m.valid_from,valid_until:m.valid_until,
     reason:'Financement quotidien des ressources natives gratuites Cloudflare sous le mandat existant : plafond commun de 10000 Neurons par jour UTC, aucune dépense monétaire, données publiques, admission et comptabilité COP.'},
   mandate_amended:false};
}

// Shared by the protected issuer and the read-only grant resolver. Only
// the account selected by the trusted Vault lease is eligible.
// The exact native accounting change is compatible with an existing daily
// grant: it does not change its amount or reinterpret its historical mode.
function onlyNativeObservationChange(before,after){
 return before?.mandate_id===REF&&after?.mandate_id===REF&&
   before.principal_ref===after.principal_ref&&before.logical_agent_ref===after.logical_agent_ref&&
   before.status==='active'&&after.status==='active'&&before.valid_from===after.valid_from&&before.valid_until===after.valid_until&&
   equal(before.scope?.native_resource_allowance,POLICY)&&equal(after.scope?.native_resource_allowance,OBSERVED_POLICY)&&
   equal({...before.scope,native_resource_allowance:OBSERVED_POLICY},after.scope);
}
function poolExpectation({store,verifyIssuer,account,now}){
 const current=()=>{const m=checkedMandate(store,verifyIssuer,now);
   return m&&matchesJohnNativeResourcePolicy(m.scope)?m:null};
 const m=current();if(!m)return null;
 const policy=m.scope.native_resource_allowance;
 const {budget_id,dimension}=cloudflareDailyPoolRef(account,now());
 const version=Number(m.version.slice(1));
 const limits={[dimension]:encodeNativeBudgetQuantity(dimension,cloudflareQuantity(Number(policy.ceiling)))};
 const reasonFor=(v,p)=>'derived-native-policy:'+hashPayload({mandate_ref:REF,version:v,policy:p,budget_id});
 const reason=reasonFor(m.version,policy);
 const compatible=new Map([[version,policy]]);
 const declarations=store.listTopic('mandate:'+REF).filter(e=>e.payload?.kind==='MandateDeclaration').map(e=>e.payload);
 if(declarations.at(-1)?.version!==m.version)return null;
 for(let i=declarations.length-1;i>0;i--){
  const prior=declarations[i-1],next=declarations[i];
  // The already issued daily grant retains its own original accounting
  // mode and policy. A pure capability addition leaves that policy intact;
  // the existing independent issuer/current-authority checks still apply.
  if((!onlyStepCeilingIncrease(prior,next)&&!onlyNativeObservationChange(prior,next)&&
      !onlyAllowedActionAdditions(prior,next))||!matchesJohnNativeResourcePolicy(prior.scope)||
     Number(next.version.slice(1))!==Number(prior.version.slice(1))+1||
     next.metadata?.amendment?.previous_version!==prior.version)break;
  compatible.set(Number(prior.version.slice(1)),prior.scope.native_resource_allowance);
 }
 const stillCurrent=()=>current()?.version===m.version&&cloudflareDailyPoolRef(account,now()).budget_id===budget_id;
 const verifyGrant=({grant,snapshot})=>{
   const original=compatible.get(grant.payload?.authority_version);
   return !!original&&stillCurrent()&&grant.actor_ref===m.principal_ref&&grant.payload?.principal_ref===m.principal_ref&&
     grant.payload?.mandate_ref===REF&&grant.payload?.reason===reasonFor('v'+grant.payload.authority_version,original)&&
     grant.payload?.accounting_mode===original.accounting_mode&&snapshot.accounting_mode===original.accounting_mode&&
     equal(grant.payload?.limits,limits)&&equal(snapshot.limits,limits);
 };
 return {budget_id,dimension,version,limits,reason,accounting_mode:policy.accounting_mode,principal_ref:m.principal_ref,stillCurrent,verifyGrant};
}
export async function resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission,now=Date.now}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||
    typeof vault?.withSecret!=='function'||typeof verifyAdmission!=='function')
   return deny('canonical_native_pool_context_required');
 const m=checkedMandate(store,verifyIssuer,now);
 if(!m||!matchesJohnNativeResourcePolicy(m.scope))return deny('native_resource_policy_not_ratified');
 try{
   return await vault.withSecret(POLICY.account_ref,async account=>{
     const expected=poolExpectation({store,verifyIssuer,account,now});
     if(!expected)return deny('native_resource_policy_not_ratified');
     return resolveCloudflareDailyPool({store,account,verifyGrant:expected.verifyGrant,verifyAdmission,now});
   });
 }catch{return deny('native_pool_resolution_unavailable')}
}

/** Protected issuer operation. A verified standing policy, not invocation
 * of this function, authorizes the derived daily grant. The account lease
 * is pinned; the actual inference performs its own live Free-plan check.
 * The ordinary agent runtime must never receive this issuer callback.
 */
export function createJohnDailyNativePoolIssuer({store,verifyIssuer,vault,now=Date.now}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||typeof vault?.withSecret!=='function')
   throw TypeError('protected_native_pool_issuer_required');
 return async function fundDailyPool(){
   const current=()=>{const m=checkedMandate(store,verifyIssuer,now);
     return m&&matchesJohnNativeResourcePolicy(m.scope)?m:null};
   if(!current())return deny('native_resource_policy_not_ratified');
   try{
     return await vault.withSecret(POLICY.account_ref,async account=>{
       const expected=poolExpectation({store,verifyIssuer,account,now});
       if(!expected)return deny('native_resource_policy_not_ratified');
       const {budget_id,dimension,version,limits,reason,accounting_mode,verifyGrant,stillCurrent,principal_ref}=expected;
       const topic='execution-budget:'+budget_id;
       const existing=store.listTopic(topic);
       if(!existing.length){
         // No await between checking the pinned authority and committing
         // the exact derived grant. The canonical idempotency key fences
         // concurrent issuer attempts. Never top up or replace a pool.
         if(!stillCurrent())
           return deny('native_resource_authority_changed');
         try{recordExecutionBudgetGrant(store,{budget_id,mandate_ref:REF,
           principal_ref,limits,authority_version:version,reason,...(accounting_mode?{accounting_mode}:{})});}
         catch{if(!store.listTopic(topic).length)return deny('native_pool_grant_unconfirmed');}
       }
       const resolved=await resolveCloudflareDailyPool({store,account,verifyGrant,
         // The issuer returns no executable context; a separately admitted
         // work must resolve the grant with its own independent verifier.
         verifyAdmission:async()=>false,now});
       if(!resolved.ok)return deny('native_pool_grant_conflict_or_unverified');
       return {ok:true,budget_id,dimension,grant_ref:resolved.grant_ref,
         already_funded:existing.length>0,mandate_amended:false,
         grants_execution_authority:false};
     });
   }catch{return deny('native_pool_issuer_unavailable')}
 };
}
