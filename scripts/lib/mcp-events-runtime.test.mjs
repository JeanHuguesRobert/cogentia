import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openMcpEventsProbeStore,createMcpEventsRuntime} from './mcp-events-runtime.mjs';

test('probe runtime is opt-in; private transport store persists subscriptions and single-use receipts',async()=>{
 assert.equal(createMcpEventsRuntime({}).enabled,false);
 const dir=mkdtempSync(join(tmpdir(),'events-store-unit-'));let store;
 try{
  chmodSync(dir,0o755);assert.throws(()=>openMcpEventsProbeStore(dir),/private_path/);chmodSync(dir,0o700);
  store=openMcpEventsProbeStore(dir);
  await store.put({id:'fixture',name:'probe',expiresAt:1});
  assert.equal(statSync(join(dir,'subscriptions.sqlite')).mode&0o777,0o600);
  assert.equal(store.begin('fixture',{state:'attempt_started'}),true);
  store.close();store=null;store=openMcpEventsProbeStore(dir);
  assert.equal((await store.get('fixture')).name,'probe');
  assert.equal(store.begin('fixture',{state:'duplicate'}),false);
  assert.equal(store.receipt('fixture').state,'attempt_started');
  store.finish('fixture',{state:'fixture_finished'});
  assert.equal(store.receipt('fixture').state,'fixture_finished');
 }finally{store?.close();rmSync(dir,{recursive:true,force:true});}
});
