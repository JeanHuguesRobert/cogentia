import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createSqliteCopEventStore} from '../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,recordMandateControl} from '../../inseme/packages/cop-core/src/governed-act.js';
import {openExistingJohnCopStore} from '../scripts/lib/john-cop-existing-store.js';
import {projectMandateInventory,listMandateEntities} from '../scripts/lib/cop-mandate-inventory.js';

test('three projections of current declarations distinguish lifecycle from recorded status',()=>{
 const dir=mkdtempSync(join(tmpdir(),'cop-inventory-')),path=join(dir,'journal.sqlite');
 try{
  const store=createSqliteCopEventStore(path);
  const declare=(id,agent,version,options={})=>assert.equal(recordMandateDeclaration(store,{mandate_id:id,version,principal_ref:'principal:fixture',logical_agent_ref:agent,scope:{allowed_actions:['fixture.read']},...options}).ok,true);
  declare('mandate:one','agent:a','v1');
  declare('mandate:one','agent:a','v2');
  declare('mandate:expired','agent:a','v1',{valid_from:'2020-01-01T00:00:00Z',valid_until:'2020-02-01T00:00:00Z'});
  declare('mandate:controlled','agent:b','v1');
  declare('mandate:future','agent:b','v1',{valid_from:'2099-01-01T00:00:00Z'});
  assert.equal(recordMandateControl(store,{mandate_ref:'mandate:controlled',principal_ref:'principal:fixture',action:'revoke'}).ok,true);
  const before=store.replay();store.close();
  const opened=openExistingJohnCopStore(path);assert.equal(opened.ok,true);
  try{
   const x=projectMandateInventory(opened.store);
   assert.equal(x.principals.length,1);assert.equal(x.principals[0].mandate_count,4);
   assert.equal(x.principals[0].active_mandates,1);assert.equal(x.mandataries.length,2);
   assert.deepEqual(x.mandates.map(m=>[m.mandate_ref,m.version,m.status]),[
    ['mandate:controlled','v1','controlled'],['mandate:expired','v1','expired'],
    ['mandate:future','v1','not_yet_valid'],['mandate:one','v2','active']]);
   assert.equal(x.mandates[1].declared_status,'active');
   assert.deepEqual(opened.store.replay(),before);
  }finally{opened.close();}
  for(const [entity,count] of [['principals',1],['mandataries',2],['mandates',4]]){
   const r=spawnSync(process.execPath,['scripts/cogentia.js','cop',entity,'list','--store',path,'--json'],{encoding:'utf8'});
   assert.equal(r.status,0,r.stderr||r.stdout);const result=JSON.parse(r.stdout);
   assert.equal(result.ok,true);assert.equal(result.count,count);assert.equal(result[entity].length,count);
  }
  const bad=spawnSync(process.execPath,['scripts/cogentia.js','cop','mandates','list','--store','--bad','--json'],{encoding:'utf8'});
  assert.equal(bad.status,2);assert.equal(JSON.parse(bad.stdout).ok,false);
  const after=openExistingJohnCopStore(path);try{assert.deepEqual(after.store.replay(),before)}finally{after.close()}
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('missing and empty journals remain distinct and read-only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'cop-empty-inventory-'));
 try{
  const missing=join(dir,'missing.sqlite');assert.equal(listMandateEntities('mandates',missing).ok,false);assert.equal(existsSync(missing),false);
  const path=join(dir,'empty.sqlite');createSqliteCopEventStore(path).close();
  const r=listMandateEntities('mandates',path);assert.equal(r.ok,true);assert.deepEqual(r.mandates,[]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
