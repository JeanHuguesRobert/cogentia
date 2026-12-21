/** Optional ONA composition of the existing signed John work runtime.
 * Requires independently configured service identity and canonical stores.
 * No grants are minted, no credentials are copied or read from a packet.
 */
import {createMcpStandingMissionRuntime} from './cogentia-mcp-standing-mission-runtime.js';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {resolveCallerAuth,isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';
import {createCommissionedWakeHandler,projectCommissionedWake} from './commissioned-work-calendar.js';

export function createCommissionedWorkCalendarRuntime({env=process.env,node_id}={}){
 if(env.ONA_COMMISSIONED_WORK_WAKE!=='1'&&env.COGENTIA_COMMISSIONED_EVENT_WAKE_ENABLED!=='1')
   return {enabled:false,close:async()=>{}};
 if(env.COGENTIA_MCP_JHN_MUTATE!=='1'||!env.COGENTIA_MCP_JHN_TOKEN?.trim())
   throw Error('commissioned_wake_existing_service_identity_required');
 const standing=createMcpStandingMissionRuntime(env);
 let router;
 try{
   if(!standing.enabled||!standing.work)
     throw Error('commissioned_wake_existing_signed_work_runtime_required');
   const authorizationForWork=async()=>{
     const auth=resolveCallerAuth(env,{view:'public',
       headers:{authorization:'Bearer '+env.COGENTIA_MCP_JHN_TOKEN},
       meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':STANDING_TRANSPORT_LABEL}});
     return isResolvedCallerAuth(auth)&&auth.auth==='jhn'&&auth.allowMutate===true&&
       auth.principal_ref==='principal:jhn'&&auth.actor==='agent:jhn'&&
       auth.mandate_ref===STANDING_TRANSPORT_LABEL?auth:null;
   };
   router=createHostCapabilityRouter({env,
     missionAuthorityResolver:standing.extras.missionAuthorityResolver});
   const invoke=(act,context,auth)=>router.invoke(context.capability,act,{
       auth,trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,
       mandate:auth.mandate_ref,packet_ref:context.packet_ref,target:act.target,provider:act.provider
     });
   const handler=createCommissionedWakeHandler({dispatcher:standing.work,node_id,authorizationForWork,invoke});
   async function drainEventWakes({limit=3}={}){
     if(env.COGENTIA_COMMISSIONED_EVENT_WAKE_ENABLED!=='1')return {ok:true,executed:0,status:'disabled'};
     const auth=await authorizationForWork();
     if(!auth)return {ok:false,executed:0,status:'event_wake_authority_unavailable'};
     const candidates=standing.work.listEventWakes({limit});
     const results=[];
     for(const candidate of candidates){
       const r=await standing.work.wake({packet_ref:candidate.packet_ref,auth,
         invoke:(act,context)=>invoke(act,context,auth)});
       results.push({packet_ref:candidate.packet_ref,ok:r.ok===true,receipt_ref:r.receipt_ref??null,error:r.error??null});
     }
     return {ok:results.every(r=>r.ok),executed:results.filter(r=>r.ok).length,results};
   }
   const listWakes=()=>env.ONA_COMMISSIONED_WORK_WAKE==='1'
     ?standing.work.listTemporalWakes().map(spec=>projectCommissionedWake(standing.work,spec.packet_ref,node_id))
     :[];
   return {enabled:true,handler,listWakes,drainEventWakes,async close(){try{await router.stop()}finally{standing.close()}}};
 }catch(e){standing.close();throw e}
}
