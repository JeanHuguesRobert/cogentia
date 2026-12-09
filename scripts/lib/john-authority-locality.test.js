/** Architecture acceptance: one read-only authority, independent accounting.
 * Synthetic key and temporary SQLite files only. No live authority or grant.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {openExistingJohnCopStore} from './john-cop-existing-store.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {reserveStandingStep,finishStandingStep} from './john-standing-step-accounting.js';
import {STANDING_MANDATE_REF as ref,STANDING_BUDGET_ID as budget_id} from './john-standing-host-policy.js';

test('canonical read-only preflight and independent accounting reuse existing COP contracts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'john-locality-fixture-'));
 const path=join(dir,'authority.sqlite');
 const authority=createSqliteCopEventStore(path),accounting=createSqliteCopEventStore(join(dir,'accounting.sqlite'));
 let reader;
 try{
  const now=new Date('2026-12-09T12:00:00Z');
  const keys=generateKeyPairSync('ed25519'),pem=keys.publicKey.export({type:'spki',format:'pem'});
  const fingerprint=publicKeyFingerprint(pem);
  const proposal={kind:ROOT_MANDATE_KIND,mandate_id:ref,version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['host.process.run'],forbidden_actions:[...RESERVED_ACTIONS]},max_delegation_depth:1,budget_limits:{max_steps:2}};
  assert.equal(issueVerifiedJohnRoot({store:authority,proposal,approval:{kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',payload_hash:proposalHash(proposal),key_fingerprint:fingerprint,signature_base64:sign(null,canonicalProposalBytes(proposal),keys.privateKey).toString('base64')},trustedPublicKeyPem:pem,now}).ok,true);
  // In this fixture, place the issued budget event in the accounting locality.
  // This is test data, not a production migration or independent funding proof.
  const issuedBudget=authority.listTopic('execution-budget:'+budget_id)[0];
  assert.equal(accounting.append(issuedBudget).ok,true);
  reader=openExistingJohnCopStore(path);assert.equal(reader.ok,true);
  const ledger=createEventSourcedExecutionBudgetLedger({store:accounting,budget_id,require_authority_grant:true});
  const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'},{headers:{authorization:'Bearer fixture-only'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':ref}});
  const args={store:reader.store,auth,mandate_ref:ref,version_pin:'v1',capability:'host.process.run',ledger,verifyIssuer:createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now:()=>now}),at_time:now};
  const before=authority.replay();
  const pre=assessJohnCopAuthority(args);assert.equal(pre.preflight_ok,true,JSON.stringify(pre));assert.equal(pre.authorized_to_execute,false);
  const reservation=reserveStandingStep(ledger,{idempotency_key:'fixture'});assert.equal(reservation.ok,true);
  assert.equal(finishStandingStep(ledger,{reservation_id:reservation.reservation.reservation_id,attempted:true,evidence:{outcome:'fixture'}}).ok,true);
  assert.equal(ledger.snapshot().settled.max_steps,1);
  assert.deepEqual(authority.replay(),before);
  // Having a funded ledger does not by itself establish the authority.
  assert.equal(assessJohnCopAuthority({...args,store:accounting}).ok,false);
  assert.equal(assessJohnCopAuthority({...args,verifyIssuer:()=>({verified:false})}).ok,false);
  // The same live read-only authority view sees the owner's control event.
  assert.equal(recordMandateControl(authority,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture only'}).ok,true);
  const after=assessJohnCopAuthority(args);assert.equal(after.error,'mandate_inactive');assert.equal(after.reservation,null);
  assert.equal(ledger.snapshot().available.max_steps,1);
 }finally{reader?.close?.();accounting.close();authority.close();rmSync(dir,{recursive:true,force:true})}
});
