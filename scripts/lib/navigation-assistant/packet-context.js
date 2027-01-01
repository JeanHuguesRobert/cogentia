/** Read the authoritative CPS checkpoint at the existing conversation entry.
 * The cell is a routing hint, not a claim, commission or grant. */
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {parseIssueRef} from '../cps-work-control.js';

const commandArgs=args=>[fileURLToPath(new URL('../../cogentia.js',import.meta.url)),'packet',...args,'--json'];
const commandOptions={encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024};
function packetCommand(args){return JSON.parse(execFileSync(process.execPath,commandArgs(args),commandOptions));}
const execAsync=promisify(execFile);
async function packetCommandAsync(args){const {stdout}=await execAsync(process.execPath,commandArgs(args),commandOptions);return JSON.parse(stdout);}

const resume=ref=>packetCommand(['resume',ref]);
const discover=text=>packetCommand(['relate','--text',text,'--all','--issues-only','--limit','8']);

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

// The current handler supplies its own Judgment. No lexical score silently
// changes a binding; a selected packet need not be the previous cell's owner.
// Works for unbound handlers too, without needing a browser or another model.
export function resolveRequestPacketContext({memory,request,selectedRef}={},
 {resumePacket=resume,discoverPackets=discover}={}){
 const previous_work_ref=memory?.value?.work_ref??null;
 if(selectedRef!==undefined&&selectedRef!==null){
  const packet_context=resolveBoundPacketContext({value:{work_ref:selectedRef}},{resumePacket});
  return {packet_context,packet_routing:{status:packet_context.status==='checkpoint_found'||packet_context.status==='no_checkpoint'?'selected_resumed':'selection_unavailable',
   previous_work_ref,selected_work_ref:packet_context.work_ref??null,selection_source:'handler',binding_changed:false}};
 }
 const packet_context=resolveBoundPacketContext(memory,{resumePacket});
 if(request===undefined||request===null)return {packet_context};
 if(typeof request!=='string'||!request.trim()||request.length>12000)throw Error('request_context_invalid');
 try{
  const report=discoverPackets(request);
  if(report?.protocol!=='cogentia.packet_relation_proposal.v1'||report.read_only!==true||!Array.isArray(report.candidates))throw Error('discovery_unconfirmed');
  return {packet_context,packet_routing:{status:report.candidates.length?'judgment_needed':'no_candidate',
   previous_work_ref,discovery:report,binding_changed:false}};
 }catch{return {packet_context,packet_routing:{status:'discovery_unavailable',previous_work_ref,binding_changed:false}};}
}

// Resident entry uses asynchronous reads of the same CLI and projections.
// This neither changes a binding nor introduces another journal/provider.
export async function resolveRequestPacketContextAsync({memory,request,selectedRef}={},
 {run=packetCommandAsync}={}){
 const args={memory,request,selectedRef};
 const ref=selectedRef??memory?.value?.work_ref;
 let resumed,discovered;
 const reads=[];
 if(ref){
  try{const target=parseIssueRef(ref).url;reads.push(Promise.resolve().then(()=>run(['resume',target])).then(r=>{resumed=r},()=>{}));}catch{}
 }
 if(selectedRef==null&&typeof request==='string'&&request.trim()&&request.length<=12000){
  reads.push(Promise.resolve().then(()=>run(['relate','--text',request,'--all','--issues-only','--limit','8'])).then(r=>{discovered=r},()=>{}));
 }
 await Promise.all(reads);
 return resolveRequestPacketContext(args,{resumePacket:()=>resumed,discoverPackets:()=>discovered});
}
