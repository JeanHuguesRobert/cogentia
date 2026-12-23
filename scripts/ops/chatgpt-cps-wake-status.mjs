#!/usr/bin/env node
/** Read-only operational preflight for durable ChatGPT CPS return wakes. */
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {listChatgptCpsWakes} from '../lib/chatgpt-cps-wake-consumer.js';
import {listChatgptCpsNextSteps} from '../lib/chatgpt-cps-next-step.js';
import {listAssignedChatgptCpsContinuations} from '../lib/chatgpt-cps-assigned-dispatch.js';
const path='/var/lib/cogentia/cop/john-root-v1.sqlite';
if(process.argv.length!==3||process.argv[2]!=='--status'){
  console.error('Usage: node scripts/ops/chatgpt-cps-wake-status.mjs --status');
  process.exitCode=2;
}else{
  const opened=openExistingJohnCopStore(path);
  if(!opened.ok){console.error(JSON.stringify({ok:false,error:opened.error}));process.exit(1);}
  const store=opened.store;
  try{
    const ref='mandate:jhn:john-root';
    const mandate=resolveMandate(store,ref);
    const auth=mandate?evaluateMandate(store,{
      mandate_ref:ref,version_pin:mandate.version,
      expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn',
      capability:'browser.chatgpt.turn',
    }):{granted:false};
    const all=store.replay();
    const declarations=all.filter(e=>e.payload?.profile==='cop/continuation'&&
      e.payload?.continuation?.provider==='chatgpt'&&
      e.payload?.continuation?.channel==='browser').length;
    const browserIds=new Set(all.filter(e=>e.payload?.profile==='cop/continuation'&&
      e.payload?.continuation?.provider==='chatgpt'&&
      e.payload?.continuation?.channel==='browser')
      .map(e=>e.payload.continuation.continuation_id));
    const returned=all.filter(e=>e.payload?.profile==='cop.continuation-result/v1'&&
      e.payload.phase==='returned'&&browserIds.has(e.payload.continuation_id)).length;
    const wakes=all.filter(e=>e.payload?.profile==='cop.continuation-scheduler-wake/v1').length;
    const processed=all.filter(e=>e.payload?.profile==='cop.continuation-dispatch/v1'&&
      e.payload.phase==='handler_completed').length;
    const pending=listChatgptCpsWakes(store,{limit:100});
    const nextCandidates=listChatgptCpsNextSteps(store,{limit:100});
    const assigned=listAssignedChatgptCpsContinuations(store,{limit:100});
    console.log(JSON.stringify({ok:true,mode:'read_only',journal:'canonical-jhn-cop',
      mandate:{version:mandate?.version||null,browser_turn_scope:auth.granted===true},
      counts:{chatgpt_declarations:declarations,chatgpt_returned_events:returned,
        wake_events:wakes,consumer_completed_events:processed,
        pending_wakes:pending.filter(x=>x.status==='pending').length,
        reconciliation_required:pending.filter(x=>x.status==='needs_reconciliation').length,
        next_step_candidates:nextCandidates.filter(x=>x.status==='pending_admission').length,
        next_step_reconciliation_required:nextCandidates.filter(x=>x.status==='needs_reconciliation').length,
        assigned_ready:assigned.filter(x=>x.status==='ready').length,
        assigned_reconciliation_required:assigned.filter(x=>x.status==='needs_reconciliation').length},
      pending:pending.slice(0,15).map(x=>({continuation_id:x.continuation_id,status:x.status})),
      next_steps:nextCandidates.slice(0,15),
      assigned:assigned.slice(0,15),
      note:'No browser or model execution; no new COP effects.'},null,2));
  }finally{opened.close()}
}
