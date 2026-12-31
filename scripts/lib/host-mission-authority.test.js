import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveHostMissionAuthority } from './host-mission-authority.js';

const request = {actor:'agent:jhn',mandate:'mandate:mission-1',capability:'host.process.run',target:'node:fracta2'};
const grant = {allowed:true,verified:true,authority_id:'mission:1',actor:request.actor,mandate:request.mandate,capability:request.capability,target:request.target,allowed_operations:[request.capability]};

test('missing governance resolver never conveys authority', async () => {
  assert.equal(await resolveHostMissionAuthority(null, request),null);
});
test('trusted governance resolver can attest a bounded mission', async () => {
  assert.equal((await resolveHostMissionAuthority(async () => grant,request)).authority_id,'mission:1');
});
test('a forged positive response without verification is rejected', async () => {
  assert.equal(await resolveHostMissionAuthority(async () => ({...grant,verified:false}),request),null);
});
test('the verdict cannot be reused under a different mandate or target', async () => {
  assert.equal(await resolveHostMissionAuthority(async () => grant,{...request,mandate:'mandate:other'}),null);
  assert.equal(await resolveHostMissionAuthority(async () => grant,{...request,target:'node:other'}),null);
});
test('expired authority or missing capability is rejected', async () => {
  assert.equal(await resolveHostMissionAuthority(async () => ({...grant,expires_at:'2000-01-01T00:00:00Z'}),request),null);
  assert.equal(await resolveHostMissionAuthority(async () => ({...grant,allowed_operations:[]}),request),null);
});
test('outside communication actions remain reserved', async () => {
  const req={...request,capability:'communication.send'};
  const alleged={...grant,capability:req.capability,allowed_operations:[req.capability]};
  assert.equal(await resolveHostMissionAuthority(async () => alleged,req),null);
});

test('router executes repeated internal actions under one verified mission', async () => {
  const { createHostCapabilityRouter } = await import('./host-capability-router.js');
  const router = createHostCapabilityRouter({
    cacheKey:'mission-authority-test',
    providerName:'unix-process',
    missionAuthorityResolver: async request => ({
      ...grant, actor:request.actor, mandate:request.mandate,
      capability:request.capability, target:request.target,
    }),
    providerFactory: async () => ({
      start:async()=>{},
      invoke:async()=>({ok:true,upstream_tool:'fake',stdout:'ok',stderr:'',exit_code:0}),
    }),
  });
  const context = {
    actor:request.actor, principal:'principal:jhn', mandate:request.mandate,
    auth:{lockers:{private:{write:true}}},target:request.target,
    provider:'unix-process',
  };
  const first = await router.invoke(request.capability,{command:'printf first'},context);
  const second = await router.invoke(request.capability,{command:'printf second'},context);
  assert.equal(first.ok,true);
  assert.equal(second.ok,true);
  assert.equal(first.trace.authority_origin,'verified_mission');
  await router.stop();
});

test('super requires explicit execution-mode scope in a trusted mission verdict', async () => {
  const elevated={...request, execution_mode:'super'};
  assert.equal(await resolveHostMissionAuthority(async()=>grant,elevated),null);
  const scoped={...grant,allowed_execution_modes:['normal','super']};
  assert.equal((await resolveHostMissionAuthority(async()=>scoped,elevated)).authority_id,'mission:1');
});

test('trusted budget refusal remains a refusal and reaches the router without provider dispatch', async()=>{
 const {createHostCapabilityRouter}=await import('./host-capability-router.js');
 let calls=0;
 const router=createHostCapabilityRouter({cacheKey:'budget-denial-test',providerName:'unix-process',
  missionAuthorityResolver:async()=>({allowed:false,verified:false,reason:'budget_exhausted'}),
  providerFactory:async()=>{calls++;assert.fail('provider must not dispatch');}});
 try{
  await assert.rejects(router.invoke('host.process.run',{command:'hostname'},
   {actor:request.actor,principal:'principal:jhn',mandate:request.mandate,
    auth:{lockers:{private:{write:true}}},target:request.target,provider:'unix-process'}),
   e=>e.error_class==='budget_exhausted'&&e.trace.reservation_id===null&&e.trace.provider_receipt==null&&e.trace.effect_observation==='not_dispatched');
  assert.equal(calls,0);
 }finally{await router.stop();}
});


test('filesystem admission receives the bound resource, not the file content', async () => {
  const { createHostCapabilityRouter } = await import('./host-capability-router.js');
  const { buildHostFsWritePayload, canonicalPayloadHash } = await import('./effect-contract.js');
  const { mkdtempSync, rmSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, resolve } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'cop-resource-fixture-'));
  const file = join(dir, 'fixture.txt');
  const content = 'synthetic fixture only';
  const observed = [];
  let calls = 0;
  const router = createHostCapabilityRouter({
    fsRoot: dir, cacheKey: 'resource-admission-fixture', providerName: 'desktop-commander',
    missionAuthorityResolver: async r => { observed.push(r); return null; },
    providerFactory: async () => { calls++; assert.fail('denied effect must not dispatch'); },
  });
  const ctx = { actor:request.actor, principal:'principal:jhn', mandate:request.mandate,
    auth:{lockers:{private:{write:true}}}, target:request.target, provider:'desktop-commander' };
  try {
    await assert.rejects(router.invoke('host.fs.write', {path:file,content},ctx), e=>e.error_class==='authorization_missing');
    assert.equal(observed.length,1);
    assert.deepEqual(observed[0].effect_target,{node:request.target,path:resolve(file).replace(/\\/g,'/')});
    assert.equal(Object.isFrozen(observed[0].effect_target),true);
    assert.equal(observed[0].payload_hash,canonicalPayloadHash(buildHostFsWritePayload({path:file,content,target:request.target})));
    assert.equal(JSON.stringify(observed[0]).includes(content),false);
    await assert.rejects(router.invoke('host.fs.write',{path:join(dir,'..','outside.txt'),content},ctx),e=>e.error_class==='path_outside_root');
    assert.equal(observed.length,1,'outside-root target must not consume admission work');
    assert.equal(calls,0);
    assert.equal(existsSync(file),false);
  } finally { await router.stop(); rmSync(dir,{recursive:true,force:true}); }
});
