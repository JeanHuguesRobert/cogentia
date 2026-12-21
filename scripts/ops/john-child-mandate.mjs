#!/usr/bin/env node
/** First-depth portable delegation, using the existing Principal trust anchor.
 * prepare / prepare-issuer read the exact canonical root and output only
 * canonical bytes. apply / apply-delegated verify external signatures.
 * issue-local uses an explicitly provisioned John key after verifying an
 * independently signed binding. No Principal key, budget grant or remote dispatch.
 */
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {canonicalProposalBytes,proposalHash} from '../lib/john-root-mandate.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {prepareJohnChildMandate,prepareJohnIssuerBinding,inspectJohnIssuerBinding,issueVerifiedJohnChild,CHILD_PROOF,DELEGATED_CHILD_PROOF,ISSUER_BINDING_PROOF} from '../lib/john-child-mandate.js';
import {createLocalJohnChildIssuer} from '../lib/john-local-delegation-signer.js';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
function readBounded(path,limit){
 const b=readFileSync(path);if(b.length>limit)throw Error('input_too_large');return b;
}
try{
 const [action,file,sig,bindingSig,...extra]=process.argv.slice(2);
 const preparing=['prepare','prepare-issuer'].includes(action);
 if(extra.length||(!preparing&&!['apply','apply-delegated','verify-issuer','issue-local'].includes(action))||
    (preparing&&(file||sig||bindingSig))||(!preparing&&(!file||!sig))||
    (action==='issue-local'?!bindingSig:!!bindingSig))
   throw Error('usage: john-child-mandate.mjs prepare|prepare-issuer < request.json | verify-issuer binding.json binding.json.sig | apply proposal.json proposal.json.sig | apply-delegated proposal.json proof.json | issue-local proposal.json binding.json binding.json.sig');
 const db=process.env.COGENTIA_JHN_CANONICAL_STORE_PATH||DB;
 if(realpathSync(db)!==DB||!statSync(db).isFile())throw Error('canonical_store_identity_mismatch');
 const keyFile=process.env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||'/home/ubuntu/.ssh/authorized_keys';
 const key=readBounded(keyFile,1024*1024).toString().split('\n').find(line=>{
   try{return sshFingerprint(line)===FP}catch{return false}
 });
 if(!key)throw Error('trusted_issuer_key_missing');
 const keys={trustedSshPublicKey:key,expectedSshFingerprint:FP};
 const verifyIssuer=createOfflineJohnIssuerVerifier(keys);
 if(preparing){
  const request=JSON.parse(readBounded(0,16384).toString());
  const fields=action==='prepare-issuer'?['public_key_pem','valid_from','valid_until']:
   ['mandate_id','logical_agent_ref','capabilities','routes','max_steps','valid_from','valid_until','enrollment'];
  if(Object.keys(request).some(k=>!fields.includes(k)))throw Error('unexpected_request_field');
  const opened=openExistingJohnCopStore(db);
  if(!opened.ok)throw Error(opened.error);
  try{
   const plan=(action==='prepare-issuer'?prepareJohnIssuerBinding:prepareJohnChildMandate)(
    {...request,store:opened.store,verifyIssuer});
   if(!plan.ok)throw Error(plan.error);
   process.stdout.write(canonicalProposalBytes(plan.proposal||plan.binding));
  }finally{opened.close()}
 }else if(['verify-issuer','issue-local'].includes(action)){
  const bindingBytes=readBounded(action==='verify-issuer'?file:sig,32768),binding=JSON.parse(bindingBytes.toString());
  if(!bindingBytes.equals(canonicalProposalBytes(binding)))throw Error('binding_bytes_not_canonical');
  const bindingProof={kind:ISSUER_BINDING_PROOF,proposal_hash:proposalHash(binding),issuer_fingerprint:FP,
    signature_scheme:'sshsig',signature:readBounded(action==='verify-issuer'?sig:bindingSig,8192).toString()};
  if(action==='verify-issuer'){
   const opened=openExistingJohnCopStore(db);if(!opened.ok)throw Error(opened.error);
   try{const r=inspectJohnIssuerBinding({store:opened.store,binding,bindingProof,verifyIssuer,...keys});
     if(!r.ok)throw Error(r.error);console.log(JSON.stringify(r));}finally{opened.close()}
  }else{
   const bytes=readBounded(file,32768),proposal=JSON.parse(bytes.toString());
   if(!bytes.equals(canonicalProposalBytes(proposal)))throw Error('proposal_bytes_not_canonical');
   const store=createSqliteCopEventStore(db);
   try{const issue=createLocalJohnChildIssuer({store,binding,bindingProof,verifyIssuer,...keys,
     keyFile:process.env.COGENTIA_JOHN_DELEGATION_SIGNER_FILE});
     const r=await issue(proposal);if(!r.ok)throw Error(r.error);
     console.log(JSON.stringify({ok:true,duplicate:r.duplicate,mandate_ref:r.mandate_ref,version:r.version,
       budget_funded:false,proposal_hash:proposalHash(proposal)}));
   }finally{store.close()}
  }
 }else{
  const bytes=readBounded(file,32768),proposal=JSON.parse(bytes.toString());
  if(!bytes.equals(canonicalProposalBytes(proposal)))throw Error('proposal_bytes_not_canonical');
  const proof=action==='apply-delegated'?JSON.parse(readBounded(sig,32768).toString()):
   {kind:CHILD_PROOF,proposal_hash:proposalHash(proposal),issuer_fingerprint:FP,
    signature_scheme:'sshsig',signature:readBounded(sig,8192).toString()};
  if(action==='apply-delegated'&&proof?.kind!==DELEGATED_CHILD_PROOF)throw Error('delegated_proof_required');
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
