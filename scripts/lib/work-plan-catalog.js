/** Host-side catalog revisions: the exact withdrawn plan remains a
 * non-executable reference. No creation or allocation of COP work here. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export const WORK_PLAN_CATALOG_SCHEMA='cogentia.work-plan-catalog/v1';
export function splitWorkPlanCatalog(raw){
 if(Array.isArray(raw))return {active:raw,superseded:[]};
 if(raw?.schema===WORK_PLAN_CATALOG_SCHEMA&&Object.keys(raw).length===3&&
    Array.isArray(raw.active)&&Array.isArray(raw.superseded))return raw;
 if(raw?.request&&raw?.intent)return {active:[raw],superseded:[]};
 throw Error('work_plan_catalog_invalid');
}
export function reviseWorkPlanCatalog(current,nextActive){
 const {active,superseded}=splitWorkPlanCatalog(current);
 if(!Array.isArray(nextActive))throw Error('work_plan_catalog_invalid');
 const index=(plans,uniqueRefs)=>{
   const byHash=new Map(),refs=new Set();
   for(const p of plans){
     if(!p?.request?.work_ref||!p?.intent?.submission_key||
        hashPayload(p.request)!==p.intent.request_hash)
       throw Error('work_plan_request_hash_invalid');
     const h=hashPayload(p);
     if(byHash.has(h)||uniqueRefs&&refs.has(p.request.work_ref))
       throw Error('work_plan_catalog_ambiguous');
     byHash.set(h,p);refs.add(p.request.work_ref);
   }
   return byHash;
 };
 const old=index(active,true),archive=index(superseded,false),next=index(nextActive,true);
 for(const h of old.keys())if(archive.has(h))throw Error('work_plan_catalog_ambiguous');
 for(const h of next.keys())if(archive.has(h))throw Error('work_plan_superseded');
 for(const [h,p] of old)if(!next.has(h))archive.set(h,p);
 if(next.size>128||next.size+archive.size>1024)throw Error('work_plan_catalog_capacity');
 return {schema:WORK_PLAN_CATALOG_SCHEMA,active:[...next.values()],superseded:[...archive.values()]};
}
