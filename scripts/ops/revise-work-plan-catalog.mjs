#!/usr/bin/env node
/** Authoring route only; does not contact COP or authorize a work. */
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,mkdirSync,rmdirSync,unlinkSync,statSync} from 'node:fs';
import {reviseWorkPlanCatalog} from '../lib/work-plan-catalog.js';
const args=process.argv.slice(2);
const digest=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
if(args.length!==3||!/^sha256:[a-f0-9]{64}$/.test(args[2])){
 console.error('Usage: node scripts/ops/revise-work-plan-catalog.mjs CATALOG NEXT_ACTIVE_JSON EXPECTED_FILE_SHA256');
 process.exit(2);
}
const [file,next,expected]=args,lock=file+'.lock',tmp=file+'.'+randomUUID()+'.tmp';
let acquired=false;
try{
 mkdirSync(lock,{mode:0o700});acquired=true;
 const before=readFileSync(file);
 if(digest(before)!==expected)throw Error('work_plan_catalog_changed');
 const catalog=reviseWorkPlanCatalog(JSON.parse(before),JSON.parse(readFileSync(next)));
 const bytes=Buffer.from(JSON.stringify(catalog,null,2)+'\n');
 if(bytes.length>1024*1024)throw Error('work_plan_catalog_too_large');
 writeFileSync(tmp,bytes,{flag:'wx',mode:statSync(file).mode&0o600});
 if(digest(readFileSync(file))!==expected)throw Error('work_plan_catalog_changed');
 renameSync(tmp,file);
 console.log(JSON.stringify({ok:true,file_sha256:digest(bytes),active:catalog.active.length,superseded:catalog.superseded.length}));
}catch(e){console.error(e.message);process.exitCode=1}
finally{if(acquired){try{unlinkSync(tmp)}catch{};rmdirSync(lock)}}
