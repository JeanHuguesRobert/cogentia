#!/usr/bin/env node
// Run one bounded tick. Without --apply there are no browser effects.
import fs from 'node:fs';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createParkRegistry,parkTab} from '../lib/navigation-assistant/tab-park.js';
import {regulateOnce,START_RATIO} from '../lib/navigation-assistant/tab-regulation.js';
const args=process.argv.slice(2),apply=args.length===1&&args[0]==='--apply';
let session;
try{
 if(args.length&&!apply)throw Error('usage: regulate-hosted-tabs.js [--apply]');
 const dir='/sys/fs/cgroup/system.slice/system-hosted\\x2dbrowser.slice';
 function pressure(){
  const high=Number(fs.readFileSync(dir+'/memory.high','utf8').trim());
  const current=Number(fs.readFileSync(dir+'/memory.current','utf8').trim());
  if(!Number.isFinite(high)||high<=0||!Number.isFinite(current)||current<0)throw Error('regulation_pressure_unknown');
  return current/high;
 }
 const r=pressure();
 if(r<START_RATIO){console.log(JSON.stringify({decision:'reserve_sufficient',ratio:r}));}
 else{
  session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:3000});
  console.log(JSON.stringify(await regulateOnce({session,registry:apply?createParkRegistry('/srv/cogentia/state'):null,
   browserInstanceId:'fracta2-hosted',pressure,park:parkTab,apply,batchIndex:Math.floor(Date.now()/60000)})));
 }
}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
finally{session?.close()}
