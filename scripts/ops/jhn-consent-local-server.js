#!/usr/bin/env node
/**
 * Loopback-only COP Principal consent transport. Deliberately NO route for
 * request() / apply(). Only authenticated display and recording a human
 * decision are exposed. All durable records use the existing COP SQLite.
 * To activate mutation, the operator must explicitly configure
 * COGENTIA_JHN_CONSENT_ENABLE_DECISION=1 and a reviewed HTTPS origin.
 * This executable is not an MCP action and never grants agent authority.
 */
import {createServer} from 'node:http';
import {realpathSync,statSync} from 'node:fs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {CONSENT_LINK_TTL_MS} from '../lib/jhn-canonical-consent-workflow.js';
import {createJhnCanonicalConsentWorkflow} from '../lib/jhn-canonical-consent-workflow.js';
import {observeWork} from '../lib/work-observation.js';
import {respondJudgment} from '../lib/judgment-response.js';
import {judgmentRegistryRoot,judgmentStorePath} from '../lib/continuation-paths.mjs';
import {createJhnConsentHttpHandler} from '../lib/jhn-consent-http-handler.js';
import {agentMailMandatePlan,agentMailDecommissionPlan} from './jhn-agent-mail-consent-cli.js';
import {johnContinuationMandatePlan} from '../lib/jhn-continuation-mandate-plan.js';
import {johnRepositoryMandatePlan} from '../lib/jhn-repository-mandate-plan.js';
import {johnStandingMandatePlan} from '../lib/jhn-standing-mandate-plan.js';
import {johnStepBudgetPlan} from '../lib/john-step-budget-extension.mjs';
import {johnNavigationPurposePlan} from '../lib/jhn-navigation-purpose-mandate-plan.js';
import {createJohnDailyNativePoolIssuer,johnNativeResourcePlan,nativeResourceAmendmentWorkClear} from '../lib/john-native-resource-policy.mjs';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {johnChatgptTurnMandatePlan,johnChatgptOwnedCloseMandatePlan} from '../lib/jhn-chatgpt-turn-mandate-plan.js';
import {requestContinuationConsent} from './jhn-continuation-consent-cli.js';
import {createWorkCommissionCatalog,openConfiguredExistingWork,stepBudgetAmendmentWorkClear} from '../lib/john-commission-existing-work.js';
import {createConfiguredStandingIssuerVerifier} from '../lib/cogentia-mcp-standing-mission-runtime.js';
import {createGuideServiceConsent} from '../lib/guide-service-consent.mjs';
import {createSupabaseClient} from '../../../inseme/apps/platform/scripts/lib/config.js';
import {createJhnVaultSecretLease} from '../../../inseme/apps/platform/scripts/lib/vault-secret-lease.js';
import {createNativePoolResident} from '../lib/native-pool-resident.mjs';
import {observeMcpSources,MCP_CANONICAL_ROOT} from '../lib/mcp-source-observation.js';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const CONFIGURED_CANONICAL='/var/lib/cogentia/cop/john-root-v1.sqlite';
function makeOptions(env) {
 const port=Number(env.COGENTIA_JHN_CONSENT_PORT||8796);
 const origin=String(env.COGENTIA_JHN_CONSENT_ORIGIN||'').trim();
 if(!Number.isSafeInteger(port)||port<1025||port>65535)throw Error('invalid_consent_port');
 if(!/^https:\/\/[^/]+$/.test(origin))throw Error('trusted_consent_origin_required');
 if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('supabase_config_missing');
 const path=realpathSync(CONFIGURED_CANONICAL);
 if(path!==CONFIGURED_CANONICAL||!statSync(path).isFile())throw Error('canonical_store_not_verified');
 return {port,origin,path,enableDecision:env.COGENTIA_JHN_CONSENT_ENABLE_DECISION==='1',
   enableAgentMailApply:env.COGENTIA_JHN_CONSENT_ENABLE_AGENT_MAIL_APPLY==='1'};
}

export function createLocalConsentServer({workflow,origin,sourceAtStartup=null,enableDecision=false,exactAgentMailAmendmentPlan,exactAgentMailProvisionAmendmentPlan,exactAgentMailDecommissionPlan,exactContinuationAmendmentPlan,requestExactContinuationConsent,exactRepositoryAmendmentPlan,
  exactChatgptTurnAmendmentPlan,exactChatgptOwnedCloseAmendmentPlan,requestExactChatgptTurnConsent,
  exactStandingAmendmentPlan,exactNativeResourcePlan,exactStepBudgetPlan,exactNavigationPurposePlan,workCommissioner=null,workObservation=null,judgmentRespond=null}={}) {
 const api=createJhnConsentHttpHandler({workflow,origin,exactAgentMailAmendmentPlan,exactAgentMailProvisionAmendmentPlan,exactAgentMailDecommissionPlan,exactContinuationAmendmentPlan,requestExactContinuationConsent,exactRepositoryAmendmentPlan,
    exactChatgptTurnAmendmentPlan,exactChatgptOwnedCloseAmendmentPlan,requestExactChatgptTurnConsent,
    exactStandingAmendmentPlan,exactNativeResourcePlan,exactStepBudgetPlan,exactNavigationPurposePlan,workCommissioner,workObservation,judgmentRespond});
 const expectedHost=new URL(origin).host;
 return createServer(async(req,res)=>{
   const response=(status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body));};
   if(req.method==='GET'&&req.url==='/health'&&req.headers.host==='127.0.0.1:'+req.socket.localPort)
     return response(200,{ok:true,service:'cogentia-jhn-consent',...(sourceAtStartup?{source_at_startup:sourceAtStartup}:{})});
   if(!req.url||!req.url.startsWith('/api/cop/principal-consent/')||req.headers.host!==expectedHost){
     return response(404,{ok:false,error:'consent_route_not_found'});
   }
   if(req.method==='POST'&&!enableDecision){return response(403,{ok:false,error:'principal_decision_not_enabled'});}
   if(!['GET','POST'].includes(req.method))return response(405,{ok:false,error:'method_not_allowed'});
   let bytes=0;
   const chunks=[];
   try {
     for await(const chunk of req){bytes+=chunk.length;if(bytes>4096){return response(413,{ok:false,error:'request_too_large'});}chunks.push(chunk);}
     const request=new Request(origin+req.url,{method:req.method,headers:req.headers,
       ...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
     const result=await api(request);
     const data=await result.text();
     res.writeHead(result.status,Object.fromEntries(result.headers));res.end(data);
   } catch {if(!res.headersSent)response(503,{ok:false,error:'consent_server_error'});}
 });
}

// Explicit operator configuration only. The separate source store must
// already exist and have the canonical COP schema; no live work creation at
// service startup. No agent bearer, credential copy or executor in this path.
export function createLocalWorkCommissionRuntime({env=process.env,store,workflow}={}){
 const local=openConfiguredExistingWork(env);
 if(!local)return {commissioner:null,close(){}};
 try{
  const verifyIssuer=createConfiguredStandingIssuerVerifier(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS);
  const commissioner=createWorkCommissionCatalog({rootStore:store,...local,
    ownerInstanceRef:'instance:jhn-consent',verifyIssuer,authenticatePrincipal:workflow.authenticate,
    handler:async()=>{throw Error('consent_service_not_executor')}});
  return {commissioner,close:local.close};
 }catch(e){local.close();throw e}
}

// Only the protected host composition can start this resident.
export function startLocalNativePool({env=process.env,store,adminClient,report=()=>{}}={}){
 if(env.COGENTIA_JHN_NATIVE_POOL_ENABLED!=='1')return {async close(){}};
 const verifyIssuer=createConfiguredStandingIssuerVerifier(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS);
 const fund=createJohnDailyNativePoolIssuer({store,verifyIssuer,vault:createJhnVaultSecretLease({client:adminClient})});
 const tick=createNativePoolResident({fund,report});
 let pending=tick();
 const timer=setInterval(()=>{pending=tick()},300000);
 timer.unref();
 return {async close(){clearInterval(timer);await pending}};
}

async function main(){
 const sourceAtStartup=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')===MCP_CANONICAL_ROOT
   ?observeMcpSources(undefined,undefined,{publishedOnly:true}):null;
 const opts=makeOptions(process.env);
 // Explicitly opening a verified *existing* SQLite file, never a fixture or
 // automatically synthesized authority store on a new path.
 const store=createSqliteCopEventStore(opts.path);
 const adminClient=createSupabaseClient();
 // Explicit getUser(accessToken) still makes a remote Supabase Auth call.
 // No token is installed as this server-side administrative client's session.
 const serviceMandate=createGuideServiceConsent(input=>
   createConfiguredStandingIssuerVerifier(process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS)(input));
 const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient:adminClient,serviceMandate});
 const work=createLocalWorkCommissionRuntime({store,workflow});
 const nativePool=startLocalNativePool({store,adminClient,report:r=>console.log(JSON.stringify({schema:'cogentia.native_pool_resident/v1',...r}))});
 const server=createLocalConsentServer({...opts,workflow,sourceAtStartup,workCommissioner:work.commissioner,
   workObservation:({packet_ref,principal_ref,notebook,identity_ref})=>observeWork({workPath:process.env.COGENTIA_JHN_WORK_COMMISSION_STORE,rootPath:opts.path,continuationsPath:judgmentStorePath(),packet_ref,principal_ref,notebook,identity_ref,limit:12},{lockers:{private:{read:true}}}),
   judgmentRespond:(response,identity)=>respondJudgment({continuationsPath:judgmentStorePath(),registryRoot:judgmentRegistryRoot(),
      principal_ref:identity.principal_ref,identity_ref:identity.principal_ref,response},
     {principal_ref:identity.principal_ref,judgment_identity_ref:identity.principal_ref,lockers:{private:{write:true}}}),
   exactContinuationAmendmentPlan:()=>johnContinuationMandatePlan({store}),
   exactRepositoryAmendmentPlan:()=>johnRepositoryMandatePlan({store}),
   exactStandingAmendmentPlan:()=>johnStandingMandatePlan({store}),
   exactNavigationPurposePlan:(source=store)=>{
     try{
       const verifyIssuer=createConfiguredStandingIssuerVerifier(process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS);
       return johnNavigationPurposePlan({store:source,verifyIssuer});
     }catch{return {ok:false,error:'navigation_purpose_plan_unavailable'}}
   },
   exactStepBudgetPlan:(maxSteps,source=store)=>{
     try{
       const verifyIssuer=createConfiguredStandingIssuerVerifier(process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS);
       const plan=johnStepBudgetPlan({store:source,verifyIssuer,maxSteps});
       if(!plan.ok||plan.already_applied)return plan;
       const path=process.env.COGENTIA_JHN_WORK_COMMISSION_STORE;
       if(path!=='/var/lib/cogentia/cop/work-fracta2-v1.sqlite')return {ok:false,error:'canonical_work_preflight_unavailable'};
       const opened=openExistingJohnCopStore(path);
       if(!opened.ok)return {ok:false,error:'canonical_work_preflight_unavailable'};
       try{return stepBudgetAmendmentWorkClear({rootStore:source,workStore:opened.store,version:plan.previous_version})?plan:
         {ok:false,error:'pinned_work_requires_reconciliation'};}
       finally{opened.close();}
     }catch{return {ok:false,error:'step_budget_plan_unavailable'}}
   },
   exactNativeResourcePlan:(options={})=>{
     try{
       const verifyIssuer=createConfiguredStandingIssuerVerifier(process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS);
       const plan=johnNativeResourcePlan({store,verifyIssuer,...options});
       if(!plan.ok||plan.already_authorized_in_scope)return plan;
       const path=process.env.COGENTIA_JHN_WORK_COMMISSION_STORE;
       if(path!=='/var/lib/cogentia/cop/work-fracta2-v1.sqlite')
         return {ok:false,error:'canonical_work_preflight_unavailable'};
       const opened=openExistingJohnCopStore(path);
       if(!opened.ok)return {ok:false,error:'canonical_work_preflight_unavailable'};
       try{return nativeResourceAmendmentWorkClear(opened.store,plan.previous_version)?plan:
         {ok:false,error:'pinned_work_requires_reconciliation'};}
       finally{opened.close();}
     }catch{return {ok:false,error:'native_resource_plan_unavailable'}}
   },
   exactChatgptTurnAmendmentPlan:()=>johnChatgptTurnMandatePlan({store}),
   exactChatgptOwnedCloseAmendmentPlan:()=>johnChatgptOwnedCloseMandatePlan({store}),
   requestExactChatgptTurnConsent:()=>{
     const plan=johnChatgptTurnMandatePlan({store});
     if(!plan.ok||!plan.requires_owner_consent)return plan;
     const result=workflow.request({mandate:plan.mandate,ttl_ms:CONSENT_LINK_TTL_MS});
     return result.ok?result:{ok:false,error:result.error};
   },
   requestExactContinuationConsent:()=>requestContinuationConsent(store),
   ...(opts.enableAgentMailApply?{exactAgentMailAmendmentPlan:()=>agentMailMandatePlan(store),
    exactAgentMailProvisionAmendmentPlan:()=>agentMailMandatePlan(store,{provision:true}),
    exactAgentMailDecommissionPlan:options=>agentMailDecommissionPlan(store,options)}:{})
 });
 server.requestTimeout=10000;
 server.headersTimeout=12000;
 server.listen(opts.port,'127.0.0.1',()=>{
   console.log(JSON.stringify({schema:'cogentia.jhn_consent_listener.v1',listening:'loopback',port:opts.port,
     decisions_enabled:opts.enableDecision,agent_mail_exact_apply_enabled:opts.enableAgentMailApply,
     origin:opts.origin,issuer_routes_exposed:false}));
 });
 for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(async()=>{await nativePool.close();work.close();store.close();process.exit(0)}));
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
  main().catch(error=>{console.error('JHN consent server unavailable:',error.message.replace(/[^a-zA-Z0-9_ .:-]/g,''));process.exitCode=1;});
}
