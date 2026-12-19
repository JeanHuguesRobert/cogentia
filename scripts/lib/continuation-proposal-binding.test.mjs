import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {prepareContinuationProduction} from './continuation-production-recipes.mjs';
import {materializeContinuationProposal} from './continuation-proposal-materialization.mjs';
import {inspectProposalBinding,bindAdmittedProposal} from './continuation-proposal-binding.mjs';

function fixture(){
 const root=mkdtempSync(join(tmpdir(),'proposal-binding-'));
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'local.sqlite')});
 const p=prepareContinuationProduction({producer_ref:'fixture.producer',producer_class:'judgment_boundary',
  origin_ref:'fixture:origin',trigger_ref:'fixture:trigger',idempotency_key:'fixture:key',
  work_ref:'fixture:work',privacy:'private',resumption_context:{mode:'referential',state_ref:'fixture:payload'},
  return_contract:{owner_ref:'principal:fixture',result_slot_ref:'fixture:slot',delivery:'pull',after_delivery:'caller_decides'},
  class_input:{question:'Fixture question',expected_response:{answer:'string'}}}).proposal;
 const id=materializeContinuationProposal(repo,p).continuation.id;
 const contract={producer_ref:p.producer_ref,producer_class:p.producer_class,privacy:p.privacy,
  handler_ref:'handler:fixture',capability:'judgment',check:({record,repository})=>
    repository.sources(record.id).some(s=>s.source_ref==='fixture:payload'&&s.source_hash==='fixture:hash')};
 return {repo,id,contract,close(){repo.close();rmSync(root,{recursive:true,force:true})}};
}
test('generic binder rejects absent payload, absent catalog, ambiguity and unverified admission',async()=>{
 const f=fixture();try{
  const {repo,id,contract}=f;
  const inspect=contracts=>inspectProposalBinding(repo.load(id),{repository:repo,contracts});
  assert.equal(inspect([]).status,'no_registered_proposal_handler');
  assert.equal(inspect([contract,contract]).status,'ambiguous_handler_contract');
  assert.equal(inspect([contract]).status,'proposal_input_unavailable');
  repo.attachSource(id,'fixture:payload','fixture:hash',{test:true});
  const p=inspect([contract]);assert.equal(p.status,'requires_admission');
  assert.equal(p.authorized_to_execute,false);
  const args={repository:repo,id,contracts:[contract],expectedBindingHash:p.binding_hash,
    admission:{granted:true,authorization_ref:'fixture:auth'}};
  assert.equal((await bindAdmittedProposal({...args,verifyAdmission:async()=>false})).status,'admission_not_verified');
  assert.equal(repo.load(id).status,'hibernating');
  assert.equal((await bindAdmittedProposal({...args,expectedBindingHash:'wrong',verifyAdmission:async()=>true})).status,'binding_changed');
  const bound=await bindAdmittedProposal({...args,verifyAdmission:async x=>x.binding_hash===p.binding_hash});
  assert.equal(bound.status,'handler_bound');assert.equal(bound.provider_dispatched,false);
  assert.equal(repo.load(id).resumeTo,'judgment');
  assert.equal(repo.load(id).packet_ref,'continuation:'+id);
  assert.equal((await bindAdmittedProposal({...args,verifyAdmission:async()=>true})).status,'proposal_not_hibernating');
 }finally{f.close()}
});
test('CAS refuses a proposal edited during the independent admission check',async()=>{
 const f=fixture();try{
  const {repo,id,contract}=f;
  repo.attachSource(id,'fixture:payload','fixture:hash',{test:true});
  const plan=inspectProposalBinding(repo.load(id),{repository:repo,contracts:[contract]});
  const result=await bindAdmittedProposal({repository:repo,id,contracts:[contract],expectedBindingHash:plan.binding_hash,
    admission:{granted:true,authorization_ref:'fixture:auth'},verifyAdmission:async()=>{
     const concurrent=repo.load(id);concurrent.history.push({event:'fixture.concurrent'});repo.save(concurrent);return true;
    }});
  assert.equal(result.status,'binding_revision_conflict');
  assert.equal(repo.load(id).status,'hibernating');
 }finally{f.close()}
});

test('frontier discovers a prepared proposal without treating it as active or granting authority',async()=>{
 const {projectProductionWorkFrontier}=await import('./production-work-frontier.js');
 const {createSqliteCopEventStore}=await import('../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js');
 const f=fixture(),store=createSqliteCopEventStore(':memory:');
 try{
  const {repo,id,contract}=f;repo.attachSource(id,'fixture:payload','fixture:hash',{test:true});
  const p=projectProductionWorkFrontier({store,localRecords:repo.list(),repository:repo,proposalContracts:[contract]});
  assert.equal(p.prepared_proposals.total,1);
  assert.equal(p.prepared_proposals.candidates_needing_admission,1);
  assert.equal(p.local.active,0);assert.equal(p.generic_runnable,0);
  assert.equal(repo.load(id).status,'hibernating');
  assert.equal(store.replay().length,0);
 }finally{store.close();f.close()}
});
