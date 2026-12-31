#!/usr/bin/env node
/** Read-only route discovery; never mints a grant or attempts privileged run. */
import {readFileSync} from 'node:fs';
import net from 'node:net';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {decideFractaExecutionRoute} from '../lib/fracta-execution-route.js';
const status=readFileSync('/proc/self/status','utf8');
const no_new_privs=/^NoNewPrivs:\s*1$/m.test(status);
const normal={reachable:true,identity:process.getuid?.(),no_new_privs};
let broker={reachable:false};
try{
 const response=await new Promise((resolve,reject)=>{
  const sock=net.createConnection('/run/cogentia-super/broker.sock');let data='';
  sock.setTimeout(1500,()=>sock.destroy(Error('broker_timeout')));
  sock.on('connect',()=>sock.write('{"op":"status"}\n'));
  sock.on('data',chunk=>data+=chunk);
  sock.on('end',()=>resolve(JSON.parse(data.trim())));
  sock.on('error',reject);
 });
 broker={reachable:response?.error==='unsupported_operation',safe_probe_result:response?.error||'unknown'};
}catch(e){broker={reachable:false,reason:e.code||'broker_unreachable'}}
// Reuse the canonical read-only authority review; do not mistake a failed
// review or an unrequested admission for a refusal or a missing mandate.
let standing_authority={ok:false,error:'authority_review_unavailable'};
try {
 const review=spawnSync(process.execPath,[fileURLToPath(new URL('./jhn-standing-authority-report.mjs',import.meta.url))],{encoding:'utf8',timeout:5000,maxBuffer:1024*1024});
 const r=JSON.parse(review.stdout);
 if(r.ok===true) standing_authority={ok:true,version:r.version,
  administrative_mandate_active_in_reviewed_store:r.administrative_mandate_active_in_reviewed_store,
  independent_root_custody_status:r.independent_root_custody_status,effect_admission_status:r.effect_admission_status,
  standing_operations:r.standing_operations};
 else standing_authority={ok:false,error:r.error||'authority_review_unavailable'};
}catch{}
const route=decideFractaExecutionRoute({requires_root:true,normal,super_broker:broker,standing_authority});
console.log(JSON.stringify({normal,super_broker:broker,standing_authority,
 authority:{issuer_verified:false,payload_bound:false,budget_reserved:false},decision:route}));
