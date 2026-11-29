import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorrespondencePrivateEvidenceResolver,parseCorrespondenceHeaders} from './correspondence-private-evidence.js';
import {makePrivateMailFixture} from './correspondence-private-evidence.fixture.js';
test('resolves exact independently committed pair; no access for a different locator',async()=>{
 const f=makePrivateMailFixture();
 await assert.rejects(()=>f.resolve({...f.scope,occurrence_id:'urn:cogentia:mail-occurrence:other'}),/private_source_read_denied/);
 assert.equal(f.reads(),0);
 const e=await f.resolve(f.scope);assert.equal(e.originVerified,true);assert.equal(e.replyToMessageId,'<proposal@example.invalid>');
 assert.equal(e.proposal.version,'v1');assert.equal(e.proposal.private_evidence_ref,'priv:proof');
});
test('rejects altered bytes, version, receipt, sender, dates, original or transport metadata',async()=>{
 for(const mutate of [b=>b.receivedBytes=Buffer.from('altered'),b=>b.sentBytes=Buffer.from('altered'),b=>b.proposal.version='v2',
  b=>b.source_receipt_ref='priv:other',b=>b.received.header_from='other@example.invalid',
  b=>b.received.observed_at='2026-11-28T12:00:00.000Z',b=>b.proposal.expected_mailbox='wrong@example.invalid',
  b=>b.received.authentication.dmarc='fail',b=>b.received.integrity.raw_message_ref='../../secret',b=>b.sent.transport.status='failed',
  b=>b.proposal.sent_occurrence_id='urn:cogentia:mail-occurrence:other',b=>b.proposal.event_condition.correlation_id='other']){
  const f=makePrivateMailFixture();mutate(f.bundle);await assert.rejects(()=>f.resolve(f.scope));
 }
});
test('self-asserted Authentication-Results cannot replace independent source proof',async()=>{
 const f=makePrivateMailFixture();
 const r=createCorrespondencePrivateEvidenceResolver({authorizeRead:async()=>true,readPrivateBundle:async()=>f.bundle,verifySourceBinding:async()=>({verified:true})});
 await assert.rejects(()=>r(f.scope),/source_binding_unverified/);
});
test('header parser fails closed on duplicates, ambiguous addresses, malformed line and multiple reply ids',()=>{
 const basic='From: a@example.invalid\r\nTo: b@example.invalid\r\nMessage-ID: <a@example.invalid>\r\n';
 assert.equal(parseCorrespondenceHeaders(Buffer.from(basic+'In-Reply-To:\r\n <b@example.invalid>\r\n\r\nreply')).reply_to,'<b@example.invalid>');
 for(const h of ['From: other@example.invalid\r\n','In-Reply-To: <a@example.invalid> <b@example.invalid>\r\n','Message-ID: <other@example.invalid>\r\n','Not a header\r\n','In-Reply-To: <b@example.invalid>\n']){
  assert.throws(()=>parseCorrespondenceHeaders(Buffer.from(basic+h+'\r\nreply')));
 }
});

test('verified source commitment binds all artifact metadata, not only the message digest',async()=>{
 for(const change of [
  b=>b.received.authentication={dmarc:'pass',dkim:'pass'},
  b=>b.received.mail_from='other@example.invalid',
  b=>b.proof_ref='priv:other-proof',
  b=>b.transport_ref='priv:other-transport',
  b=>b.proposal.plan_hash='sha256:'+'b'.repeat(64)
 ]){
  const f=makePrivateMailFixture();change(f.bundle);
  await assert.rejects(()=>f.resolve(f.scope),/source_binding_unverified/);
 }
});
test('private source read is scoped before retrieval and verifier outage fails closed',async()=>{
 const f=makePrivateMailFixture();
 let reads=0;
 const denied=createCorrespondencePrivateEvidenceResolver({authorizeRead:async()=>false,
  readPrivateBundle:async()=>{reads++;return f.bundle},verifySourceBinding:async()=>{throw Error('must not verify')}});
 await assert.rejects(()=>denied(f.scope),/private_source_read_denied/);assert.equal(reads,0);
 const outage=createCorrespondencePrivateEvidenceResolver({authorizeRead:async()=>true,
  readPrivateBundle:async()=>f.bundle,verifySourceBinding:async()=>{throw Error('verification unavailable')}});
 await assert.rejects(()=>outage(f.scope),/verification unavailable/);
});
