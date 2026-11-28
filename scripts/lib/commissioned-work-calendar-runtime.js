/** Optional ONA composition of the existing signed John work runtime.
 * Requires independently configured service identity and canonical stores.
 * No grants are minted, no credentials are copied or read from a packet.
 */
import {createMcpStandingMissionRuntime} from './cogentia-mcp-standing-mission-runtime.js';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {resolveCallerAuth,isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';
import {createCommissionedWakeHandler} from './commissioned-work-calendar.js';

export function createCommissionedWorkCalendarRuntime({env=process.env,node_id}={}){
 if(env.ONA_COMMISSIONED_WORK_WAKE!=='1')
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
   const handler=createCommissionedWakeHandler({dispatcher:standing.work,node_id,authorizationForWork,
     invoke:(act,context,auth)=>router.invoke(context.capability,act,{
       auth,trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,
       mandate:auth.mandate_ref,packet_ref:context.packet_ref,target:act.target,provider:act.provider
     })});
   return {enabled:true,handler,async close(){try{await router.stop()}finally{standing.close()}}};
 }catch(e){standing.close();throw e}
}
