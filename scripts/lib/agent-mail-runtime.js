/** Private Cogentia MCP runtime composition. No new COP issuer or credential copy. */
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {sshFingerprint} from './john-sshsig-approval.js';
import {createJohnDelegatedIssuerVerifier} from './john-child-mandate.js';
import {createMailCollectionRunner,createMailCollectionScheduler,publishCollectedMail,createMailDispatchProducer} from './agent-mail-collection-runtime.js';
import {createMailJoinHandler,createMailJoinScheduler} from './agent-mail-join-scheduler.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createCanonicalAgentMailAuthorizer} from './agent-mail-cop-authority.js';
import {createAgentMailIssuerLineageVerifier} from './agent-mail-issuer-lineage.js';
import {createAgentMailProvisioner} from './agent-mail-provision.mjs';
import {createLocalStalwartCredentialBroker} from './agent-mail-credential-broker.js';
import {createPrincipalAgentMailViewer} from './principal-agent-mail-viewer.js';
import {isJohnOwnedMailbox} from './agent-mail-auth-binding.js';

const FINGERPRINT='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const fail=code=>{throw Object.assign(new Error(code),{error_class:code});};
export function createAgentMailRuntime(env=process.env) {
  if(env.COGENTIA_AGENT_MAIL_RUNTIME!=='1')return {enabled:false,extras:{},close(){}};
  const path=String(env.COGENTIA_JHN_CANONICAL_STORE_PATH||'');
  const keyFile=String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||'');
  if(!path||!keyFile)fail('agent_mail_canonical_authority_unconfigured');
  try {if(realpathSync(path)!=='/var/lib/cogentia/cop/john-root-v1.sqlite'||!statSync(path).isFile())fail('agent_mail_canonical_store_untrusted');}
  catch(error){if(error?.error_class)throw error;fail('agent_mail_canonical_store_unavailable');}
  let trusted;
  try {trusted=readFileSync(keyFile,'utf8').split('\n').find(line=>{
    try{return sshFingerprint(line)===FINGERPRINT;}catch{return false;}
  });}catch{fail('agent_mail_trusted_issuer_key_unavailable');}
  if(!trusted)fail('agent_mail_trusted_issuer_key_unavailable');
  const store=createSqliteCopEventStore(path);
  try {
    const rootIssuer=createOfflineJohnIssuerVerifier({trustedSshPublicKey:trusted,expectedSshFingerprint:FINGERPRINT});
    const issuer=createAgentMailIssuerLineageVerifier({store,verifyRootIssuer:rootIssuer});
    const provision=createAgentMailProvisioner({store,verifyIssuer:rootIssuer});
    const isOwnedMailbox=address=>isJohnOwnedMailbox(address,{store,isEnrolled:provision.enrolled});
    const authorize=createCanonicalAgentMailAuthorizer({store,verifyIssuer:issuer,isOwnedMailbox});
    const credentialBroker=createLocalStalwartCredentialBroker();
    const verifyChildIssuer=createJohnDelegatedIssuerVerifier({verifyIssuer:rootIssuer,
      trustedSshPublicKey:trusted,expectedSshFingerprint:FINGERPRINT});
    const joins=createMailJoinScheduler({store,runJoin:createMailJoinHandler({store,verifyChildIssuer})});
    const collection=createMailCollectionScheduler({store,collect:createMailCollectionRunner({store,verifyChildIssuer,credentialBroker}),
      publish:job=>publishCollectedMail({store,run:job.run,mandate_ref:job.mandate_ref,verifyChildIssuer})});
    return {enabled:true,createViewer:({authenticate})=>createPrincipalAgentMailViewer({store,verifyIssuer:issuer,credentialBroker,authenticate,isEnrolled:provision.enrolled,isOwnedMailbox}),
      extras:{agentMailCredentialBroker:credentialBroker,agentMailAuthorize:authorize,
      agentMailDispatch:createMailDispatchProducer({store,verifyChildIssuer}),
      agentMailProvision:provision,agentMailIsEnrolled:provision.enrolled,agentMailIsOwnedMailbox:isOwnedMailbox},
      start(){joins.start();collection.start()},close(){collection.stop();joins.stop();store.close()}};
  }catch(error){store.close();throw error;}
}
