#!/usr/bin/env node
/** Local operator / machine read surface; no mutation, no implicit disclosure. */
import {readNasaWork} from '../lib/nasa-work-projection.js';
const args=process.argv.slice(2);
const usage='Usage: node scripts/ops/nasa-work.mjs --work PATH --root PATH [--packet packet:REF] [--limit N]';
const opts={};
for(let i=0;i<args.length;i+=2){
  const key={'--work':'workPath','--root':'rootPath','--packet':'packet_ref','--limit':'limit'}[args[i]];
  if(!key||!args[i+1]){console.error(usage);process.exit(2)}
  opts[key]=key==='limit'?Number(args[i+1]):args[i+1];
}
opts.workPath??=process.env.COGENTIA_JHN_WORK_COMMISSION_STORE;
opts.rootPath??=process.env.COGENTIA_JHN_COP_STORE;
if(!opts.workPath||!opts.rootPath){console.error(usage);process.exit(2)}
const result=readNasaWork(opts);
console.log(JSON.stringify(result,null,2));
if(result.sources.work!=='available'||result.sources.root!=='available')process.exitCode=1;
