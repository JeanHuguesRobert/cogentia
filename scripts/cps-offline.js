#!/usr/bin/env node
// Portable CPS entrypoint: deliberately does not load the full application CLI.
import path from 'node:path';
import {parseArgs} from 'node:util';
import {openCpsArchive,offlineCpsWorkControl} from './lib/cps-artifact-source.js';
import {reconcilePublicCpsBaseline} from './lib/cps-public-context.js';
try {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    'archive-root':{type:'string'},'expected-checkpoint':{type:'string'},'expected-source':{type:'string'},'public-projection':{type:'string'},review:{type:'string'},evidence:{type:'string'},acquired:{type:'string'},next:{type:'string'},blocker:{type:'string'},handler:{type:'string'},json:{type:'boolean'},
  }});
  const [op,ref]=positionals;
  if(positionals.length!==2||!['resume','park','handoff','reconcile'].includes(op))throw Error('Usage: cps-offline.js resume|park|handoff|reconcile owner/repo#N [--archive-root path] [--evidence artifact-ref --acquired TEXT --next TEXT]');
  if(op==='resume'&&['evidence','acquired','next','blocker','handler'].some(k=>values[k]!==undefined))throw Error('offline resume is read-only');
  const reviewKeys=['expected-checkpoint','expected-source','public-projection','review'];
  if(op!=='reconcile'&&reviewKeys.some(k=>values[k]!==undefined))throw Error('reconciliation options require reconcile');
  if(op==='reconcile'&&(['evidence','acquired','next','blocker','handler'].some(k=>values[k]!==undefined)||reviewKeys.some(k=>!values[k])))throw Error('reconcile requires exact checkpoint, source, public projection and review');
  const archive=await openCpsArchive(values['archive-root']?path.resolve(values['archive-root']):undefined,{readOnly:op==='resume'});
  const r=op==='reconcile'?reconcilePublicCpsBaseline(archive,{ref,expected_checkpoint:values['expected-checkpoint'],expected_source:values['expected-source'],public_projection:values['public-projection'],review:values.review}):offlineCpsWorkControl(archive,{op,ref,acquired:values.acquired,next:values.next,blocker:values.blocker,handler:values.handler,evidenceRef:values.evidence});
  console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=2;
} catch(e){console.error(e.message);process.exitCode=1;}
