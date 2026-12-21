import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {inspectOwnFacebookComment} from '../lib/facebook-comment-observer.js';
import {prepareOwnCommentReconciliation} from '../../../ubikia/src/publication/own-comment-observer.js';

let session;
try{
 const {values:v}=parseArgs({options:{plan:{type:'string'},browser:{type:'string'},tab:{type:'string'},prior:{type:'string'}}});
 if(!v.plan||!v.browser||!v.tab)throw Error('usage: --plan FILE --browser INSTANCE --tab ID [--prior JSONL]');
 const plan=JSON.parse(readFileSync(v.plan,'utf8'));
 const prior=v.prior?readFileSync(v.prior,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s)):null;
 session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
 const observation=await inspectOwnFacebookComment({session,browserId:v.browser,tabId:Number(v.tab),plan});
 console.log(JSON.stringify({observation,...(prior&&observation.status==='verified'?{
  reconciliation:prepareOwnCommentReconciliation(observation,prior)}:{})},null,2));
}catch(e){console.error(e.message);process.exitCode=1}
finally{session?.close()}
