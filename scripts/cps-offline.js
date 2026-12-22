#!/usr/bin/env node
// Portable CPS entrypoint: deliberately does not load the full application CLI.
import path from 'node:path';
import {parseArgs} from 'node:util';
import {openCpsArchive,offlineCpsWorkControl} from './lib/cps-artifact-source.js';
try {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    'archive-root':{type:'string'},evidence:{type:'string'},acquired:{type:'string'},next:{type:'string'},blocker:{type:'string'},handler:{type:'string'},json:{type:'boolean'},
  }});
  const [op,ref]=positionals;
  if(positionals.length!==2||!['resume','park','handoff'].includes(op))throw Error('Usage: cps-offline.js resume|park|handoff owner/repo#N [--archive-root path] [--evidence artifact-ref --acquired TEXT --next TEXT]');
  if(op==='resume'&&['evidence','acquired','next','blocker','handler'].some(k=>values[k]!==undefined))throw Error('offline resume is read-only');
  const archive=await openCpsArchive(values['archive-root']?path.resolve(values['archive-root']):undefined,{readOnly:op==='resume'});
  const r=offlineCpsWorkControl(archive,{op,ref,acquired:values.acquired,next:values.next,blocker:values.blocker,handler:values.handler,evidenceRef:values.evidence});
  console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=2;
} catch(e){console.error(e.message);process.exitCode=1;}
