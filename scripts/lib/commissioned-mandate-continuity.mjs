/** #324: the historical commission remains immutable. Resolve the current
 * version for an existing allocation only across proven Step-ceiling increases
 * or additions of independent capabilities with unchanged prior scope. This structural comparison does not authenticate issuance,
 * grant an act, change funding, or weaken any current-version check.
 * Each caller must still perform the existing live authority preflight.
 */
import {readMandateEvents,resolveMandate,isMandateActive} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {onlyStepCeilingIncrease} from './john-step-budget-extension.mjs';

/** An additive amendment does not change the original reviewed routes or
 * their conditions. Compare every other declaration/scope field; metadata
 * is lineage evidence verified independently by the existing issuer.
 * This never extends the original commission's route set.
 */
export function onlyAllowedActionAdditions(before,after){
 if(!before||!after||before.mandate_id!=='mandate:jhn:john-root'||
    before.principal_ref!=='principal:jhn'||before.logical_agent_ref!=='agent:jhn'||
    before.status!=='active'||after.status!=='active')return false;
 const {version:_v,metadata:_m,scope:a,...base}=before;
 const {version:_v2,metadata:_m2,scope:b,...next}=after;
 if(hashPayload(base)!==hashPayload(next)||!a||!b)return false;
 const old=a.allowed_actions,added=b.allowed_actions;
 if(![old,added].every(xs=>Array.isArray(xs)&&xs.length>0&&
   xs.every(x=>typeof x==='string'&&x.length>0&&x!=='*')&&new Set(xs).size===xs.length)||
   !Array.isArray(a.forbidden_actions)||added.length<=old.length||
   !old.every(x=>added.includes(x))||
   added.some(x=>!old.includes(x)&&a.forbidden_actions.includes(x)))return false;
 return hashPayload({...a,allowed_actions:added})===hashPayload(b);
}

export function commissionedEffectiveVersion(store,ref,originalVersion){
 try{
  const current=resolveMandate(store,ref);
  if(!current||current.status!=='active'||!isMandateActive(store,ref))return null;
  if(current.version===originalVersion)return current.version;
  if(ref!=='mandate:jhn:john-root'||store.auditTopicCommitment?.('mandate:'+ref)?.ok!==true)return null;
  const declarations=readMandateEvents(store,ref).filter(e=>
    e.payload?.kind==='MandateDeclaration'&&e.payload.mandate_id===ref);
  const start=declarations.findIndex(e=>e.payload.version===originalVersion);
  if(start<0||declarations.filter(e=>e.payload.version===originalVersion).length!==1||
    hashPayload(declarations.at(-1)?.payload)!==hashPayload(current))return null;
  for(let n=start+1;n<declarations.length;n++){
   const prior=declarations[n-1],next=declarations[n],a=next.payload.metadata?.amendment;
   if(next.payload.version!=='v'+(Number(prior.payload.version.slice(1))+1)||
      a?.previous_event_id!==prior.event_id||a?.previous_version!==prior.payload.version||
      !(onlyStepCeilingIncrease(prior.payload,next.payload)||
        onlyAllowedActionAdditions(prior.payload,next.payload)))return null;
  }
  return current.version;
 }catch{return null}
}
