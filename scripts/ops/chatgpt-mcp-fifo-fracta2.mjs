/** Explicit FIFO module for Fracta2. No startup browser action.
 * A provider permission reference must be configured by the operator only
 * after independent verification. This file does not create that permission.
 */
import {readFileSync,realpathSync} from 'node:fs';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createCanonicalChatgptMcpLifecycle} from '../lib/chatgpt-mcp-lifecycle-cop.mjs';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';

const node='fracta2-hosted';
const db='/var/lib/cogentia/cop/john-root-v1.sqlite';
const root='mandate:jhn:john-root';
const issuer='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const stop=code=>{throw Error(code);};

export async function createMcpBrowserLifecycle({browserInstanceId,env=process.env}={}){
 if(env.COGENTIA_MAGISTRAL_MCP_FIFO_ENABLE!=='1'||browserInstanceId!==node)
   stop('fracta2_fifo_disabled');
 const permitted=String(env.COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS||'')
   .split(',').map(x=>x.trim()).includes('chatgpt:browser');
 if(!permitted||!String(env.COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF||'').trim()||
    env.COGENTIA_CPS_BROWSER_DISPATCH_ENABLED!=='1'||env.COGENTIA_CPS_BROWSER_TAB_ID||
    !env.COGENTIA_MCP_JHN_TOKEN)stop('fracta2_fifo_channel_or_transport_not_configured');
 const key=readFileSync(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS,'utf8').split('\n').find(line=>{
   try{return sshFingerprint(line)===issuer;}catch{return false;}
 });
 if(!key)stop('fracta2_fifo_trusted_issuer_missing');
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedSshPublicKey:key,expectedSshFingerprint:issuer});
 if(realpathSync(db)!==db)stop('fracta2_fifo_canonical_path_changed');
 const existing=openExistingJohnCopStore(db);
 if(!existing.ok)stop(existing.error);
 try{
   const {store}=existing, mandate=resolveMandate(store,root);
   const p=mandate?.scope?.chatgpt_turn_policy;
   if(p?.origin!=='https://chatgpt.com'||p.browser_instance_id!==node||
      p.require_cop_result_receipt!==true||!p.operations?.includes('close_owned_tab')||
      !p.operations?.includes('submit_prompt')||
      verifyIssuer({store,mandate,mandate_ref:root})?.verified!==true||
      evaluateMandate(store,{mandate_ref:root,version_pin:mandate.version,
        expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn',
        capability:'browser.chatgpt.turn'})?.granted!==true)
      stop('fracta2_fifo_owned_close_mandate_not_verified');
 }finally{existing.close();}
 const store=createSqliteCopEventStore(db);
 try{
   const lifecycle=createCanonicalChatgptMcpLifecycle({browserInstanceId,store,verifyIssuer,env});
   return {...lifecycle,dispose:()=>store.close()};
 }catch(error){store.close();throw error;}
}
