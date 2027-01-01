import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareHostProcessRun} from './host-process-prepare.js';
import {createHostCapabilityRouter} from './host-capability-router.js';

test('normal host process uses the verified standing mission and records a receipt without a Grant',async()=>{
  const prev=process.env.COGENTIA_COP_SURFACE_ACCOUNTING; process.env.COGENTIA_COP_SURFACE_ACCOUNTING='0';
  const router=createHostCapabilityRouter({
    providerName:'unix-process',
    cacheKey:'mandate-host-route-test',
    missionAuthorityResolver:async r=>({
      allowed:true,verified:true,authority_id:'mission:test',
      actor:r.actor,principal:r.principal,mandate:r.mandate,
      capability:r.capability,target:r.target,allowed_operations:[r.capability],
    }),
    providerFactory:async()=>({
      start:async()=>{},stop:async()=>{},
      invoke:async()=>({ok:true,upstream_tool:'fake',stdout:'MISSION_OK',stderr:'',exit_code:0}),
    }),
  });
  try{
    const result=await router.invoke('host.process.run',{command:'printf MISSION_OK'},{
      actor:'agent:test',principal:'principal:test',mandate:'mandate:test',
      auth:{actor:'agent:test',principal_ref:'principal:test',mandate_ref:'mandate:test',lockers:{private:{write:true}}},
      target:'node:fixture',provider:'unix-process',
    });
    assert.equal(result.ok,true);
    assert.equal(result.stdout,'MISSION_OK');
    assert.equal(result.trace.authority_origin,'verified_mission');
    assert.equal(result.trace.provider,'unix-process');
    assert.equal(result.trace.target,'node:fixture');
  }finally{
    await router.stop();
    if(prev===undefined)delete process.env.COGENTIA_COP_SURFACE_ACCOUNTING; else process.env.COGENTIA_COP_SURFACE_ACCOUNTING=prev;
  }
});

test('super still requires the separate privileged broker path',async()=>{
  const router=createHostCapabilityRouter({providerName:'unix-process'});
  try{
    await assert.rejects(router.invoke('host.process.run',{command:'printf NEVER',execution_mode:'super'},{
      actor:'agent:test',principal:'principal:test',mandate:'mandate:test',
      auth:{actor:'agent:test',principal_ref:'principal:test',mandate_ref:'mandate:test'},
      target:'node:fixture',provider:'unix-process',
    }),e=>e.error_class==='privileged_executor_unavailable');
  }finally{await router.stop();}
});
