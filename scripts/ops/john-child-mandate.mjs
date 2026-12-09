#!/usr/bin/env node
/** First-depth portable delegation, using the existing Principal SSH key.
 * prepare reads the exact canonical root and writes only proposal bytes to
 * stdout. apply requires an actual external signature over those bytes.
 * No signing key access, no implicit budget grant, no remote dispatch.
 */
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {canonicalProposalBytes,proposalHash} from '../lib/john-root-mandate.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {prepareJohnChildMandate,issueVerifiedJohnChild,CHILD_PROOF} from '../lib/john-child-mandate.js';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
function readBounded(path,limit){
 const b=readFileSync(path);if(b.length>limit)throw Error('input_too_large');return b;
}
try{
 const [action,file,sig,...extra]=process.argv.slice(2);
 if(extra.length||!['prepare','apply'].includes(action)||
    (action==='prepare'&&(file||sig))||(action==='apply'&&(!file||!sig)))
   throw Error('usage: john-child-mandate.mjs prepare < request.json | apply proposal.json proposal.json.sig');
 const db=process.env.COGENTIA_JHN_CANONICAL_STORE_PATH||DB;
 if(realpathSync(db)!==DB||!statSync(db).isFile())throw Error('canonical_store_identity_mismatch');
 const keyFile=process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||'/home/ubuntu/.ssh/authorized_keys';
 const key=readBounded(keyFile,1024*1024).toString().split('\n').find(line=>{
   try{return sshFingerprint(line)===FP}catch{return false}
 });
 if(!key)throw Error('trusted_issuer_key_missing');
 const keys={trustedSshPublicKey:key,expectedSshFingerprint:FP};
 const verifyIssuer=createOfflineJohnIssuerVerifier(keys);
 if(action==='prepare'){
  const request=JSON.parse(readBounded(0,16384).toString());
  const fields=['mandate_id','logical_agent_ref','capabilities','routes','max_steps','valid_from','valid_until','enrollment'];
  if(Object.keys(request).some(k=>!fields.includes(k)))throw Error('unexpected_request_field');
  const opened=openExistingJohnCopStore(db);
  if(!opened.ok)throw Error(opened.error);
  try{
   const plan=prepareJohnChildMandate({...request,store:opened.store,verifyIssuer});
   if(!plan.ok)throw Error(plan.error);
   process.stdout.write(canonicalProposalBytes(plan.proposal));
  }finally{opened.close()}
 }else{
  const bytes=readBounded(file,32768),proposal=JSON.parse(bytes.toString());
  if(!bytes.equals(canonicalProposalBytes(proposal)))throw Error('proposal_bytes_not_canonical');
  const proof={kind:CHILD_PROOF,proposal_hash:proposalHash(proposal),issuer_fingerprint:FP,
    signature_scheme:'sshsig',signature:readBounded(sig,8192).toString()};
  // The actual independently signed proposal is verified before any
  // normative append inside issueVerifiedJohnChild.
  const store=createSqliteCopEventStore(db);
  try{
   const r=issueVerifiedJohnChild({store,proposal,proof,verifyIssuer,...keys});
   if(!r.ok)throw Error(r.error);
   process.stdout.write(JSON.stringify({ok:true,duplicate:r.duplicate,mandate_ref:r.mandate_ref,
    version:r.version,budget_funded:false,proposal_hash:proposalHash(proposal)})+'\n');
  }finally{store.close()}
 }
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
