// Inspect by default. Apply only under an existing explicit draft-edit mandate.
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {inspectOrApplySubstackDraft} from '../lib/substack-draft-navigation.js';
const {values:v}=parseArgs({options:{artifact:{type:'string'},url:{type:'string'},browser:{type:'string'},tab:{type:'string'},apply:{type:'boolean'},'expected-current-sha256':{type:'string'}}});
const s=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
try{
 const artifact=JSON.parse(readFileSync(v.artifact,'utf8'));
 console.log(JSON.stringify(await inspectOrApplySubstackDraft({session:s,browserId:v.browser,tabId:Number(v.tab),url:v.url,artifact,apply:v.apply,expectedCurrentSha256:v['expected-current-sha256']}),null,2));
}catch(e){console.error(e.message);process.exitCode=1}
finally{s.close()}
