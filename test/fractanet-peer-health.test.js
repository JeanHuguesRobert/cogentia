import test from 'node:test';
import assert from 'node:assert/strict';
import { probePeer } from '../scripts/lib/fractanet-peer-health.js';
const base='https://coordinator.example';
const healthy={ok:true,service:'fractavolta-guide',context:{daemon:{ok:true,service:'cogentia-context-gateway'}}};
const probe=(status,body)=>probePeer(base,async (url,options)=>{
  assert.equal(url.href,base+'/guide/health');
  assert.equal(options.redirect,'error');
  return new Response(JSON.stringify(body),{status});
});
test('single canonical live composite health probe',async()=>{
  const r=await probe(200,healthy);
  assert.equal(r.state,'healthy');
  assert.equal(r.daemonHealthy,true);
});
test('404 is invalid probe, not outage',async()=>{
  assert.equal((await probe(404,{})).state,'probe_invalid');
});
test('200 without verified daemon is not healthy',async()=>{
  assert.equal((await probe(200,{ok:true,service:'fractavolta-guide'})).state,'probe_invalid');
});
test('daemon negative health survives HTTP 200',async()=>{
  const body=structuredClone(healthy);body.context.daemon.ok=false;
  assert.equal((await probe(200,body)).state,'unhealthy');
});
test('guide negative health survives HTTP 200',async()=>{
  assert.equal((await probe(200,{...healthy,ok:false})).state,'unhealthy');
});
test('502 and transport failures distinguish states',async()=>{
  assert.equal((await probe(502,{})).state,'unhealthy');
  assert.equal((await probePeer(base,async()=>{throw Error('network')})).state,'unreachable');
});
test('invalid JSON never passes',async()=>{
  assert.equal((await probePeer(base,async()=>new Response('<html>'))).state,'probe_invalid');
});

test('all route/access errors are probe_invalid',async()=>{
  for (const status of [401,403,404,405,410])
    assert.equal((await probe(status,{})).state,'probe_invalid');
});
test('wrong identities and non-boolean flags are probe_invalid',async()=>{
  for (const body of [
    {...healthy,service:'wrong'},
    {...healthy,ok:'true'},
    {...healthy,context:{daemon:{ok:true,service:'wrong'}}},
    {...healthy,context:{daemon:{ok:1,service:'cogentia-context-gateway'}}},
  ]) assert.equal((await probe(200,body)).state,'probe_invalid');
});
test('unexpected successful HTTP status does not verify the contract',async()=>{
  assert.equal((await probe(201,healthy)).state,'unhealthy');
});
