import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {createCorrespondencePrivateEvidenceResolver} from './correspondence-private-evidence.js';
export function makePrivateMailFixture({packet_ref='pkt-fixture',plan_hash='sha256:'+'a'.repeat(64),event_condition={source_topic:'source:mail:fixture',event_type:'MailObserved',correlation_id:'proposal:fixture:v1',after_seq:0,review_at:'2026-11-28T12:00:00.000Z'},at='2026-11-27T12:00:00.000Z',body='Oui'}={}){
 const occurrence_id='urn:cogentia:mail-occurrence:reply',sent_id='urn:cogentia:mail-occurrence:proposal',sent_at='2026-11-27T10:00:00.000Z';
 const mailbox='inbox@example.invalid',sender='candidate@example.invalid',sentMessage='<proposal@example.invalid>',receivedMessage='<reply@example.invalid>';
 const sentBytes=Buffer.from('From: '+mailbox+'\r\nTo: '+sender+'\r\nMessage-ID: '+sentMessage+'\r\n\r\nProposition version v1');
 const receivedBytes=Buffer.from('From: '+sender+'\r\nTo: '+mailbox+'\r\nMessage-ID: '+receivedMessage+'\r\nIn-Reply-To: '+sentMessage+'\r\n\r\n'+body);
 const artifact=(raw,id,from,to,message_id,observed_at,direction)=>{
  const digest=createHash('sha256').update(raw).digest('hex');
  return {schema_version:'cogentia.mail-artifact.v1',occurrence_id:id,artifact_type:direction==='inbound'?'email_received':'email_sent',
   direction,artifact_id:'urn:cogentia:mail:sha256:'+digest,header_from:from,mail_from:from,rcpt_to:[to],message_id,observed_at,visibility:'raw_private',
   integrity:{algorithm:'sha256',raw_message_sha256:digest,raw_message_size:raw.length,raw_message_ref:'private-mail-store://sha256/'+digest.slice(0,2)+'/'+digest+'.eml'},
   transport:direction==='inbound'?{stage:'mailbox_stored',status:'stored'}:{stage:'submission_accepted',status:'accepted'},
   ...(direction==='inbound'?{authentication:{dmarc:'pass'}}:{})};
 };
 const bundle={sent:artifact(sentBytes,sent_id,mailbox,sender,sentMessage,sent_at,'outbound'),sentBytes,
  received:artifact(receivedBytes,occurrence_id,sender,mailbox,receivedMessage,at,'inbound'),receivedBytes,
  proposal:{packet_ref,received_occurrence_id:occurrence_id,sent_occurrence_id:sent_id,proposal_ref:'proposal:fixture',version:'v1',plan_hash,event_condition,sent_at,expected_sender:sender,expected_mailbox:mailbox},
  source_receipt_ref:'priv:source-receipt',proof_ref:'priv:proof',transport_ref:'priv:transport'};
 const scope={packet_ref,occurrence_id};
 // Fixture-only trusted receipt, committed before any mutations below. The
 // production verifier must resolve an independently admitted source receipt.
 const commitment=hashPayload({scope,proposal:bundle.proposal,sent:bundle.sent,received:bundle.received,source_receipt_ref:bundle.source_receipt_ref,transport_ref:bundle.transport_ref,proof_ref:bundle.proof_ref});
 let reads=0;
 const resolve=createCorrespondencePrivateEvidenceResolver({authorizeRead:async s=>hashPayload(s)===hashPayload(scope),
  readPrivateBundle:async()=>{reads++;return bundle},verifySourceBinding:async x=>({verified:x.commitment===commitment,commitment,source_receipt_ref:'priv:source-receipt'})});
 return {bundle,scope,resolve,reads:()=>reads};
}
