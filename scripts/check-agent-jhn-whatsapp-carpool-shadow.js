import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './lib/agent-jhn-whatsapp/config.js';
import { handleInbound } from './lib/agent-jhn-whatsapp/pipeline.js';
import { extractCarpool, createCarpoolShadow } from './lib/agent-jhn-whatsapp/carpool-shadow.js';

const root=fs.mkdtempSync(path.join(os.tmpdir(),'carpool-shadow-'));
const group='12345@g.us', other='98765@g.us';
let clock=Date.parse('2026-12-12T10:00:00Z');
const at=new Date(clock).toISOString();
const shadow=createCarpoolShadow({now:()=>clock});
const cfg=loadConfig({AGENT_JHN_WHATSAPP_STATE_DIR:root,AGENT_JHN_WHATSAPP_ALLOWED_SELF_JID:'100@s.whatsapp.net',AGENT_JHN_WHATSAPP_SEND_ENABLED:'true',AGENT_JHN_WHATSAPP_GROUPS_ENABLED:'true',AGENT_JHN_WHATSAPP_GROUP_POLICIES_JSON:JSON.stringify({[group]:'observe'}),AGENT_JHN_WHATSAPP_GRANT_SCOPE:'self_and_groups'});
const originalFetch=globalThis.fetch;
globalThis.fetch=()=>assert.fail('unexpected external fetch');
const results=[];
async function message(id,author,text,remoteJid=group) {
  let projection='not_admitted';
  const r=await handleInbound({key:{id,participant:author+'@s.whatsapp.net',remoteJid},message:{conversation:text},messageTimestamp:at},cfg,{now:at,enableCognitiveSynthesis:true,observeGroupLocal:async n=>{projection=shadow.observe(n);},transport:{sendTyping:()=>assert.fail('unexpected presence'),sendText:()=>assert.fail('unexpected send')}});
  assert.equal(r.draft,null);assert.equal(r.outbound,null);assert.equal(r.policy.allow_send,false);
  results.push(projection);return projection;
}
try {
  assert.equal(await message('o1','101','Je propose Corte → Bastia demain à 8h, 2 places'),'offer');
  assert.equal(await message('q1','102','Je cherche de Corte à Bastia demain entre 7h30 et 8h30'),'request');
  assert.equal(await message('q2','103','Je cherche de Bastia à Corte demain à 8h'),'request');
  assert.equal(await message('q3','104','Je cherche de Corte à Bastia demain à 11h'),'request');
  assert.equal(await message('q4','105','Je cherche de Corte à Calvi demain à 8h'),'request');
  assert.equal(await message('q5','106','Je cherche de Corte à Bastia demain à 8h, 3 places'),'request');
  assert.equal(await message('q6','101','Je cherche de Corte à Bastia demain à 8h'),'request');
  assert.equal(await message('q7','107','Je cherche de Corte à Bastia demain à 8h',other),'not_admitted');
  assert.equal(await message('o2','108','Je propose Corte vers Calvi demain à 9h, 2 places'),'offer');
  assert.equal(await message('q8','109','Je cherche de Corte à Calvi demain à 9h'),'request');
  assert.equal(await message('a1','110','Je pars de Corte à Bastia demain vers 8h'),'review');
  assert.equal(await message('a2','111','Je cherche de Corte à Bastia à 8h'),'review');
  assert.equal(await message('a3','112','Je cherche de Corte à Bastia demain matin'),'review');
  assert.equal(await message('i1','113','Bonjour à tous !'),'irrelevant');
  assert.equal(await message('q1','102','Je cherche de Corte à Bastia demain entre 7h30 et 8h30'),'duplicate');
  const before=shadow.snapshot();
  assert.deepEqual(before.candidates,[{offer_ref:'o1',request_ref:'q1',kind:'candidate_only'},{offer_ref:'o2',request_ref:'q8',kind:'candidate_only'}]);
  assert.equal(await message('c1','101','Finalement annulé !'),'change_review');
  const after=shadow.snapshot();
  assert.deepEqual(after.candidates,[{offer_ref:'o2',request_ref:'q8',kind:'candidate_only'}]);
  assert.equal(after.review_pending,2);
  clock=Date.parse('2026-12-13T12:00:00Z');
  const expired=shadow.snapshot();
  assert.equal(expired.active,0);assert.equal(expired.candidates.length,0);assert.equal(expired.review_pending,0);
  assert.equal(extractCarpool('Je propose Corte → Bastia le 31/02/2027 à 8h, 2 places',at).kind,'review');
  assert.equal(extractCarpool('Je propose Corte → Bastia demain à 25h, 2 places',at).kind,'review');
  assert.equal(extractCarpool('Je propose Corte → Bastia le 13/12/2026 à 8h, 2 places',at).date,'2026-12-13');
  assert.equal(extractCarpool('Je propose Corte → Bastia demain à 8h, 2 places','2026-12-12T23:30:00Z').date,'2026-12-14');
  assert.equal(fs.readdirSync(path.join(root,'raw-private')).length,0);
  assert.equal(fs.existsSync(path.join(root,'conversations')),false);
  assert.equal(fs.readdirSync(path.join(root,'outbox','pending')).length,0);
  // A bounded projection must not offer apparently reliable matches after
  // capacity is exceeded, because corrections may have been missed.
  const small=createCarpoolShadow({now:()=>Date.parse(at),maxRecords:1});
  const local=(id,text)=>({group_id:'fixture',author_jid:'author',platform_message_id:id,observed_at:at,text});
  assert.equal(small.observe(local('a','Je propose Corte → Bastia demain à 8h, 2 places')),'offer');
  assert.equal(small.observe(local('b','Annulé')),'capacity_limit');
  assert.equal(small.snapshot().coverage_complete,false);
  assert.equal(small.snapshot().candidates.length,0);
  console.log(JSON.stringify({ok:true,fixture_messages:results.length,results:before.stats,matched_candidates_before_change:before.candidates.length,matched_candidates_after_change:after.candidates.length,expired_records:expired.stats.expired,remaining_after_expiry:expired.active,external_calls:0,group_sends:0,raw_files:0},null,2));
}finally{globalThis.fetch=originalFetch;fs.rmSync(root,{recursive:true,force:true});}
