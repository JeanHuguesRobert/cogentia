#!/usr/bin/env node
/** Owner-side preparation / ratification through the existing pinned issuer.
 * No MCP route, no signing key access, no funding operation.
 */
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {canonicalProposalBytes} from '../lib/john-root-mandate.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createJhnCanonicalConsentWorkflow} from '../lib/jhn-canonical-consent-workflow.js';
import {createGuideServiceConsent} from '../lib/guide-service-consent.mjs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {prepareGuideServiceMandate,issueGuideServiceMandate,verifyGuideServiceMandate,GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF} from '../lib/guide-service-mandate.mjs';
const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
function read(path,limit){const b=readFileSync(path);if(b.length>limit)throw Error('input_too_large');return b}
try{
 const [action,file,sig,...extra]=process.argv.slice(2);
 if(extra.length||!['prepare','apply','verify','prepare-synthesis','verify-synthesis','request-synthesis','prepare-civic-synthesis','verify-civic-synthesis','request-civic-synthesis'].includes(action)||(action==='apply'?(!file||!sig):(file||sig)))
  throw Error('usage: guide-service-mandate.mjs prepare|prepare-synthesis|request-synthesis|prepare-civic-synthesis|request-civic-synthesis < dates.json | apply proposal.json proposal.json.sig | verify|verify-synthesis|verify-civic-synthesis');
 if(realpathSync(DB)!==DB||!statSync(DB).isFile())throw Error('canonical_store_identity_mismatch');
 const key=read('/home/ubuntu/.ssh/authorized_keys',1048576).toString().split('\n').find(line=>{
  try{return sshFingerprint(line)===FP}catch{return false}
 });
 if(!key)throw Error('trusted_issuer_key_missing');
 const keys={trustedSshPublicKey:key,expectedSshFingerprint:FP},verifyIssuer=createOfflineJohnIssuerVerifier(keys);
 if(action==='apply'){
  const bytes=read(file,32768),proposal=JSON.parse(bytes.toString());
  if(!bytes.equals(canonicalProposalBytes(proposal)))throw Error('proposal_bytes_not_canonical');
  if([GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF].includes(proposal.mandate_id))throw Error('use_existing_principal_consent_request_synthesis');
  const store=createSqliteCopEventStore(DB,{guardBudgetHistory:true});
  try{const r=issueGuideServiceMandate({store,proposal,signature:read(sig,8192).toString(),verifyIssuer,...keys});
   if(!r.ok)throw Error(r.error);console.log(JSON.stringify(r));
  }finally{store.close()}
 }else{
  const opened=openExistingJohnCopStore(DB);if(!opened.ok)throw Error(opened.error);
  try{
   if(['prepare','prepare-synthesis','request-synthesis','prepare-civic-synthesis','request-civic-synthesis'].includes(action)){
    const dates=JSON.parse(read(0,4096).toString());
    if(Object.keys(dates).sort().join(',')!=='valid_from,valid_until')throw Error('unexpected_request_field');
    const r=prepareGuideServiceMandate({...dates,store:opened.store,verifyIssuer,...(action!=='prepare'?{mandate_ref:action.includes('civic')?CIVIC_SYNTHESIS_REF:GUIDE_SYNTHESIS_REF}:{})});
    if(!r.ok)throw Error(r.error);
    if(action.startsWith('request-')){
     const store=createSqliteCopEventStore(DB,{guardBudgetHistory:true});
     try{
      const workflow=createJhnCanonicalConsentWorkflow({store,serviceMandate:createGuideServiceConsent(verifyIssuer)});
      const requested=workflow.requestService({proposal:r.proposal});
      if(!requested.ok)throw Error(requested.error);
      console.log(JSON.stringify(requested));
     }finally{store.close()}
    }else process.stdout.write(canonicalProposalBytes(r.proposal));
   }else{
    const r=verifyGuideServiceMandate({store:opened.store,verifyIssuer,...keys,...(action.endsWith('synthesis')?{mandate_ref:action.includes('civic')?CIVIC_SYNTHESIS_REF:GUIDE_SYNTHESIS_REF}:{})});
    console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
   }
  }finally{opened.close()}
 }
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
