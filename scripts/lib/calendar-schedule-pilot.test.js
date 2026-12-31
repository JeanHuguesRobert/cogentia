import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createMcpCore, MUTATE_TOOLS} from './cogentia-mcp-core.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {openNodeMemoryDb} from '../../../operium/lib/node-agent/db.js';
import {createOnaHttpServer} from '../../../operium/lib/node-agent/http-server.js';
import {loadOnaConfig} from '../../../operium/lib/node-agent/config.js';
import {createLocalOnaCalendarTransport} from './calendar-schedule-pilot.js';
import {getCalendarObligation} from '../../../operium/lib/node-agent/calendar-store.js';
import {COP_CALENDAR_KINDS,listCopEvents} from '../../../operium/lib/node-agent/cop-events.js';

test('MCP schedules an exact one-shot wake under authenticated caller authority, without an effect Grant',async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'calendar-mcp-pilot-'));
  const dbPath=path.join(temp,'node.sqlite');
  const node_id='resource://fixture';
  const hostname='fixture';
  const {db}=openNodeMemoryDb({dbPath,nodeId:node_id,hostname});
  const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'test-only'};
  const headers={authorization:'Bearer test-only','x-cogentia-actor':'agent:jhn'};
  const caller=resolveCallerAuth(env,{headers,view:'public'});
  const config=loadOnaConfig({ONA_COP_DELIVERY:'0',ONA_NODE_ID:node_id,ONA_HOSTNAME:hostname,
    ONA_READ_TOKEN:'fixture-read',ONA_PEER_TOKEN:'fixture-peer'});
  const server=createOnaHttpServer({config,db});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const transportEnv={ONA_NODE_ID:node_id,ONA_URL:`http://127.0.0.1:${server.address().port}`,
    ONA_READ_TOKEN:'fixture-read',ONA_PEER_TOKEN:'fixture-peer'};
  const transport=createLocalOnaCalendarTransport(transportEnv);
  assert.ok(transport);
  let dispatches=0;
  const host=async args=>{dispatches++;return transport(args)};
  const core=createMcpCore(env,{scheduleOperiumCalendar:host});
  const name='operium_calendar_schedule';
  const prep=name+'_prepare';
  const due_at=new Date(Date.now()+60000).toISOString();
  const deadline=new Date(Date.now()+120000).toISOString();
  const id='test:mcp-calendar-pilot';
  const wake={id:'cop:wake:'+id,packet_type:'cop/node.wake.v1',payload:{
    schema:'cop/node.wake.v1',due_at,deadline,cadence:{kind:'once'},stop_condition:{type:'always'},authorized:false,
    packet:{envelope:{packet_kind:'observation',transmission_mode:'copy',status:'active'},
      payload:{id,kind:'observation.dns.delegation',target_node:node_id,domain:'example.test',expected_ns:['ns1.example.test']}}
  }};
  const args={node_id,wake};
  try {
    assert.ok(MUTATE_TOOLS.has(name));
    const prepared=await core.callTool(prep,args,{auth:caller});
    assert.equal(prepared.action_class,'calendar.schedule');
    assert.equal(dispatches,0);
    assert.equal(getCalendarObligation(db,id),null);
    await assert.rejects(()=>core.callTool(name,args,{}),{error_class:'calendar_schedule_caller_not_verified'});
    const receipt=await core.callTool(name,args,{auth:caller});
    assert.equal(receipt.status,'verified');
    assert.equal(receipt.result.obligation.id,id);
    assert.equal(receipt.result.authorized,false);
    assert.equal(dispatches,1);
    assert.equal(getCalendarObligation(db,id)?.id,id);
    assert.equal(listCopEvents(db,{obligation_id:id,kind:COP_CALENDAR_KINDS.WAKE}).length,1);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    db.close();fs.rmSync(temp,{recursive:true,force:true});
  }
});
