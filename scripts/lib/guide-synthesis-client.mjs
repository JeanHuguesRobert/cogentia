/** Trusted Guide caller for the resident Magistral pilot. One request, no
 * fallback or automatic retry. A citation shape pass is only a candidate,
 * not semantic verification. Nothing here mounts a public endpoint.
 */
import {buildGuideSynthesisRequest,createGuideAdmissionSigner,GUIDE_ADMISSION_HEADER} from './guide-synthesis-admission.mjs';
import {GUIDE_SYNTHESIS_REF} from './guide-service-mandate.mjs';
import {CF_FREE_CHAT_MODEL,CF_FREE_CHAT_TIER} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
const fail=(code,outcome='refused',extra={})=>({ok:false,code,outcome,...extra});
const measured=u=>['neurons','prompt_tokens','completion_tokens','total_tokens'].every(k=>typeof u?.[k]==='number'&&Number.isFinite(u[k])&&u[k]>=0);
export function createGuideSynthesisClient({baseUrl,apiKey,transportKey,fetchImpl=fetch,now=Date.now,mandateRef=GUIDE_SYNTHESIS_REF}={}){
 const url=new URL(baseUrl);
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/'||
    typeof apiKey!=='string'||!apiKey.trim()||typeof fetchImpl!=='function')throw TypeError('local_magistral_service_required');
 const sign=createGuideAdmissionSigner({key:transportKey,now,mandateRef});
 return async ({question,sources,disclosureConfirmed,attemptId,signal}={})=>{
  let request,token;
  try{
   request=buildGuideSynthesisRequest({question,sources},mandateRef);
   token=sign({request,disclosureConfirmed,attemptId});
  }catch{return fail('guide_surface_admission_refused');}
  const deadline=AbortSignal.timeout(90000);
  const workSignal=signal instanceof AbortSignal?AbortSignal.any([signal,deadline]):deadline;
  if(workSignal.aborted)return fail('guide_deadline_expired');
  let res,body;
  try{
   res=await fetchImpl(new URL('/v1/chat/completions',url),{method:'POST',redirect:'error',signal:workSignal,
    headers:{'content-type':'application/json',authorization:'Bearer '+apiKey,[GUIDE_ADMISSION_HEADER]:token},
    body:JSON.stringify({model:CF_FREE_CHAT_TIER,stream:false,...request})});
   body=await res.json();
  }catch{return fail('guide_resident_outcome_unknown','uncertain');}
  if(!res.ok){
   const code=typeof body?.code==='string'&&/^[a-z][a-z0-9_]{0,95}$/.test(body.code)?body.code:'magistral_http_'+res.status;
   return fail(code,res.status===429?'daily_quota_exhausted':res.status>=500?'uncertain':'refused',{http_status:res.status});
  }
  const receipt=body?._cloudflare_receipt_ref;
  if(body?.model!==CF_FREE_CHAT_MODEL||!measured(body.usage)||typeof receipt!=='string'||
    !/^cop:event:[a-f0-9-]{36}$/.test(receipt)||res.headers.get('X-COP-Accounting-Receipt')!==receipt)
   return fail('guide_resident_receipt_unconfirmed','uncertain');
  const usage=Object.fromEntries(['neurons','prompt_tokens','completion_tokens','total_tokens'].map(k=>[k,body.usage[k]]));
  const evidence={provider:'cloudflare_workers_free',model:body.model,receipt_ref:receipt,usage};
  return {...projectGuideSynthesisCandidate(body.choices?.length===1?body.choices[0]:null,sources),...evidence};
 };
}

// Pure shared validation for the visitor client and the fixed internal A/B recipes.
export function projectGuideSynthesisCandidate(choice,sources){
 const calls=choice?.message?.tool_calls;
  if(choice?.finish_reason!=='tool_calls'||calls?.length!==1||calls[0].function?.name!=='propose_guide_answer')
   return fail('guide_candidate_shape_invalid','invalid_provider_result');
  let a;
  try{a=JSON.parse(calls[0].function.arguments);}catch{return fail('guide_candidate_json_invalid','invalid_provider_result');}
  if(!a||Object.keys(a).length!==1||typeof a.answer!=='string'||!a.answer.trim()||a.answer.length>6000)
   return fail('guide_candidate_shape_invalid','invalid_provider_result');
  const refs=[...a.answer.matchAll(/\[([^\]\n]+)\]/g)].map(m=>m[1]),allowed=new Set(sources.map(s=>s.id));
  if(!refs.length||!refs.every(id=>allowed.has(id)))return fail('guide_candidate_citations_invalid','invalid_provider_result');
  return {ok:true,epistemic_status:'candidate',validation_status:'citation_shape_pass_review_required',
   answer:a.answer,sources:sources.filter(s=>refs.includes(s.id)).map(({id,url})=>({id,url}))};
}
