import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {listModules} from './v3-modules.js';

test('work.observe mobilizes only the selected branch after admission',async()=>{
 const names=['judgment-notebook.js','nasa-work-projection.js','guide-issue-lookup.js','cps-work-control.js'];
 const loads=[];
 const hook=registerHooks({load(url,context,next){
  for(const name of names)if(url.endsWith('/'+name))loads.push(name);
  return next(url,context);
 }});
 const auth={lockers:{private:{read:true}}};
 const identity={principal_ref:'principal:fixture',identity_ref:'principal:fixture'};
 const previous=process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS;
 try{
  const {observeWork}=await import('./work-observation.js');
  assert.ok(listModules().some(m=>m.id==='work.observe'));
  assert.deepEqual(loads,[]);
  await assert.rejects(()=>observeWork({...identity,notebook:'judgment'},{}),{error_class:'tier_forbidden'});
  await assert.rejects(()=>observeWork({...identity,notebook:'judgment',source_ref:'https://github.com/c/d/issues/1'},auth),{error_class:'invalid_input'});
  assert.deepEqual(loads,[]);
  const judgments=await Promise.all([observeWork({...identity,notebook:'judgment'},auth),observeWork({...identity,notebook:'judgment'},auth)]);
  assert.ok(judgments.every(r=>r.notebook==='judgment'&&r.sources.continuations==='unavailable'));
  assert.deepEqual(loads,['judgment-notebook.js']);
  const orders=await observeWork({...identity,notebook:'orders'},auth);
  assert.equal(orders.notebook,'orders');
  assert.deepEqual(loads,['judgment-notebook.js','nasa-work-projection.js']);
  // A deliberately non-allowlisted synthetic source: no external request.
  process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS='a/b';
  const inspect=await observeWork({...identity,source_ref:'https://github.com/c/d/issues/1'},auth);
  assert.equal(inspect.participation.status,'source_unavailable');
  assert.equal(loads.length,4);
  assert.deepEqual(new Set(loads),new Set(names));
  await observeWork({...identity,notebook:'orders'},auth);
  assert.equal(loads.length,4);
 }finally{
  hook.deregister();
  if(previous===undefined)delete process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS;
  else process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS=previous;
 }
});
