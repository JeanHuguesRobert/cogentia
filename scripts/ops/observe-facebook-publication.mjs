import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {observeFacebookPublicationFromBrowser} from '../lib/facebook-publication-observer.js';
import {validateFacebookObservationPlan,reconcileFacebookObservation} from '../../../ubikia/src/publication/facebook-observer.js';
let session;
try{
 const {values:v}=parseArgs({options:{plan:{type:'string'},browser:{type:'string'},tab:{type:'string'},'wait-ms':{type:'string'},reconcile:{type:'boolean'},ledger:{type:'string'}}});
 if(v.ledger&&!v.reconcile)throw Error('ledger_requires_reconcile');
 const plan=validateFacebookObservationPlan(JSON.parse(readFileSync(v.plan,'utf8')));
 session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
 const result=await observeFacebookPublicationFromBrowser({session,browserId:v.browser,draftTabId:Number(v.tab),plan,waitMs:Number(v['wait-ms']??0)});
 if(result.status!=='verified')console.log(JSON.stringify(result,null,2));
 else{
  const {entry,navigation}=result;
  const receipt=v.reconcile?await reconcileFacebookObservation(result,v.ledger?{ledgerPath:v.ledger}:{}):null;
  console.log(JSON.stringify({status:'verified',id:entry.id,url:entry.url,published_text_sha256:entry.evidence.published_text_sha256,
   preview_destination:entry.evidence.preview_destination,correlation:entry.evidence.correlation,source:entry.source,navigation,
   reconciled:!!receipt,changed:receipt?.changed??false,entry_count:receipt?.entry_count??null,submitted:false},null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1}
finally{session?.close()}
