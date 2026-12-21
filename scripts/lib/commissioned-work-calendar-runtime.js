/** Optional ONA composition of the existing signed John work runtime.
 * Requires independently configured service identity and canonical stores.
 * No grants are minted, no credentials are copied or read from a packet.
 */
import {openSync,closeSync,fstatSync,readFileSync,constants} from 'node:fs';
import {isAbsolute} from 'node:path';
import {parseEnv} from 'node:util';
import {createMcpStandingMissionRuntime} from './cogentia-mcp-standing-mission-runtime.js';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {resolveCallerAuth,isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';
import {createCommissionedWakeHandler,projectCommissionedWake} from './commissioned-work-calendar.js';

/** Explicit host-owner configuration may reference the existing JHN service
 * identity file. Read only the two auth fields into a private object; never
 * import its other settings, copy the credential, or change process.env.
 * This is transport authentication, not an issuer or a work admission.
 */
export function commissionedWakeIdentity(env=process.env){
 const filename=env.COGENTIA_COMMISSIONED_WAKE_IDENTITY_FILE;
 if(!filename)return {COGENTIA_MCP_JHN_MUTATE:env.COGENTIA_MCP_JHN_MUTATE,
   COGENTIA_MCP_JHN_TOKEN:env.COGENTIA_MCP_JHN_TOKEN};
 let fd;
 try{
   if(!isAbsolute(filename))throw Error('invalid path');
   fd=openSync(filename,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   const st=fstatSync(fd);
   if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>65536)throw Error('invalid file');
   const keys=['COGENTIA_MCP_JHN_MUTATE','COGENTIA_MCP_JHN_TOKEN'];
   const rows=readFileSync(fd,'utf8').split(/\r?\n/);
   const identity={};
   for(const key of keys){
     const lines=rows.filter(line=>line.startsWith(key+'='));
     if(lines.length!==1)throw Error('identity missing or ambiguous');
     identity[key]=parseEnv(lines[0])[key];
   }
   if(identity.COGENTIA_MCP_JHN_MUTATE!=='1'||!identity.COGENTIA_MCP_JHN_TOKEN?.trim())throw Error('identity disabled');
   return identity;
 }catch{throw Error('commissioned_wake_identity_reference_invalid');}
 finally{if(fd!==undefined)closeSync(fd);}
}

export function createCommissionedWorkCalendarRuntime({env=process.env,node_id}={}){
 if(env.ONA_COMMISSIONED_WORK_WAKE!=='1'&&env.COGENTIA_COMMISSIONED_EVENT_WAKE_ENABLED!=='1')
   return {enabled:false,close:async()=>{}};
 const identity=commissionedWakeIdentity(env);
 if(identity.COGENTIA_MCP_JHN_MUTATE!=='1'||!identity.COGENTIA_MCP_JHN_TOKEN?.trim())
   throw Error('commissioned_wake_existing_service_identity_required');
 const standing=createMcpStandingMissionRuntime(env);
 let router;
 try{
   if(!standing.enabled||!standing.work)
     throw Error('commissioned_wake_existing_signed_work_runtime_required');
   const authorizationForWork=async()=>{
     const auth=resolveCallerAuth(identity,{view:'public',
       headers:{authorization:'Bearer '+identity.COGENTIA_MCP_JHN_TOKEN},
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
