import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {runStandingConsentCli} from './jhn-standing-consent-cli.js';
test('retired request mode cannot open a store or create consent',async()=>{
 let called=false;
 const r=await runStandingConsentCli({args:['--request'],path:'/nonexistent',verifyIssuer:()=>{called=true;return true}});
 assert.equal(r.ok,false);assert.equal(r.error,'usage: --plan');
 assert.equal(r.challenge_created,false);assert.equal(r.mandate_amended,false);
 assert.equal(called,false);
});
test('review opens only an existing read-only store, and refuses unverified issuer',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'standing-review-'));
 try{
  const path=join(dir,'fixture.sqlite');
  const writer=createSqliteCopEventStore(path);
  const declared=recordMandateDeclaration(writer,{mandate_id:'mandate:jhn:john-root',version:'v14',
   principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',scope:{allowed_actions:['host.process.run']}});
  assert.equal(declared.ok,true);
  const before=writer.replay();writer.close();
  const r=await runStandingConsentCli({args:['--plan'],path,verifyIssuer:store=>{
   assert.equal(store.transaction,undefined);
   assert.deepEqual(store.replay(),before);return false;
  }});
  assert.equal(r.error,'canonical_issuer_unverified');
  const opened=openExistingJohnCopStore(path);
  try{assert.deepEqual(opened.store.replay(),before)}finally{opened.close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
});
