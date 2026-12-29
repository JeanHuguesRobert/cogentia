/** Existing canonical bounded executor with a fixed, server-owned semantic
 * authority binding. No request may select an alternate authority.
 */
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {executeJohnCanonicalBounded} from './john-cop-bounded-execution.js';
import {NAVIGATION_PURPOSE_REF,NAVIGATION_TECHNICAL_CAPABILITY,classifyNavigationPurpose,navigationPurposeAllowed} from './john-navigation-purpose.mjs';
export async function executeJohnNavigationPurpose({store,auth,request,mandate_ref,version_pin,verifyIssuer,contract,run}={}){
 const fail=error=>({ok:false,executed:false,error});
 if(!isResolvedCallerAuth(auth)||auth.actor!=='agent:jhn'||auth.allowMutate!==true)
   return fail('authenticated_jhn_caller_required');
 if(mandate_ref!=='mandate:jhn:john-root'||contract?.capability?.name!==NAVIGATION_TECHNICAL_CAPABILITY||
    typeof run!=='function'||typeof contract?.validateArguments!=='function'||
    !classifyNavigationPurpose(request?.input?.arguments)||!contract.validateArguments(request.input.arguments))
   return fail('navigation_purpose_arguments_invalid');
 const m=resolveMandate(store,mandate_ref);
 if(!navigationPurposeAllowed(m,request.input.arguments))return fail('capability_out_of_scope');
 // Recheck the exact operation, current version and independent authority
 // immediately before its transport effect, in addition to reservation.
 const capability={...contract.capability,async execute(args){
   if(!navigationPurposeAllowed(resolveMandate(store,mandate_ref),args)||
      hashPayload(args)!==hashPayload(request.input.arguments)||
      !assessJohnCopAuthority({store,auth,mandate_ref,version_pin,verifyIssuer,
        capability:NAVIGATION_PURPOSE_REF,require_budget:false,
        transport_mandate_label:'mandate:chatgpt-corpus-coding'}).preflight_ok)
     throw Object.assign(Error('Navigation purpose authority changed'),{code:'BROWSER_NAVIGATION_AUTHORITY_CHANGED'});
   return contract.capability.execute(args);
 }};
 return executeJohnCanonicalBounded({store,auth,request,capability:NAVIGATION_TECHNICAL_CAPABILITY,
   authorityCapability:NAVIGATION_PURPOSE_REF,mandate_ref,version_pin,verifyIssuer,
   validateArguments:args=>!!classifyNavigationPurpose(args)&&contract.validateArguments(args),
   run:admission=>run(admission,capability)});
}
