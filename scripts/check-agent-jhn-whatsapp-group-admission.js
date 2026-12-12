import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './lib/agent-jhn-whatsapp/config.js';
import { handleInbound } from './lib/agent-jhn-whatsapp/pipeline.js';
import { evaluatePolicy } from './lib/agent-jhn-whatsapp/policy.js';
import { normalizeInboundEvent } from './lib/agent-jhn-whatsapp/inbound-normalizer.js';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'group-admission-'));
const target='12345@g.us', other='99999@g.us';
const event=(jid,text='John John, urgence, test private fixture')=>({key:{id:'fixture',remoteJid:jid,participant:'123@s.whatsapp.net'},message:{conversation:text}});
function config(extra={}){return loadConfig({AGENT_JHN_WHATSAPP_STATE_DIR:root,AGENT_JHN_WHATSAPP_ALLOWED_SELF_JID:'123@s.whatsapp.net',AGENT_JHN_WHATSAPP_SEND_ENABLED:'true',...extra});}
let observations=0;
const options={observeGroupLocal:async n=>{assert.equal(n.remote_jid,target);observations++;},transport:{sendTyping:()=>assert.fail('presence'),sendText:()=>assert.fail('send')},enableCognitiveSynthesis:true,includeDraftText:true};
try {
 const disabled=await handleInbound(event(target),config(),options);
 assert.equal(disabled.policy.rule_id,'policy.group_disabled');assert.equal(disabled.draft,null);assert.equal(observations,0);
 const explicit={AGENT_JHN_WHATSAPP_GROUPS_ENABLED:'true',AGENT_JHN_WHATSAPP_GROUP_POLICIES_JSON:JSON.stringify({[target]:'observe'}),AGENT_JHN_WHATSAPP_GRANT_SCOPE:'self_and_groups'};
 const cfg=config(explicit);
 const rejected=await handleInbound(event(other),cfg,options);assert.equal(rejected.policy.rule_id,'policy.group_mode_disabled');assert.equal(observations,0);
 const observed=await handleInbound(event(target),cfg,options);assert.equal(observed.group_observation,'local_observer_completed');assert.equal(observed.policy.allow_send,false);assert.equal(observed.draft,null);assert.equal(observed.outbound,null);assert.equal(observations,1);
 assert.equal(evaluatePolicy(normalizeInboundEvent(event(target)),cfg,{emergency:{hit:true}}).allow_send,false);
 assert.equal(cfg.usage_grant.permissions.includes('send_group_when_policy_allows'),false);
 for(const c of [config({...explicit,AGENT_JHN_WHATSAPP_GRANT_REVOKED:'true'}),config({...explicit,AGENT_JHN_WHATSAPP_GRANT_SCOPE:'self_only'})]){const r=await handleInbound(event(target),c,options);assert.equal(r.policy.decision,'reject');assert.equal(r.outbound,null);}
 assert.equal(observations,1);
 assert.equal(fs.readdirSync(path.join(root,'raw-private')).length,0);
 assert.equal(fs.existsSync(path.join(root,'conversations')),false);
 assert.equal(fs.readdirSync(path.join(root,'outbox','pending')).length,0);
 assert.equal(JSON.stringify(observed).includes(target),false);
 console.log('PASS group admission: explicit exact group, revoked/scope refusal, silent local hook, no raw storage or outbound');
} finally {fs.rmSync(root,{recursive:true,force:true});}
