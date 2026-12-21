/** Source-reviewed public Judgment recipes. The caller selects an exact ID,
 * never supplies a prompt, visibility assertion, tool, model or budget.
 * Domain projection is separate from the shared governed inference host.
 */
import {CASES,baselineCarpoolBenchmark} from './agent-jhn-whatsapp/carpool-judgment-benchmark.js';
import {createCarpoolJudgmentRequest,validateCarpoolJudgment,describeCarpoolJudgmentArguments} from './agent-jhn-whatsapp/carpool-judgment.js';
const CARPOOL_PREFIX='cogentia-internal public-carpool-judgment-';
const PUBLIC_PREFIX='cogentia-internal public-judgment-';
const CARPOOL_CONTEXT=Object.freeze({civilDate:'2026-12-12',places:Object.freeze(['Corte','Bastia','Ajaccio','Calvi','Île-Rousse'])});
export const publicCarpoolRecipeCommand=id=>CARPOOL_PREFIX+'v2 '+id;
export const publicJudgmentRecipeCommand=id=>PUBLIC_PREFIX+'v1 '+id;
const carpool=CASES.map(c=>({
 command:publicCarpoolRecipeCommand(c.id),case_id:c.id,
 source_ref:'https://github.com/JeanHuguesRobert/cogentia/issues/373',
 attempt_ref:'public-carpool-judgment-v2:'+c.id,
 request:()=>createCarpoolJudgmentRequest({...CARPOOL_CONTEXT,text:c.text}),
 project:result=>{
   const candidate=validateCarpoolJudgment(result,CARPOOL_CONTEXT);
   return {baseline:baselineCarpoolBenchmark().find(x=>x.id===c.id),expected:c.expected,candidate,
     argument_shape:describeCarpoolJudgmentArguments(result),correct:!!candidate.receipt_ref&&Object.entries(c.expected).every(([k,v])=>candidate[k]===v)};
 },
}));
// A synthetic, public, tool-free coding Judgment. The declared function is
// only an output schema: no code or tool calls returned by the model run here.
const codeRecipe=label=>({
 command:publicJudgmentRecipeCommand('delivery-mode-'+label),case_id:'delivery-mode-'+label,
 source_ref:'https://github.com/JeanHuguesRobert/inseme/issues/197',
 attempt_ref:'public-judgment-v1:delivery-mode-'+label,
 request:()=>({messages:[
   {role:'system',content:'Review this synthetic JavaScript problem. Return one candidate via propose_correction. Do not execute code or use external tools. Preserve the existing task identity, default automatic delivery, reject unknown modes, permit manual rendering, and exclude manual delivery from automatic selection. Supply corrected JavaScript and assertions as text only.'},
   {role:'user',content:JSON.stringify({destination:label==='chatgpt'?'ChatGPT via manual human handoff':'generic reader via manual human handoff',code:'function assign(task) { return { task, dispatch_mode: "automatic" }; } function eligible(packet) { return packet.dispatch_mode === "automatic"; } function render(packet) { if (packet.dispatch_mode !== "automatic") throw Error("invalid"); return packet.task; }'})},
 ],tools:[{type:'function',function:{name:'propose_correction',description:'Return a candidate correction and assertions as text, without executing anything.',parameters:{type:'object',additionalProperties:false,required:['code','assertions'],properties:{code:{type:'string'},assertions:{type:'string'}}}}}],tool_choice:'auto',max_tokens:512}),
 project:result=>{
   const calls=result.choice?.message?.tool_calls;
   let candidate=null;
   if(result.choice?.finish_reason==='tool_calls'&&calls?.length===1&&calls[0].function?.name==='propose_correction'){
     try{
       const a=JSON.parse(calls[0].function.arguments);
       if(a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===2&&
          ['code','assertions'].every(k=>typeof a[k]==='string'&&a[k].trim()&&a[k].length<=6000))
         candidate={code:a.code,assertions:a.assertions,epistemic_status:'candidate',receipt_ref:result.receipt_ref};
     }catch{}
   }
   return {candidate,validation_status:candidate?'candidate_only':'invalid_candidate'};
 },
});
const recipes=new Map([...carpool,codeRecipe('chatgpt'),codeRecipe('generic')].map(r=>[r.command,Object.freeze(r)]));
export const recognizesPublicJudgmentCommand=command=>typeof command==='string'&&(command.startsWith(CARPOOL_PREFIX)||command.startsWith(PUBLIC_PREFIX));
export const resolvePublicJudgmentRecipe=command=>recipes.get(command)??null;
