#!/usr/bin/env node
/** #375: private owner-side adapter, using the existing continuation store.
 * No server, provider dispatch, new mandate, publication, or authority
 * assertion in the browser payload. Invoke through the existing authorized
 * host/agent route. The pilot has an explicit principal and book scope.
 */
import fs from 'node:fs';
import path from 'node:path';
import {continuationDatabasePath,createContinuationSqliteRepository} from '../lib/continuation-sqlite-repository.mjs';
import {receiveEditorialBatch,inspectEditorialBatch} from '../lib/living-book-factory/editorial-intake.mjs';
import {readEditorialResults} from '../lib/living-book-factory/editorial-result.mjs';
import {prepareEditorialWork} from '../lib/living-book-factory/editorial-source-resolution.mjs';
import {readerProfiles,editorialContext} from '../lib/living-book-factory/editorial-profiles.mjs';
const fail=status=>{console.log(JSON.stringify({ok:false,status}));process.exitCode=1;};
const args=process.argv.slice(2);
if(args.length!==5||!['receive','inspect','prepare','results'].includes(args[0])||args[1]!=='--registry'||args[3]!=='--book'||!/^[-a-z0-9]+$/.test(args[4])){
 fail('usage: receive|inspect|prepare|results --registry <existing .cogentia.json> --book <profile-id> (batch or {continuation_id} on stdin)');
}else{
 let repo;
 try{
  const registry=fs.realpathSync(args[2]);
  if(path.basename(registry)!=='.cogentia.json'||!fs.statSync(registry).isFile())
   throw Error('existing_registry_required');
  const config=JSON.parse(fs.readFileSync(registry,'utf8'));
  if(!Array.isArray(config.repos)||!config.repos.some(x=>x.name==='cogentia'))
   throw Error('invalid_registry');
  const root=path.dirname(registry), db=continuationDatabasePath(root);
  if(!fs.existsSync(db)||!fs.statSync(db).isFile())throw Error('existing_continuation_store_required');
  const raw=fs.readFileSync(0,'utf8');
  if(Buffer.byteLength(raw)>2*1024*1024)throw Error('batch_too_large');
  const batch=JSON.parse(raw);
  repo=createContinuationSqliteRepository({registryRoot:root,dbPath:db});
  const profile=readerProfiles(registry,[args[4]])[0],context=editorialContext(profile);
  const result=args[0]==='results'?readEditorialResults(batch,{repository:repo,profile}):args[0]==='prepare'
    ? (/^ctn_proposal_[a-f0-9]{64}$/.test(batch?.continuation_id||'')
       ?prepareEditorialWork({registry,repository:repo,id:batch.continuation_id,book:args[4]})
       :{ok:false,status:'invalid_continuation_id'})
    :(args[0]==='receive'?receiveEditorialBatch:inspectEditorialBatch)(batch,{repository:repo,context});
  console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
 }catch(error){fail(['existing_registry_required','invalid_registry','existing_continuation_store_required','batch_too_large'].includes(error.message)?error.message:'editorial_intake_failed');}
 finally{repo?.close();}
}
