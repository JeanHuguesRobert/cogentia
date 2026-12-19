import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {planSemanticDemandReview} from './semantic-demand-review.mjs';

test('only historical optional unengaged public hybrid work is reviewable',()=>{
 const root=mkdtempSync(join(tmpdir(),'semantic-demand-review-')),dbPath=join(root,'state.sqlite'),journalPath=join(root,'journal.sqlite');
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath});
 const journal=new DatabaseSync(journalPath);
 try{
  journal.exec('CREATE TABLE cop_events(envelope TEXT,topic TEXT,idem TEXT)');
  const query='fixture confidential query',query_hash=createHash('sha256').update(query).digest('hex');
  const base={kind:'semantic-search',status:'active',created_at:'2026-10-01T00:00:00Z',history:[{event:'emitted'}],
   context:{query,query_hash,view:'public',mode:'hybrid',repo:'all',embedding_profile:{provider:'openai',model_name:'text-embedding-3-small',dimensions:1536}},
   requester:{command:'/usr/bin/node /repo/scripts/cogentia.js daemon --host 127.0.0.1 --port 8790',registry:join(root,'.cogentia.json')},
   subject:{repo:'all',path:''},expected_response:{format:'json',required:['query_embedding','model_name','dimensions']}};
  const save=(id,change={})=>repo.save({...structuredClone(base),id,...change});
  save('optional');save('explicit',{context:{...base.context,mode:'semantic'}});
  save('new',{created_at:'2026-12-15T00:00:00Z'});
  save('recipient',{result_recipient:{address:'fixture'}});
  save('claimed_result');repo.remember('claimed_result','result','fixture',{ok:true});
  save('cop_link');journal.prepare('INSERT INTO cop_events VALUES(?,?,?)').run('cop_link','fixture','fixture');
  save('source');repo.attachSource('source','other-source','fixture',{ok:true});
  save('artifact');writeFileSync(join(root,'semantic_search_result_artifact.json'),'{}');
  save('reference');save('dependent',{context:{...base.context,parent_ref:'reference'}});
  const args={registryRoot:root,dbPath,journalPath,resultDirs:[root],before:'2026-12-13T00:00:00Z'};
  const result=planSemanticDemandReview(args);
  assert.deepEqual(result.candidates.map(c=>c.id),['optional']);
  assert.equal(result.counts.explicit_semantic_preserved,1);assert.equal(result.counts.outside_cohort,1);
  assert.equal(result.counts.protected_work,5);assert.equal(result.counts.protected_contract,2);
  assert.equal(result.may_execute,false);assert.equal(repo.inspect('optional').revision,0);assert.ok(!JSON.stringify(result).includes(query));
  assert.equal(planSemanticDemandReview({...args,onlyId:'explicit'}).candidates.length,0);
 }finally{journal.close();repo.close();rmSync(root,{recursive:true,force:true});}
});
