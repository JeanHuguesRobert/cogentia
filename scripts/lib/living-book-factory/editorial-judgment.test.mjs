import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareEditorialJudgment} from './editorial-judgment.mjs';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {materializeContinuationProposal} from '../continuation-proposal-materialization.mjs';
const note={id:'11111111-2222-4333-8444-555555555555',state:'prepared',intention:'Synthetic test only',target:{
 book:'capable',edition:'fixture',revision:'a'.repeat(64),url:'https://example.test/reader#chapter',anchor:'chapter',
 source:{path:'projects/capable/manuscript/fixture.md',sha256:'b'.repeat(64)},
 selector:{type:'TextQuoteSelector',exact:'A sentence.',prefix:'',suffix:''},
 position:{type:'TextPositionSelector',start:0,end:11}}};
const refs={origin_ref:'fixture-authenticated-ingress',work_ref:'fixture-work',owner_ref:'fixture-owner',book_id:'capable'};
test('prepare and materialize an editorial Judgment without duplicating CPS storage',()=>{
 const first=prepareEditorialJudgment(note,refs);
 assert.equal(first.status,'prepared_only');assert.equal(first.proposal.privacy,'private');
 assert.equal(first.proposal.provider_dispatched,false);assert.equal(first.proposal.cop_authority_granted,false);
 assert.equal(first.proposal.resumption_context.state.target.source.sha256,'b'.repeat(64));
 const root=mkdtempSync(join(tmpdir(),'editorial-cps-'));const opts={registryRoot:root,dbPath:join(root,'fixture.sqlite')};
 const a=createContinuationSqliteRepository(opts),b=createContinuationSqliteRepository(opts);
 try{
  const saved=materializeContinuationProposal(a,first.proposal);
  assert.equal(saved.created,true);assert.equal(saved.continuation.status,'hibernating');
  const replay=materializeContinuationProposal(b,prepareEditorialJudgment(note,refs).proposal);
  assert.equal(replay.created,false);assert.equal(replay.continuation.id,saved.continuation.id);
  const conflict=prepareEditorialJudgment({...note,intention:'Changed content'},refs);
  assert.equal(materializeContinuationProposal(b,conflict.proposal).status,'proposal_identity_conflict');
  assert.equal(a.list().length,1);
 }finally{a.close();b.close();rmSync(root,{recursive:true,force:true});}
});
test('reject browser authority claims and invalid source or locality',()=>{
 assert.equal(prepareEditorialJudgment({...note,state:'admitted'},refs).ok,false);
 assert.equal(prepareEditorialJudgment(note,{...refs,book_id:'other'}).ok,false);
 assert.equal(prepareEditorialJudgment(note,{...refs,owner_ref:undefined}).ok,false);
 assert.equal(prepareEditorialJudgment({...note,target:{...note.target,source:{path:'projects/../private.md',sha256:'b'.repeat(64)}}},refs).ok,false);
 const p=prepareEditorialJudgment({...note,authority:'admin'},refs).proposal;
 assert.equal(p.cop_authority_granted,false);assert.equal(p.resumption_context.state.authority,undefined);
});
test('table intention keeps exact provenance and object identity; no authority',()=>{
 const target={...note.target,source:{...note.target.source,repository:'fixture/corpus',revision:'c'.repeat(40)},
  object:{type:'table',id:'table-1'}};
 const p=prepareEditorialJudgment({...note,target},refs);
 assert.equal(p.ok,true);
 assert.deepEqual(p.proposal.resumption_context.state.target.object,target.object);
 assert.equal(p.proposal.resumption_context.state.target.source.revision,'c'.repeat(40));
 assert.equal(prepareEditorialJudgment({...note,target:{...target,object:{type:'command',id:'table-1'}}},refs).ok,false);
 assert.equal(prepareEditorialJudgment({...note,target},{...refs,reader_urls:['https://other.example/reader']}).ok,false);
});
