#!/usr/bin/env node
// #375: one bounded ONA reconciliation cycle. No independent scheduler.
// The local job declaration enrolls owner browsers; the reader's explicit
// queue flag is the request for reception, not a mandate to edit/publish.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {collectEditorialOutbox} from '../lib/living-book-factory/editorial-navigation.mjs';
import {readerProfiles,matchReader,legacyEditorialProfiles,editorialContext} from '../lib/living-book-factory/editorial-profiles.mjs';
import {continuationDatabasePath,createContinuationSqliteRepository} from '../lib/continuation-sqlite-repository.mjs';
import {readEditorialResults} from '../lib/living-book-factory/editorial-result.mjs';
import {receiveEditorialBatch} from '../lib/living-book-factory/editorial-intake.mjs';
const endpoint='ws://127.0.0.1:8776/assistant';
const deferred=new Set(['outbox_unavailable','receipt_return_pending','receipt_return_incomplete','result_return_pending']);
function errorCode(e){
  if(e?.code===-32026)return 'tab_busy';
  if(e?.code===-32020||e?.code===-32021)return 'browser_unavailable';
  if(String(e?.message).includes('timeout'))return 'timeout';
  return 'operation_failed';
}
export async function reconcileEditorialOutboxes({session,browserIds,receive,readResults,profiles=legacyEditorialProfiles,collect=collectEditorialOutbox}={}){
  const summary={browsers:0,reader_tabs:0,received:0,returned:0,deferred:0,errors:0,unavailable:0};
  const known=await session.call('browser.instances');
  // No fallback to active or unregistered browsers. No other tab content read.
  const available=new Set(known.browsers.filter(x=>x.registered===true).map(x=>x.browser_instance_id));
  await Promise.all(browserIds.map(async browserId=>{
    if(!available.has(browserId)){summary.unavailable++;return;}
    summary.browsers++;
    let tabs;
    try{tabs=(await session.call('tabs.list',{browser_instance_id:browserId})).tabs;}
    catch{summary.unavailable++;return;}
    const readers=tabs.filter(t=>Number.isInteger(t.id)&&matchReader(t.url,profiles));
    summary.reader_tabs+=readers.length;
    // Outboxes are shared by tabs of the same book and origin, not across origins.
    for(const profile of profiles){
      const candidates=readers.filter(t=>matchReader(t.url,profiles)===profile);
      const tab=candidates.find(t=>t.active)||candidates[0];
      if(!tab)continue;
      try{
        const r=await collect({session,browserId,tabId:tab.id,expectedUrl:tab.url,receive,readResults,profiles});
        summary.received+=r.received||0;summary.returned+=r.returned||0;
        if(r.results_available){summary.results_available=(summary.results_available||0)+r.results_available;summary.results_returned=(summary.results_returned||0)+(r.results_returned||0);}
        if(r.progress_available){summary.progress_available=(summary.progress_available||0)+r.progress_available;summary.progress_returned=(summary.progress_returned||0)+(r.progress_returned||0);}
        if(!r.ok){if(deferred.has(r.status))summary.deferred++;else summary.errors++;}
      }catch(e){if(['tab_busy','browser_unavailable','timeout'].includes(errorCode(e)))summary.deferred++;else summary.errors++;}
    }
  }));
  return summary;
}
export async function runScheduledHeartbeat({args=[],openSession=createGatewaySession}={}){
  const started=Date.now();
  let session,repo;
  try{
    // All scope is provided by the trusted local job, not by the page.
    const [registry,...scope]=args;
    const bookArg=scope.find(a=>a.startsWith('--books='));
    const browserIds=scope.filter(a=>a!==bookArg);
    const books=bookArg?bookArg.slice(8).split(','):['capable'];
    if(!registry||!path.isAbsolute(registry)||browserIds.length<1||browserIds.length>4||
       browserIds.some(x=>!/^[-a-zA-Z0-9_]{1,80}$/.test(x))||
       new Set(browserIds).size!==browserIds.length)throw Error('explicit_local_scope_required');
    const configPath=fs.realpathSync(registry),root=path.dirname(configPath);
    if(path.basename(configPath)!=='.cogentia.json'||!JSON.parse(fs.readFileSync(configPath,'utf8')).repos?.some(x=>x.name==='cogentia'))
      throw Error('existing_registry_required');
    const db=continuationDatabasePath(root);
    if(!fs.existsSync(db)||!fs.statSync(db).isFile())throw Error('existing_continuation_store_required');
    const profiles=bookArg?readerProfiles(configPath,books):legacyEditorialProfiles;
    session=await openSession(endpoint,{timeoutMs:4000});
    const detail=await reconcileEditorialOutboxes({session,browserIds,profiles,receive:(batch,profile)=>{
      repo??=createContinuationSqliteRepository({registryRoot:root,dbPath:db});
      return receiveEditorialBatch(batch,{repository:repo,context:editorialContext(profile)});
    },readResults:(requests,profile)=>{
      repo??=createContinuationSqliteRepository({registryRoot:root,dbPath:db});
      return readEditorialResults(requests,{repository:repo,profile});
    }});
    return {ok:detail.errors===0,exitCode:detail.errors===0?0:1,event:'editorial.outbox.reconciled.v1',
      detail:{...detail,duration_ms:Date.now()-started}};
  }catch(e){return {ok:false,exitCode:1,error:['explicit_local_scope_required','existing_registry_required','existing_continuation_store_required'].includes(e.message)?e.message:'editorial_cycle_unavailable'};}
  finally{repo?.close();session?.close();}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const r=await runScheduledHeartbeat({args:process.argv.slice(2)});
  console.log(JSON.stringify(r));process.exitCode=r.exitCode;
}
