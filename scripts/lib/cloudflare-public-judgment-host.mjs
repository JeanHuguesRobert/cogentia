/** #350/#373: fixed public Reality Test through the existing authenticated
 * host.process.run standing mission. Not a general secret or inference API.
 * The outer host Act and each inner Judgment are separately accounted.
 */
import {createHash} from 'node:crypto';
import {hostname,userInfo} from 'node:os';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {cloudflareQuantity} from './cloudflare-native-pool.mjs';
import {createCloudflareFreeCopOperation} from './cloudflare-free-judgment-cop.mjs';
import {STANDING_MANDATE_REF,STANDING_BUDGET_ID} from './john-standing-host-policy.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {CF_FREE_CHAT_MODEL,CF_FREE_CHAT_NODE,createCloudflareFreeChatInvoker,createCloudflareFreeJudgmentPort} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {createRouter} from '../../../inseme/packages/magistral/src/router.js';
import {CASES,baselineCarpoolBenchmark} from './agent-jhn-whatsapp/carpool-judgment-benchmark.js';
import {createCarpoolJudgmentRequest,validateCarpoolJudgment,describeCarpoolJudgmentArguments} from './agent-jhn-whatsapp/carpool-judgment.js';

const RECIPE='cogentia-internal public-carpool-judgment-';
const PREFIX=RECIPE+'v2 ';
const SOURCE='https://github.com/JeanHuguesRobert/cogentia/issues/373';
const CONTEXT=Object.freeze({civilDate:'2026-12-12',places:Object.freeze(['Corte','Bastia','Ajaccio','Calvi','Île-Rousse'])});
const reserve=cloudflareQuantity(50);
const fail=(code)=>({ok:false,outcome:'refused',code});
const bodyHash=body=>createHash('sha256').update(JSON.stringify(body)).digest('hex');
export const publicCarpoolRecipeCommand=id=>PREFIX+id;

// Only finite usage measurements and protocol diagnostics, never the model's
// text, account identifier, raw response, credentials or provider error body.
async function observeProviderReply(response){
 const diagnostic={http_status:response.status};
 try{
   const body=await response.clone().json();
   const data=body?.choices?body:body?.result;
   diagnostic.usage_fields=['prompt_tokens','completion_tokens','total_tokens','neurons'].filter(k=>typeof (data?.usage??body?.usage)?.[k]==='number');
   diagnostic.usage=Object.fromEntries(diagnostic.usage_fields.filter(k=>Number.isFinite((data?.usage??body?.usage)[k])&&(data?.usage??body?.usage)[k]>=0).map(k=>[k,(data?.usage??body?.usage)[k]]));
   diagnostic.error_codes=Array.isArray(body?.errors)?body.errors.map(e=>e?.code).filter(Number.isSafeInteger).slice(0,8):[];
   diagnostic.choice_count=Array.isArray(data?.choices)?data.choices.length:null;
   const choice=data?.choices?.[0];
   diagnostic.finish_reason=['stop','tool_calls','length','content_filter'].includes(choice?.finish_reason)?choice.finish_reason:null;
   diagnostic.tool_call_count=Array.isArray(choice?.message?.tool_calls)?choice.message.tool_calls.length:null;
 }catch{diagnostic.json_unavailable=true;}
 return diagnostic;
}

export function createCloudflarePublicJudgmentHost({store,verifyIssuer,getVault,fetchImpl=fetch}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||typeof getVault!=='function')
   throw TypeError('trusted_public_judgment_host_required');
 return async function resolveRecipe({command,capability,target,provider,executionMode,missionAuthority,callerAuth,packetRef,timeoutMs}={}){
   if(typeof command!=='string'||!command.startsWith(RECIPE))return null;
   // Recognition does not confer authority. A failed gate does not fall
   // through to shell or an alternative inference provider.
   const c=CASES.find(x=>command===PREFIX+x.id);
   async function run(){
     if(!c||capability!=='host.process.run'||target!=='node:fracta2'||provider!=='unix-process'||executionMode!=='normal'||
       packetRef!=null||!isResolvedCallerAuth(callerAuth)||callerAuth.auth!=='jhn'||callerAuth.actor!=='agent:jhn'||
       callerAuth.principal_ref!=='principal:jhn'||callerAuth.allowMutate!==true||
       missionAuthority?.canonical_cop!==true||typeof missionAuthority.beforeDispatch!=='function'||
       typeof missionAuthority.authority_id!=='string'||!/^v[1-9][0-9]*$/.test(missionAuthority.mandate_version||'')||
       !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)
       return fail('public_recipe_not_admitted');
     const live=async()=>await missionAuthority.beforeDispatch()===true;
     if(!await live())return fail('standing_authority_changed');
     const request=createCarpoolJudgmentRequest({...CONTEXT,text:c.text});
     const requestHash=hashPayload(request);
     const wireHash=bodyHash(JSON.stringify({...request,model:CF_FREE_CHAT_MODEL,temperature:0,stream:false}));
     // This is a fixed public Issue correlation, not an asserted new COP
     // commissioned work allocation. The signed root Step budget is used.
     const packet_id=SOURCE;
     const attempt_ref='public-carpool-judgment-v2:'+c.id;
     const identity={principal_ref:callerAuth.principal_ref,logical_agent_ref:callerAuth.actor,
       mandate_ref:STANDING_MANDATE_REF,version_pin:missionAuthority.mandate_version};
     const clock=performance.now();
     const deadline=AbortSignal.timeout(timeoutMs);
     let vault;
     try{vault=await getVault();}catch{return fail('vault_unavailable');}
     const pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async input=>
       !deadline.aborted&&input.packet_ref===packet_id&&input.attempt_ref===attempt_ref&&
       input.consumer==='judgment'&&input.request_hash===wireHash&&input.max_billable_usd==='0'&&await live()});
     if(!pool.ok)return {ok:false,outcome:pool.outcome??'refused',code:pool.code??pool.error};
     const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
     let providerDiagnostic=null,operationDiagnostic=null;
     const operation=createCloudflareFreeCopOperation({store,authorityStore:store,ledger,identity,packet_id,attempt_ref,
       verifyAdmission:async input=>!deadline.aborted&&input.packet_id===packet_id&&input.attempt_ref===attempt_ref&&
         hashPayload(input.identity)===hashPayload(identity)&&input.request_hash===requestHash&&
         input.capability==='host.process.run'&&input.target==='node:fracta2'&&input.execution_mode==='normal'&&
         input.provider==='cloudflare_workers_free'&&input.model===CF_FREE_CHAT_MODEL&&input.max_billable_usd==='0'&&await live(),
       vault,nativePool:{...pool.context,reserveQuantity:reserve},
       fetchImpl:async(url,opts)=>{
         try{
           const response=await fetchImpl(url,{...opts,signal:AbortSignal.any([deadline,opts.signal].filter(Boolean))});
           if(opts.method==='POST')providerDiagnostic=await observeProviderReply(response);
           return response;
         }catch(error){
           if(opts.method==='POST')providerDiagnostic={transport_error:['AbortError','TimeoutError','TypeError'].includes(error?.name)?error.name:'other'};
           throw error;
         }
       }});
     const port=createCloudflareFreeJudgmentPort(createRouter({map:[{...CF_FREE_CHAT_NODE}],log:()=>{},
       invokeNode:createCloudflareFreeChatInvoker({invokeAdmitted:async r=>{
         const observed=await operation(r);
         if(!observed.ok)operationDiagnostic={outcome:observed.outcome,code:observed.code};
         return observed;
       }})}));
     const result=await port(request);
     const latency_ms=Math.round(performance.now()-clock);
     if(!result.ok)return {...result,case_id:c.id,latency_ms,provider_diagnostic:providerDiagnostic,operation_diagnostic:operationDiagnostic};
     const candidate=validateCarpoolJudgment(result,CONTEXT);
     return {ok:true,case_id:c.id,source_ref:SOURCE,model:CF_FREE_CHAT_MODEL,
       baseline:baselineCarpoolBenchmark().find(x=>x.id===c.id),
       expected:c.expected,candidate,argument_shape:describeCarpoolJudgmentArguments(result),correct:!!candidate.receipt_ref&&Object.entries(c.expected).every(([k,v])=>candidate[k]===v),
       usage:result.usage,receipt_ref:result.receipt_ref,latency_ms};
   }
   return {async invoke(){
     let report;
     try{report=await run();}catch{report={ok:false,outcome:'uncertain',code:'public_judgment_runtime_error'};}
     const u=userInfo();
     return {ok:report.ok===true,upstream_tool:'cloudflare.public-judgment',exit_code:report.ok===true?0:1,
       signal:null,timeout:false,output_truncated:false,stdout:JSON.stringify(report)+'\n',stderr:'',
       identity:{user:u.username,uid:u.uid,gid:u.gid,hostname:hostname(),isolation:'in-process'},
       error:report.ok===true?null:report.code??report.outcome};
   }};
 };
}
