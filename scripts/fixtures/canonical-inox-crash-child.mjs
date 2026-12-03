// Test-only subprocess: kill this disposable coordinator at an exact journal
// boundary, never the resident ONA or a production database. No live credentials.
import assert from 'node:assert/strict';
import {readFileSync,writeSync,realpathSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createFsArtifactStore} from '../../../inseme/packages/cop-core/src/cop-event-artifacts.js';
import {resolveCallerAuth} from '../lib/cogentia-mcp-auth.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {createCanonicalInoxGraphWorker} from '../lib/canonical-inox-graph-worker.mjs';
import {createResidentInoxContinuationPull} from '../lib/resident-inox-continuation-pull.mjs';
const {dir,context,publicKey,root,clock,target,fault}=JSON.parse(readFileSync(0,'utf8'));
const path=realpathSync(dir);assert.equal(dirname(path),realpathSync(tmpdir()));assert.match(basename(path),/^canonical-graph-[a-zA-Z0-9]+$/);
assert.equal(context.packet_ref,'packet:fixture:graph');assert.equal(context.primary_store_id,'sqlite:fixture:graph');assert.equal(context.root_id,'root-graph');
assert(['none','before-commit','after-commit','after-claim-completion'].includes(fault));
assert(Number.isSafeInteger(clock));const now=()=>new Date(clock);
const store=createSqliteCopEventStore(join(path,'journal.sqlite'));
const realArtifacts=createFsArtifactStore({rootDir:join(path,'artifacts')});let loads=0;
const artifacts={...realArtifacts,get(ref){loads++;return realArtifacts.get(ref);}};
function crash(boundary){if(fault===boundary){writeSync(1,`CRASH ${boundary} loads=${loads} pid=${process.pid}\n`);process.kill(process.pid,'SIGKILL');}}
const transaction=store.transaction.bind(store);
store.transaction=fn=>{
 let resultWritten=false,claimCompleted=false;
 const result=transaction(tx=>fn({...tx,append(e){
  const r=tx.append(e);
  if(r.ok&&!r.duplicate&&e.idempotency_key==='inox-graph:result:'+target){resultWritten=true;crash('before-commit');}
  if(r.ok&&!r.duplicate&&e.payload?.packet_coordination_event?.type==='PACKET_CLAIM_COMPLETED')claimCompleted=true;
  return r;
 }}));
 if(result.ok&&resultWritten)crash('after-commit');
 if(result.ok&&claimCompleted)crash('after-claim-completion');
 return result;
};
try{
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'},{headers:{authorization:'Bearer fixture-only'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':context.mandate_ref}});
 const worker=createCanonicalInoxGraphWorker({store,artifacts,context,auth,verifyIssuer:createOfflineJohnIssuerVerifier({trustedPublicKeyPem:publicKey,now}),now});
 const result=await createResidentInoxContinuationPull({store,worker})({roots:[root],now:now().toISOString()});
 writeSync(1,'FIXTURE_JSON '+JSON.stringify({result,loads,pid:process.pid,audit:store.auditCommitments().ok})+'\n');
}finally{store.close();}
