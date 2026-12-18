import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createContinuationSqliteRepository} from '../scripts/lib/continuation-sqlite-repository.mjs';
import {emitContinuationRecord} from '../scripts/lib/continuation-emitter.mjs';
import {respondJudgment} from '../scripts/lib/judgment-response.js';
import {readJudgmentNotebook} from '../scripts/lib/judgment-notebook.js';
import {createJhnConsentHttpHandler} from '../scripts/lib/jhn-consent-http-handler.js';
import {createMcpCore,transportFromHttpRequest} from '../scripts/lib/cogentia-mcp-core.js';
import {PUBLIC_INDEX_REENTRY_HANDLER,verifyPublicIndexReentry} from '../scripts/lib/public-index-judgment-reentry.mjs';
const principal_ref='principal:jhn',agent='agent:jhn',origin='https://fixture.example';
test('addressed response resumes existing real chunk computation, fences versions/claims and replays across surfaces',async()=>{
 const root=mkdtempSync(join(tmpdir(),'judgment-answer-')),continuationsPath=join(root,'c.sqlite');
 const raw='---\ntitle: Example\nvisibility: public\n---\n# Example\n\nA meaningful paragraph of source material for index chunking.\n';
 const source_sha256=createHash('sha256').update(raw).digest('hex');
 mkdirSync(join(root,'documents'));writeFileSync(join(root,'documents','public.md'),raw);
 writeFileSync(join(root,'.cogentia.json'),JSON.stringify({repos:[{name:'fixture',path:'documents',visibility:'public'}]}));
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:continuationsPath});
 try{
  let seq=0;
  const adapter={loadContinuations:()=>repo.list(),findActiveByDedupeKey:(_,k)=>repo.findActiveByDedupeKey(k),
   saveContinuation:(_,r)=>repo.save(r),continuationPath:(_,id)=>id,continuationId:()=>('ctn_fixture_'+(++seq))};
  const emit=(overrides={})=>emitContinuationRecord({configPath:join(root,'.cogentia.json')},{
   kind:'index.document_role_judgment',question:'Include this document?',principal_ref,requested_by_ref:agent,
   addressed_to:principal_ref,visibility:'restricted',subject:{repo:'fixture',path:'public.md'},
   context:{source_sha256,boundary:'index.document_role_judgment'},
   expected_response:{required:['decision','reason'],allowed_decisions:['index','skip']},
   resumption_target:{kind:'handler',handler_ref:PUBLIC_INDEX_REENTRY_HANDLER},...overrides},adapter).continuation;
  const c=emit(),a=emit({requested_by_ref:'agent:other',addressed_to:agent}),blocked=emit();
  const auth=identity_ref=>({principal_ref,judgment_identity_ref:identity_ref,lockers:{private:{write:true}}});
  const base={registryRoot:root,continuationsPath,principal_ref};
  const answer=(response,identity_ref=principal_ref)=>respondJudgment({...base,identity_ref,response},auth(identity_ref));
  const body={continuation_id:c.id,revision:0,decision:'index',reason:'The source is explicitly public and useful.'};
  assert.equal((await answer(body,agent)).status,'judgment_not_found');
  assert.equal((await answer({...body,revision:1})).status,'stale_judgment_revision');
  assert.equal((await answer({...body,decision:'invalid'})).status,'decision_not_allowed');
  const db=new DatabaseSync(continuationsPath);
  db.exec('CREATE TABLE IF NOT EXISTS resolver_claims(continuation_id TEXT PRIMARY KEY,resolver_id TEXT NOT NULL,claimed_at TEXT NOT NULL)');
  db.prepare('INSERT INTO resolver_claims VALUES(?,?,?)').run(blocked.id,'fixture','now');db.close();
  assert.equal((await answer({...body,continuation_id:blocked.id})).status,'claim_requires_guarded_terminal');
  assert.equal(repo.load(blocked.id).status,'active');
  const handler=createJhnConsentHttpHandler({origin,workflow:{inspect(){},decide(){},authenticate:async({session})=>
    ({ok:true,authenticated:session.accessToken==='fixture-owner',principal_ref})},judgmentRespond:(b,identity)=>answer(b,identity.principal_ref)});
  const url=origin+'/api/cop/principal-consent/judgment-response';
  const post=(b,token='fixture-owner',o=origin)=>handler(new Request(url,{method:'POST',headers:{authorization:'Bearer '+token,origin:o},body:JSON.stringify(b)}));
  assert.equal((await post(body,'invalid')).status,403);
  assert.equal((await post(body,'fixture-owner','https://foreign.example')).status,403);
  assert.equal(repo.load(c.id).status,'active');
  assert.equal(repo.snapshot(c.id).slots.length,0);
  const response=await post(body);assert.equal(response.status,200);
  const result=await response.json();assert.equal(result.reentry.resumed,true,JSON.stringify(result));
  const saved=repo.load(c.id),slots=repo.snapshot(c.id).slots;
  assert.equal(saved.status,'resolved');assert.equal(slots.length,1);
  assert.ok(slots[0].result.chunk_count>0);
  assert.equal(verifyPublicIndexReentry({continuation:saved,artifact:slots[0].result,sourceDigest:source_sha256}).status,'computed');
  assert.equal(readJudgmentNotebook({...base,identity_ref:principal_ref}).items.some(x=>x.continuation_id===c.id),false);
  const cli=JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js','work','respond','--principal',principal_ref,'--continuation',c.id,'--revision','0','--decision',body.decision,'--reason',body.reason,'--continuations-store',continuationsPath,'--json'],{encoding:'utf8',env:{...process.env,COGENTIA_WORK_FRONTIER_REGISTRY_ROOT:root},cwd:new URL('../',import.meta.url)}));
  assert.equal(cli.duplicate,true);assert.equal(cli.reentry.receipt_ref,result.reentry.receipt_ref);
  assert.equal(repo.snapshot(c.id).slots.length,1);
  assert.equal((await answer({...body,decision:'skip'})).status,'judgment_already_resolved');
  const mcp=createMcpCore({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token',COGENTIA_CONTINUATIONS_DB:continuationsPath,COGENTIA_WORK_FRONTIER_REGISTRY_ROOT:root});
  const transport=transportFromHttpRequest({headers:{authorization:'Bearer fixture-token','x-cogentia-actor':'agent:jhn'}});
  const call=id=>mcp.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'cogentia_continuation_resolve',arguments:{id,revision:0,decision:body.decision,reason:body.reason}}},transport);
  const denied=await call(c.id);assert.equal(denied.result.structuredContent.data.ok,false);
  const accepted=await call(a.id);assert.equal(accepted.result.structuredContent.data.reentry.resumed,true,JSON.stringify(accepted));
  assert.equal(repo.load(a.id).resolution.addressed_response.responded_by_ref,agent);
  const plain=emit({kind:'judgment',expected_response:{required:['decision','reason']},resumption_target:null});
  const pending=await answer({...body,continuation_id:plain.id});
  assert.equal(pending.reentry.resumed,false);assert.equal(pending.reentry.status,'result_available');
  assert.equal(repo.load(plain.id).resolution.return_state.delivered,false);
 }finally{repo.close();rmSync(root,{recursive:true,force:true})}
});
