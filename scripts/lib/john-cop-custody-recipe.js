/** #285: isolated composition recipe for a COP-owned ordinary management port.
 * Reuses the signed standing resolver and host router. No listener, bootstrap,
 * privileged executor, new grant format, production wiring or generic journal
 * mutation API. The provider factory is a trusted host-side dependency: a
 * production guardian MUST use a separately authenticated ordinary executor,
 * never execute agent-selected commands under its own custody identity.
 */
import {randomUUID} from 'node:crypto';
import {createCanonicalStandingMissionResolver} from './john-standing-mission-authority.js';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {exactKeys} from './commissioned-work-routes.js';

const fields=['command','target','provider','timeout_ms'];
const deny=error=>({ok:false,error});
export function createJohnCopCustodyRecipe({store,verifyIssuer,providerFactory,now}={}){
 if(typeof providerFactory!=='function')throw TypeError('separate_ordinary_executor_required');
 const resolver=createCanonicalStandingMissionResolver({store,verifyIssuer,...(now?{now}:{})});
 const router=createHostCapabilityRouter({
  cacheKey:'cop-custody-recipe:'+randomUUID(),
  missionAuthorityResolver:resolver,
  providerFactory,
 });
 return Object.freeze({
  async invokeOrdinary(request,callerAuth){
   // The transport supplies the independently resolved identity; the request
   // cannot provide a mandate, packet, grant, mode, budget or callback.
   if(!isResolvedCallerAuth(callerAuth)||callerAuth.auth!=='jhn'||
      callerAuth.allowMutate!==true||callerAuth.actor!=='agent:jhn')
    return deny('authenticated_root_agent_required');
   if(!exactKeys(request,fields)||
      typeof request.command!=='string'||!request.command.trim()||request.command.length>32768||
      !Number.isSafeInteger(request.timeout_ms)||request.timeout_ms<1||request.timeout_ms>120000||
      !((request.target==='node:fracta2'&&request.provider==='unix-process')||
        (request.target==='node:i7-thinkpad-jhr'&&request.provider==='windows-ssh')))
    return deny('ordinary_request_invalid');
   try{
    return await router.invoke('host.process.run',{
     command:request.command,timeout_ms:request.timeout_ms,execution_mode:'normal',
    },{
     actor:callerAuth.actor,principal:callerAuth.principal_ref,mandate:callerAuth.mandate_ref,
     trustedCallerAuth:callerAuth,auth:{lockers:{private:{write:true}}},
     target:request.target,provider:request.provider,
    });
   }catch(error){return deny(error?.error_class||'ordinary_management_failed');}
  },
  close:()=>router.stop(),
 });
}
