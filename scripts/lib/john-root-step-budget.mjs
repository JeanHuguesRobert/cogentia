/** Read-only projection: native grants are never Step grants.
 * This does not validate or authorize spending of native resources;
 * their consumers must verify the native grant independently.
 */
import {parseNativeBudgetDimension} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
const DAY=86400000;
export function rootStepBudgetId(store,mandate){
 const expected='budget:'+mandate.mandate_id;
 const grants=store.replay().filter(e=>e.payload?.kind==='ExecutionBudgetGrant'&&
   e.payload.mandate_ref===mandate.mandate_id);
 let steps=false;
 for(const {payload:p} of grants){
   if(p.budget_id===expected){
     if(Object.keys(p.limits??{}).length!==1||!Number.isSafeInteger(p.limits.max_steps))return null;
     steps=true;continue;
   }
   // Classify narrowly; an ambiguous second Step budget or mixed grant
   // still fails closed. Native grant provenance is not inferred here.
   const dims=Object.keys(p.limits??{});
   const d=dims.length===1?parseNativeBudgetDimension(dims[0]):null;
   if(!d||d.resource!=='neurons'||d.unit!=='neurons'||d.scale!==4||
      d.start%DAY!==0||d.end-d.start!==DAY||
      p.budget_id!=='budget:cloudflare:'+d.scope+':'+d.start||
      !Number.isSafeInteger(p.limits[dims[0]])||p.limits[dims[0]]<0||
      p.limits[dims[0]]>100000000)return null;
 }
 return steps?expected:null;
}
