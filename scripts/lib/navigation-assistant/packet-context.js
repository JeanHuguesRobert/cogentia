/** Read the authoritative CPS checkpoint at the existing conversation entry.
 * The cell is a routing hint, not a claim, commission or grant. */
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseIssueRef} from '../cps-work-control.js';

function resume(ref){
 return JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../../cogentia.js',import.meta.url)),
  'packet','resume',ref,'--json'],{encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024}));
}

export function resolveBoundPacketContext(memory,{resumePacket=resume}={}){
 const ref=memory?.value?.work_ref;
 if(!ref)return {status:'unbound'};
 let target;
 try{target=parseIssueRef(ref).url;}catch{return {status:'unsupported_reference',work_ref:ref};}
 try{
  const result=resumePacket(target);
  if(result?.ok!==true||result.packet_ref!==target||result.operation!=='resume')
   return {status:'unavailable',work_ref:target,reason:'resume_unconfirmed'};
  return {status:result.latest_receipt?'checkpoint_found':'no_checkpoint',work_ref:target,
   issue_title:result.issue_title,issue_state:result.issue_state,latest_receipt:result.latest_receipt,
   next_action:result.next_action,blocked_reason:result.blocked_reason,
   source:'packet resume',authority_granted:false,claim_acquired:false};
 }catch{return {status:'unavailable',work_ref:target,reason:'resume_failed'};}
}
