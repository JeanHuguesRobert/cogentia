/** Read-only protected host composition of the existing standing verifier.
 * No network route, issuer, grant writing or root-store initialization.
 * The root journal must already contain independently authenticated evidence
 * for the current canonical mandate; never import the agent's journal as trust.
 */
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isProtectedFile} from './root-principal-effect-issue.mjs';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {createProtectedStandingIssuerVerifier} from '../lib/john-protected-standing-issuer.js';
const ROOT_STORE='/var/lib/cogentia-super/canonical-authority.sqlite';
const ROOT_KEY='/etc/cogentia-super/principal-issuer.pub';
const PINNED_KEY='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const refuse=reason=>()=>({verified:false,reason,principal_ref:null,mandate_ref:null});
export function createRootStandingAuthorityReader(){
 if(process.geteuid?.()!==0)return refuse('protected_root_context_required');
 if(!isProtectedFile(fileURLToPath(import.meta.url))||!isProtectedFile(ROOT_STORE,{mode:'private'})||!isProtectedFile(ROOT_KEY))return refuse('protected_standing_evidence_unavailable');
 let key;
 try{key=readFileSync(ROOT_KEY,'utf8').trim();if(sshFingerprint(key)!==PINNED_KEY)return refuse('protected_standing_issuer_key_mismatch');}
 catch{return refuse('protected_standing_issuer_key_unavailable');}
 // The normal MCP process cannot select another authority path, key or verifier.
 const readProtectedAuthority=()=>{
  if(!isProtectedFile(ROOT_STORE,{mode:'private'}))return null;
  const opened=openExistingJohnCopStore(ROOT_STORE);
  return opened.ok?{store:opened.store,close:opened.close}:null;
 };
 return createProtectedStandingIssuerVerifier({readProtectedAuthority,
  verifyProtectedCustody:source=>!!source?.store&&isProtectedFile(ROOT_STORE,{mode:'private'}),
  verifyProtectedIssuer:createOfflineJohnIssuerVerifier({trustedSshPublicKey:key,expectedSshFingerprint:PINNED_KEY})});
}
