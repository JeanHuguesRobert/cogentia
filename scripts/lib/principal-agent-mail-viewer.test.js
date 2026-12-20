import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {createAgentMailIssuerLineageVerifier} from './agent-mail-issuer-lineage.js';
import {CHILD_PROOF,prepareJohnChildMandate,issueVerifiedJohnChild,createJohnDelegatedIssuerVerifier} from './john-child-mandate.js';
import {createPrincipalAgentMailViewer} from './principal-agent-mail-viewer.js';

test('only the authenticated Principal can read verified inboxes, with attributed budget receipts',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
  const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
  const now=new Date(),date=n=>new Date(+now+n*86400000).toISOString();
  const root={kind:ROOT_MANDATE_KIND,mandate_id:'mandate:jhn:john-root',version:'v1',
   principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:date(-2),valid_until:date(2),
   scope:{allowed_actions:['agent.mail.receive','agent.mail.send'],forbidden_actions:[...RESERVED_ACTIONS]},
   max_delegation_depth:1,budget_limits:{max_steps:8}};
  const signed=p=>({proposal_hash:proposalHash(p),issuer_fingerprint:publicKeyFingerprint(pem),
   signature_base64:sign(null,canonicalProposalBytes(p),key.privateKey).toString('base64')});
  assert.equal(issueVerifiedJohnRoot({store,proposal:root,now,trustedPublicKeyPem:pem,
   approval:{kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',payload_hash:proposalHash(root),
    key_fingerprint:publicKeyFingerprint(pem),signature_base64:signed(root).signature_base64}}).ok,true);
  const rootIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem});
  const args={store,verifyIssuer:rootIssuer,now,trustedPublicKeyPem:pem};
  const proposal=prepareJohnChildMandate({...args,mandate_id:'mandate:jhn:worker-mail-304',
   logical_agent_ref:'agent:jhn.subagent:worker',capabilities:['agent.mail.receive'],max_steps:1,
   valid_from:date(-1),valid_until:date(1),enrollment:{profile_ref:'profile:john-worker'}}).proposal;
  assert.ok(proposal);
  assert.equal(issueVerifiedJohnChild({...args,proposal,proof:{kind:CHILD_PROOF,signature_scheme:'ed25519',...signed(proposal)}}).ok,true);
  const viewer=createPrincipalAgentMailViewer({store,
   verifyIssuer:createAgentMailIssuerLineageVerifier({store,verifyRootIssuer:rootIssuer}),
   verifyChildIssuer:createJohnDelegatedIssuerVerifier({verifyIssuer:rootIssuer,trustedPublicKeyPem:pem}),
   authenticate:async({session})=>({authenticated:session==='owner',principal_ref:'principal:jhn'}),
   isEnrolled:address=>['john-chatgpt@mail.fractavolta.com','john-claude@mail.fractavolta.com'].includes(address),
   isOwnedMailbox:address=>['john-worker@mail.fractavolta.com','john-chatgpt@mail.fractavolta.com','john-claude@mail.fractavolta.com'].includes(address),
   makeMail:({authorize})=>({async receive({agent}){
    const grant=await authorize({capability:'agent.mail.receive',agent});
    await grant.finalize({outcome:'completed'});
    return {ok:true,agent,messages:[]};
   }})});
  await assert.rejects(viewer.list({session:'other'}),/principal_authentication_required/);
  const boxes=await viewer.list({session:'owner'});assert.equal(boxes.length,4);
  assert.ok(boxes.some(b=>b.address==='john-chatgpt@mail.fractavolta.com'));
  await assert.rejects(viewer.receive({session:'owner',address:'john-mistral@mail.fractavolta.com'}),/invalid_mailbox_request/);
  await assert.rejects(viewer.receive({session:'owner',address:'other@example.test'}),/invalid_mailbox_request/);
  for(const box of boxes)assert.equal((await viewer.receive({session:'owner',address:box.address})).ok,true);
  const events=store.listTopic('execution-budget:budget:mandate:jhn:john-root');
  assert.ok(events.some(e=>e.payload?.evidence?.viewer_ref==='principal:jhn'||
   e.payload?.settlement?.evidence?.viewer_ref==='principal:jhn'));
  const all=store.replay();
  assert.ok(JSON.stringify(all).includes('"viewer_ref":"principal:jhn"'));
 }finally{store.close();}
});
