#!/usr/bin/env node
// #375: use only from the owner's already authorized private host route.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {readerProfiles,legacyEditorialProfiles} from '../lib/living-book-factory/editorial-profiles.mjs';
import {collectEditorialOutbox} from '../lib/living-book-factory/editorial-navigation.mjs';
const [browserId,tab,expectedUrl,registry,book,...rest]=process.argv.slice(2);
let session;
try{
  if(rest.length||!browserId||!/^\d+$/.test(tab||'')||!registry)throw Error('usage: browserId tabId exactEditUrl registryPath [book]');
  session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:30000});
  const profiles=book?readerProfiles(registry,[book]):legacyEditorialProfiles;
  const result=await collectEditorialOutbox({session,browserId,tabId:Number(tab),expectedUrl,profiles,receive(batch,profile){
    const p=spawnSync(process.execPath,[fileURLToPath(new URL('./receive-editorial-intentions.mjs',import.meta.url)),
      'receive','--registry',registry,'--book',profile.book_id],{input:JSON.stringify(batch),encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
    if(p.error)throw Error('intake_outcome_uncertain');
    try{return JSON.parse(p.stdout)}catch{throw Error('intake_outcome_uncertain')}
  }});
  console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
}catch(e){console.log(JSON.stringify({ok:false,status:e.message}));process.exitCode=1;}
finally{session?.close();}
