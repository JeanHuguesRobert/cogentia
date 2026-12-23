import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateControl,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_MANDATE_REF as ref,STANDING_BUDGET_ID as budget_id,STANDING_TRANSPORT_LABEL as transport,STANDING_DIAGNOSTIC_PROFILE} from './john-standing-host-policy.js';
import {createJohnCopCustodyRecipe} from './john-cop-custody-recipe.js';
const run=promisify(execFile);
const now=new Date('2026-12-23T09:00:00Z');
const request={command:'hostname',target:'node:fracta2',provider:'unix-process',timeout_ms:2000};

test('COP owns a fixture journal; restricted client invokes ordinary semantic work without normative access',{timeout:15000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'cop-custody-recipe-'));
 const db=join(dir,'journal.sqlite');
 const store=createSqliteCopEventStore(db);
 let service,child,lines;
 try{
  const keys=generateKeyPairSync('ed25519'),pem=keys.publicKey.export({type:'spki',format:'pem'});
  const proposal={kind:ROOT_MANDATE_KIND,mandate_id:ref,version:'v1',
   principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:['host.process.run'],forbidden_actions:[...RESERVED_ACTIONS],
    standing_operations:[{profile:STANDING_DIAGNOSTIC_PROFILE,capability:'host.process.run',
     target:request.target,provider:request.provider,execution_mode:'normal'}]},
   max_delegation_depth:1,budget_limits:{max_steps:2}};
  assert.equal(issueVerifiedJohnRoot({store,proposal,approval:{
   kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',
   payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pem),
   signature_base64:sign(null,canonicalProposalBytes(proposal),keys.privateKey).toString('base64')},
   trustedPublicKeyPem:pem,now}).ok,true);
  const initialMandate=structuredClone(resolveMandate(store,ref));
  const caller=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'},
   {headers:{authorization:'Bearer fixture-only','x-cogentia-actor':'agent:jhn','x-cogentia-mandate':transport}});
  const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
  let executions=0;
  const config={store,verifyIssuer:createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now:()=>now}),now:()=>now};
  assert.throws(()=>createJohnCopCustodyRecipe(config),/separate_ordinary_executor_required/);
  service=createJohnCopCustodyRecipe({...config,providerFactory:async name=>{
   assert.equal(name,'unix-process');
   return {start:async()=>{},stop:async()=>{},invoke:async(capability,args)=>{
    // Fixture executor: fixed real executable in another process. Never
    // evaluate shell strings or execute a command under an authority identity.
    assert.equal(capability,'host.process.run');assert.equal(args.command,'hostname');
    assert.equal(args.execution_mode,'normal');executions++;
    const result=await run('hostname',[],{timeout:2000,env:{PATH:'/usr/bin:/bin'}});
    return {ok:true,stdout:result.stdout,stderr:result.stderr,exit_code:0,upstream_tool:'fixture-external-process'};
   }};
  }});
  assert.equal(service.append,undefined);assert.equal(service.store,undefined);
  assert.equal((await service.invokeOrdinary(request,{...caller})).ok,false);
  for(const extra of [{execution_mode:'super'},{mandate:'fake'},{authorization:{}},{packet_ref:'fake'},{budget_id:'fake'}])
   assert.equal((await service.invokeOrdinary({...request,...extra},caller)).ok,false);
  assert.equal(ledger.snapshot().reserved.max_steps,0);assert.equal(executions,0);
  // A real, restricted client process receives only a semantic interface.
  // Node's permission model is a fixture boundary, NOT Unix custody proof.
  const source=`
   import fs from 'node:fs';
   import readline from 'node:readline';
   import assert from 'node:assert/strict';
   let blocked=false;
   try{const fd=fs.openSync(process.argv[1],'r+');fs.closeSync(fd)}
   catch(e){blocked=e.code==='ERR_ACCESS_DENIED'}
   assert.equal(blocked,true);
   console.log(JSON.stringify({kind:'request',blocked,request:JSON.parse(process.argv[2])}));
   const rl=readline.createInterface({input:process.stdin});
   for await(const line of rl){const r=JSON.parse(line);
    assert.equal(r.ok,true);assert.equal(r.trace.verification.accounting_complete,true);
    console.log(JSON.stringify({kind:'receipt',ok:true}));rl.close();break}
  `;
  child=spawn(process.execPath,['--permission','--input-type=module','-e',source,db,JSON.stringify(request)],
   {stdio:['pipe','pipe','pipe'],env:{PATH:'/usr/bin:/bin'}});
  const exit=once(child,'exit');
  let errorText='';child.stderr.on('data',x=>{errorText+=x});
  lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const first=await lines.next();assert.equal(first.done,false,errorText);
  const incoming=JSON.parse(first.value);assert.equal(incoming.blocked,true);
  const result=await service.invokeOrdinary(incoming.request,caller);
  assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.stdout.trim().length>0,true);
  child.stdin.end(JSON.stringify(result)+'\n');
  const response=await lines.next();assert.equal(response.done,false,errorText);
  assert.deepEqual(JSON.parse(response.value),{kind:'receipt',ok:true});
  assert.equal((await exit)[0],0,errorText);
  assert.equal(executions,1);assert.equal(ledger.snapshot().settled.max_steps,1);
  assert.equal(ledger.snapshot().reserved.max_steps,0);
  assert.deepEqual(resolveMandate(store,ref),initialMandate);
  assert.equal(recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke',reason:'fixture only'}).ok,true);
  assert.equal((await service.invokeOrdinary(request,caller)).ok,false);
  assert.equal(executions,1);assert.equal(ledger.snapshot().settled.max_steps,1);
  assert.equal(ledger.snapshot().reserved.max_steps,0);assert.equal(store.auditCommitments().ok,true);
 }finally{
  child?.kill();await lines?.return?.();await service?.close();store.close();
  rmSync(dir,{recursive:true,force:true});
 }
});
