// #194/#297: bounded, source-owned proof resolution. No mailbox access or
// registry implementation here. The host supplies its existing scoped source
// reader and independent proof verifier. A message's own Authentication-Results
// header is never an authentication verdict.
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {validWorkEventCondition} from './work-commissioning-contract.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9:._-]{1,255}$/.test(v);
const priv=v=>ref(v)&&v.startsWith('priv:');
const instant=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const mailbox=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(v);
const msgid=v=>typeof v==='string'&&v.length<=254&&/^<[^<>\s@]+@[^<>\s@]+>$/.test(v);
const requireProof=(ok,code)=>{if(!ok)throw Error(code)};
const MAX_BYTES=8*1024*1024;
// Deliberately narrow envelope subset: plain addr-spec and one Message-ID.
// Unsupported/ambiguous headers are routed to review, not guessed. MIME body
// parsing belongs to the later Judgment source adapter.
export function parseCorrespondenceHeaders(raw){
 requireProof(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=MAX_BYTES,'invalid_message_bytes');
 const end=raw.indexOf('\r\n\r\n');
 requireProof(end>0&&end<=32768,'unsupported_header_block');
 const text=raw.subarray(0,end).toString('latin1');
 requireProof(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)&&!/(?:^|[^\r])\n|\r(?!\n)/.test(text),'invalid_header_line');
 const headers=new Map();
 let field=null;
 for(const line of text.split('\r\n')){
  if(/^[ \t]/.test(line)){
   requireProof(field!==null,'invalid_header_fold');
   const values=headers.get(field);values[values.length-1]+=' '+line.trim();continue;
  }
  const match=/^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
  requireProof(match,'invalid_header_field');
  field=match[1].toLowerCase();const values=headers.get(field)||[];values.push(match[2].trim());headers.set(field,values);
 }
 const one=(name,optional=false)=>{
  const values=headers.get(name)||[];
  requireProof(values.length===1||optional&&values.length===0,'ambiguous_'+name);
  return values[0]?.trim()??null;
 };
 const from=one('from'),to=one('to'),message_id=one('message-id'),reply_to=one('in-reply-to',true);
 requireProof(mailbox(from)&&mailbox(to)&&msgid(message_id)&&(!reply_to||msgid(reply_to)),'unsupported_address_or_message_id');
 return {from,to,message_id,reply_to};
}
function checkArtifact(a,raw,type,direction){
 requireProof(a?.schema_version==='cogentia.mail-artifact.v1'&&a.artifact_type===type&&a.direction===direction&&
   ref(a.occurrence_id)&&a.occurrence_id.startsWith('urn:cogentia:mail-occurrence:')&&
   ['raw_private','private','restricted','do_not_publish'].includes(a.visibility)&&instant(a.observed_at)&&
   Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=MAX_BYTES,'invalid_mail_artifact');
 const digest=sha(raw);
 requireProof(a.integrity?.algorithm==='sha256'&&a.integrity.raw_message_sha256===digest&&
   a.artifact_id==='urn:cogentia:mail:sha256:'+digest&&a.integrity.raw_message_size===raw.length&&
   a.integrity.raw_message_ref==='private-mail-store://sha256/'+digest.slice(0,2)+'/'+digest+'.eml','mail_artifact_integrity_mismatch');
 const parsed=parseCorrespondenceHeaders(raw);
 requireProof(a.header_from===parsed.from&&a.message_id===parsed.message_id&&Array.isArray(a.rcpt_to)&&
   a.rcpt_to.length===1&&a.rcpt_to[0]===parsed.to,'mail_artifact_header_mismatch');
 return parsed;
}
// Source contract: authorizeRead is called BEFORE retrieving a bundle. The
// verifier independently checks the exact binding against a trusted source
// receipt / issued proposal, not a boolean stored in a message or its artifact.
// It returns the verified commitment, not a new mandate.
export function createCorrespondencePrivateEvidenceResolver({authorizeRead,readPrivateBundle,verifySourceBinding}={}){
 if([authorizeRead,readPrivateBundle,verifySourceBinding].some(x=>typeof x!=='function'))
  throw Error('trusted_private_source_dependencies_required');
 return async function resolve({packet_ref,occurrence_id}={}){
  requireProof(ref(packet_ref)&&packet_ref.startsWith('pkt-')&&ref(occurrence_id)&&
    occurrence_id.startsWith('urn:cogentia:mail-occurrence:'),'invalid_evidence_locator');
  const scope={packet_ref,occurrence_id};
  requireProof(await authorizeRead(scope)===true,'private_source_read_denied');
  const source=await readPrivateBundle(scope);
  // Detach bounded bytes and metadata before awaiting independent verification.
  requireProof(Buffer.isBuffer(source?.sentBytes)&&source.sentBytes.length<=MAX_BYTES&&
    Buffer.isBuffer(source?.receivedBytes)&&source.receivedBytes.length<=MAX_BYTES,'invalid_message_bytes');
  const b={...structuredClone({...source,sentBytes:null,receivedBytes:null}),
    sentBytes:Buffer.from(source.sentBytes),receivedBytes:Buffer.from(source.receivedBytes)};
  const {received,receivedBytes,sent,sentBytes,proposal:p,source_receipt_ref,transport_ref,proof_ref}=b??{};
  requireProof(priv(source_receipt_ref)&&priv(transport_ref)&&priv(proof_ref)&&p&&p.packet_ref===packet_ref&&
    p.received_occurrence_id===occurrence_id&&p.sent_occurrence_id===sent?.occurrence_id&&
    ref(p.proposal_ref)&&ref(p.version)&&/^sha256:[a-f0-9]{64}$/.test(p.plan_hash||'')&&
    validWorkEventCondition(p.event_condition)&&p.event_condition.event_type==='MailObserved'&&
    instant(p.sent_at)&&mailbox(p.expected_sender)&&mailbox(p.expected_mailbox),'invalid_proposal_binding');
  requireProof(received?.occurrence_id===occurrence_id,'received_occurrence_mismatch');
  const out=checkArtifact(sent,sentBytes,'email_sent','outbound');
  const incoming=checkArtifact(received,receivedBytes,'email_received','inbound');
  requireProof(['submission_accepted','remote_accepted'].includes(sent.transport?.stage)&&
    ['accepted','sent','delivered'].includes(sent.transport?.status)&&p.sent_at===sent.observed_at&&
    received.transport?.stage==='mailbox_stored'&&received.transport?.status==='stored'&&
    received.authentication?.dmarc==='pass'&&out.from===p.expected_mailbox&&out.to===p.expected_sender&&
    incoming.from===p.expected_sender&&incoming.to===p.expected_mailbox&&
    incoming.reply_to===out.message_id&&incoming.message_id!==out.message_id&&
    Date.parse(received.observed_at)>=Date.parse(p.sent_at)&&Date.parse(received.observed_at)<Date.parse(p.event_condition.review_at),
    'unverified_correspondence');
  // All source facts and exact sent/received byte commitments must be bound
  // by the independently verified receipt, including proposal version.
  const binding={scope,proposal:p,sent,received,source_receipt_ref,transport_ref,proof_ref};
  const commitment=hashPayload(binding);
  const verdict=await verifySourceBinding({binding:structuredClone(binding),commitment});
  requireProof(verdict?.verified===true&&verdict.commitment===commitment&&
    verdict.source_receipt_ref===source_receipt_ref,'source_binding_unverified');
  return {artifact:received,rawBytes:receivedBytes,replyToMessageId:incoming.reply_to,
    sourceAuthorized:true,originVerified:true,proposal:{packet_ref,proposal_ref:p.proposal_ref,
      version:p.version,event_condition:p.event_condition,plan_hash:p.plan_hash,sent_at:p.sent_at,
      sent_message_id:out.message_id,expected_sender:p.expected_sender,expected_mailbox:p.expected_mailbox,
      private_evidence_ref:proof_ref,transport_ref}};
 };
}
