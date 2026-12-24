/**
 * #350: a replaceable native Function Calling mediator for an existing
 * commissioned work. MultiMCP describes the real work-turn tool; the
 * commissioned runner alone admits and executes it. No provider credential,
 * paid fallback, arbitrary command execution or journal belongs here.
 */
import {normalizeWorkAct,validNormalWorkRoute,exactKeys} from './commissioned-work-routes.js';

const toolName='cogentia_work_turn';
const outcomes=new Set(['daily_quota_exhausted','capacity_unavailable','rate_limited',
  'uncertain','refused','provider_unavailable','invalid_provider_result',
  'disclosure_denied','catalog_unavailable','needs_judgment']);
const fail=(code,extra={})=>({kind:'unavailable',code,...extra});
const txt=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n;
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);

export function createManualWorkMediator({multimcp,judgment,projectNeed,assessCompletion}={}){
 if(typeof multimcp?.describe!=='function'||typeof judgment!=='function'||
    typeof projectNeed!=='function'||typeof assessCompletion!=='function')
   throw TypeError('trusted_manual_mediation_dependencies_required');
 return async function mediate({candidate,packet_ref,reviewed_routes,exact_act=null}={}){
   if(!Array.isArray(reviewed_routes)||!reviewed_routes.length||
      !reviewed_routes.every(validNormalWorkRoute))return fail('refused');
   // An exact reviewed act is selected, never authored, by the model.
   // The host supplies it from the immutable commission, not from text.
   if(exact_act!==null&&(!exactKeys(exact_act,['capability','arguments'])||
      !reviewed_routes.some(r=>r.capability===exact_act.capability&&normalizeWorkAct(r,exact_act.arguments))))
     return fail('refused');
   const result=candidate?.result;
   if(!obj(result))return fail('invalid_provider_result');
   if(result.packet_status!=='continue'){
     // Completion remains a judgment of the responsible agent, never an
     // automatic interpretation of the external model's claimed success.
     return assessCompletion({candidate,packet_ref});
   }
   if(result.next_action!=='multimcp')return fail('needs_judgment');
   let need;
   try{need=await projectNeed({candidate,packet_ref});}catch{return fail('disclosure_denied')}
   if(need?.approved!==true||!txt(need.text,4500)||
      (exact_act!==null&&!txt(need.reviewed_effect,1500)))return fail('disclosure_denied');
   let spec;
   try{spec=await multimcp.describe({provider:'cogentia',name:toolName})}
   catch{return fail('catalog_unavailable')}
   const schema=spec?.inputSchema?.properties;
   if(spec?.name!==toolName||!obj(schema?.capability)||!obj(schema?.arguments)||
      !Array.isArray(schema.capability.enum))return fail('catalog_unavailable');
   const capabilities=[...new Set(reviewed_routes.map(r=>r.capability))];
   if(!capabilities.every(c=>schema.capability.enum.includes(c)))return fail('catalog_unavailable');
   // Strip host-owned identity/turn fields from the source-owned schema.
   // The model proposes an act; it does not choose a packet, identity or ID.
   const tools=[{type:'function',function:{name:toolName,
     description:exact_act?'Select the single host-reviewed observation. No arguments may be supplied. The host decides admission.':'Propose one exact act within the reviewed routes. The host decides admission.',
     parameters:exact_act?{type:'object',properties:{},additionalProperties:false}:{type:'object',properties:{
       capability:{...schema.capability,enum:capabilities},
       arguments:structuredClone(schema.arguments),
     },required:['capability','arguments'],additionalProperties:false}}}];
   // In the exact-act case the model judges relevance of the independently
   // reviewed semantic effect, not the general capability of its transport.
   // The transport and arguments remain validated host-side above; the model
   // cannot choose them. This preserves the right to abstain.
   const exact=exact_act!==null;
   const judgmentInput=exact?{need:need.text,reviewed_act:{effect:need.reviewed_effect,selection:toolName,arguments:{}}}:
     {need:need.text,reviewed_routes};
   let response;
   try{response=await judgment({messages:[
     {role:'system',content:exact?'Decide whether the single host-reviewed act satisfies the need, using its reviewed semantic effect. Select it with the zero-argument function only if relevant; otherwise explain the obstacle. Selection is a proposal, not authority or execution.':
       'Choose one allowed tool call for the need. Reviewed routes are constraints, not permissions. If no act fits, explain the obstacle; never invent authority.'},
     {role:'user',content:JSON.stringify(judgmentInput)}
   ],tools,tool_choice:'auto',max_tokens:512});}catch{return fail('uncertain')}
   // The injected host-owned inference port must perform its own admission,
   // free-only provider selection and accounting before returning this result.
   if(response?.ok!==true){
     const code=outcomes.has(response?.outcome)?response.outcome:'provider_unavailable';
     return fail(code,Number.isSafeInteger(response?.retry_after_seconds)&&
       response.retry_after_seconds>=0?{retry_after_seconds:Math.min(86400,response.retry_after_seconds)}:{});
   }
   const choice=response.choice;
   if(choice?.finish_reason==='stop'&&!choice.message?.tool_calls?.length)
     return fail('needs_judgment');
   const calls=choice?.message?.tool_calls;
   if(choice?.finish_reason!=='tool_calls'||!Array.isArray(calls)||calls.length!==1||
      calls[0]?.type!=='function'||calls[0].function?.name!==toolName||
      !txt(calls[0].function.arguments,40000))return fail('invalid_provider_result');
   let args;
   try{args=JSON.parse(calls[0].function.arguments)}catch{return fail('invalid_provider_result')}
   if(exact_act!==null)return exactKeys(args,[])?{kind:'act',...structuredClone(exact_act)}:fail('refused');
   if(!exactKeys(args,['capability','arguments'])||
      !reviewed_routes.some(route=>route.capability===args.capability&&normalizeWorkAct(route,args.arguments)))
     return fail('refused');
   return {kind:'act',capability:args.capability,arguments:args.arguments};
 };
}

/** Two operations of the host-side interface. Its caller supplies the
 * independently authenticated agent, never a browser's claimed identity. */
export function createManualWorkSurface({dispatcher,mediate,invoke,projectFeedback}={}){
 if(typeof dispatcher?.manualPrompt!=='function'||typeof dispatcher?.manualSubmit!=='function'||
    [mediate,invoke,projectFeedback].some(x=>typeof x!=='function'))
   throw TypeError('trusted_manual_work_surface_dependencies_required');
 return Object.freeze({
   prompt({packet_ref,auth}={}){return dispatcher.manualPrompt({packet_ref,auth,projectFeedback})},
   submit({packet_ref,auth,stage_ref,raw}={}){
     return dispatcher.manualSubmit({packet_ref,auth,stage_ref,raw,mediate,invoke,projectFeedback});
   },
 });
}
