/** Deployment composition. Separate trusted caller and resident roles.
 * No provisioner, public signer, or authority issuance in this module.
 */
import {readFileSync,openSync,fstatSync,closeSync,constants,realpathSync,statSync} from 'node:fs';
import {createGuideSynthesisClient} from './guide-synthesis-client.mjs';
import {createGuideResidentResolver} from './guide-synthesis-resident.mjs';
import {verifyGuideServiceMandate,GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF} from './guide-service-mandate.mjs';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {sshFingerprint} from './john-sshsig-approval.js';
import {openExistingJohnCopStore} from './john-cop-existing-store.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';

export const GUIDE_TRANSPORT_FILE='/srv/cogentia/secrets/guide-synthesis-transport.key';
const STORE='/var/lib/cogentia/cop/john-root-v1.sqlite';
const ISSUER_FILE='/home/ubuntu/.ssh/authorized_keys';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';

// Same host, a dedicated deployment-local credential, no secret in Git,
// environment variables, command line, HTTP response or health.
export function readGuideTransportKey(file=GUIDE_TRANSPORT_FILE){
 const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const s=fstatSync(fd);
  if(!s.isFile()||s.nlink!==1||(s.mode&0o777)!==0o600||
     s.uid!==process.getuid()||s.size!==32)throw Error('guide_transport_key_custody_invalid');
  return readFileSync(fd);
 }finally{closeSync(fd);}
}

export function createConfiguredGuideSynthesisClient(env=process.env,mandateRef=GUIDE_SYNTHESIS_REF){
 // A situated civic activation need not change the legacy provider selection
 // for the other Guides. Preserve the existing global mode for deployments
 // that deliberately selected it, including an explicit civic override.
 const provider=mandateRef===CIVIC_SYNTHESIS_REF
  ?env.COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER??env.COGENTIA_GUIDE_SYNTHESIS_PROVIDER
  :env.COGENTIA_FRACTAVOLTA_GUIDE_SYNTHESIS_PROVIDER??env.COGENTIA_GUIDE_SYNTHESIS_PROVIDER;
 if(String(provider||'').trim().toLowerCase()!=='cloudflare_resident')return null;
 return createGuideSynthesisClient({baseUrl:env.COGENTIA_GUIDE_MAGISTRAL_URL,
  apiKey:env.COGENTIA_GUIDE_MAGISTRAL_API_KEY||env.MAGISTRAL_API_KEY,
  transportKey:readGuideTransportKey(env.COGENTIA_GUIDE_TRANSPORT_KEY_FILE||GUIDE_TRANSPORT_FILE),mandateRef});
}

function pinnedIssuer(){
 const key=readFileSync(ISSUER_FILE,'utf8').split('\n').find(line=>{
  try{return sshFingerprint(line)===FP}catch{return false;}
 });
 if(!key)throw Error('guide_issuer_unavailable');
 return {trustedSshPublicKey:key,expectedSshFingerprint:FP};
}
export function createConfiguredGuideResident(){
 const transportKey=readGuideTransportKey();
 if(realpathSync(STORE)!==STORE||!statSync(STORE).isFile())throw Error('guide_canonical_store_untrusted');
 const keys=pinnedIssuer(),verifyIssuer=createOfflineJohnIssuerVerifier(keys);
 const opened=openExistingJohnCopStore(STORE);
 if(!opened.ok)throw Error('guide_canonical_store_unavailable');
 try{
  if(![GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF].some(mandate_ref=>verifyGuideServiceMandate({store:opened.store,verifyIssuer,...keys,mandate_ref}).ok))
   throw Error('guide_synthesis_authority_unverified');
 }finally{opened.close();}
 const store=createSqliteCopEventStore(STORE,{guardBudgetHistory:true});
 try{
  const verify=()=>[GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF].some(mandate_ref=>verifyGuideServiceMandate({store,verifyIssuer,...keys,mandate_ref}).ok);
  // Refuse to start a native production binding without signed authority.
  if(!verify())throw Error('guide_synthesis_authority_unverified');
  const getVault=async()=>{
   const {createSupabaseClient}=await import('../../../inseme/apps/platform/scripts/lib/config.js');
   const {createJhnVaultSecretLease}=await import('../../../inseme/apps/platform/scripts/lib/vault-secret-lease.js');
   return createJhnVaultSecretLease({client:createSupabaseClient()});
  };
  return {resolveNativeOperation:createGuideResidentResolver({store,verifyIssuer,...keys,transportKey,getVault}),
   close:()=>store.close()};
 }catch(e){store.close();throw e;}
}
