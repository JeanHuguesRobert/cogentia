// Plan is a typed revision artifact, never a request to publish.
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {inspectOrPrepareSubstackRevision,validateSubstackRevisionPlan} from '../lib/navigation-assistant/substack-publication-edit.js';
import {observeSubstackPublication,observeSubstackRevision,reconcileSubstackRevision} from '../../../ubikia/src/publication/substack-observer.js';
const {values:v}=parseArgs({options:{plan:{type:'string'},browser:{type:'string'},tab:{type:'string'},target:{type:'string'},apply:{type:'boolean'},'expected-current-sha256':{type:'string'},observe:{type:'boolean'},reconcile:{type:'boolean'},ledger:{type:'string'}}});
const plan=JSON.parse(readFileSync(v.plan,'utf8'));validateSubstackRevisionPlan(plan);
if(v.apply&&(v.observe||v.reconcile))throw Error('revision_mode_conflict');
if(v.reconcile&&!v.observe)throw Error('explicit_observation_required');
if(v.observe){
 const observed=await observeSubstackRevision(plan,plan.public_url);
 const receipt=v.reconcile&&observed.status==='verified'?await reconcileSubstackRevision(observed,{...(v.ledger?{ledgerPath:v.ledger}:{})}):null;
 console.log(JSON.stringify({status:observed.status,reason:observed.reason,id:observed.entry?.id,body_sha256:observed.entry?.evidence?.body_html_sha256,ledger_changed:receipt?.changed,submitted:false},null,2));
}else{
 const session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
 try{console.log(JSON.stringify(await inspectOrPrepareSubstackRevision({session,plan,browserId:v.browser,tabId:Number(v.tab),elementTarget:JSON.parse(readFileSync(v.target,'utf8')),apply:v.apply,expectedCurrentSha256:v['expected-current-sha256'],observePublic:p=>observeSubstackPublication(p,p.public_url)}),null,2));}finally{session.close()}
}
