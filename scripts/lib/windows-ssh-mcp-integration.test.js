import test from 'node:test';
import assert from 'node:assert/strict';
import {createMcpCore} from './cogentia-mcp-core.js';
import {createHostCapabilityRouter} from './host-capability-router.js';

test('MCP -> verified mission -> semantic router -> Windows provider -> receipt',async()=>{
  const prev=process.env.COGENTIA_COP_SURFACE_ACCOUNTING; process.env.COGENTIA_COP_SURFACE_ACCOUNTING='0';
  const target='node:i7-thinkpad-jhr'; const provider='windows-ssh'; const command='[Console]::WriteLine("MISSION_WINDOWS_OK")';
  let invocations=0;
  const fake={async start(){},async stop(){},async invoke(capability,args){
    invocations++; assert.equal(capability,'host.process.run'); assert.equal(args.target,target); assert.equal(args.command,command);
    return {ok:true,upstream_tool:'ssh.powershell',stdout:'MISSION_WINDOWS_OK',stderr:'',exit_code:0,
      identity:{hostname:'i7-thinkpad-jhr',os:'windows',alias:'thinkpad'}};
  }};
  const router=createHostCapabilityRouter({
    providerName:provider,providerFactory:async()=>fake,cacheKey:'windows-mission-integration',
    missionAuthorityResolver:async r=>({
      allowed:true,verified:true,authority_id:'mission:test',actor:r.actor,principal:r.principal,mandate:r.mandate,
      capability:r.capability,target:r.target,allowed_operations:[r.capability],
    }),
  });
  const core=createMcpCore({COGENTIA_MCP_VIEW:'full',COGENTIA_ADMIN_TOKEN:'fixture',COGENTIA_MCP_ALLOW_MUTATE:'1'},{hostRouter:router});
  const auth={auth:'admin',actor:'agent:test',principal_ref:'principal:test',mandate_ref:'mandate:test',allowMutate:true};
  try{
    const result=await core.callTool('cogentia_host_process_run',{command,target,provider,timeout_ms:5000,execution_mode:'normal'},{auth});
    assert.equal(result.ok,true); assert.equal(invocations,1);
    assert.equal(result.trace.provider,provider); assert.equal(result.trace.target,target);
    assert.equal(result.trace.observed_host,'i7-thinkpad-jhr'); assert.equal(result.trace.exit_code,0);
    assert.equal(result.trace.verification.ok,true);
  }finally{
    await router.stop();
    if(prev===undefined)delete process.env.COGENTIA_COP_SURFACE_ACCOUNTING; else process.env.COGENTIA_COP_SURFACE_ACCOUNTING=prev;
  }
});
