// CLI slice of the existing Ubikia #45 packet. A dedicated gateway
// session is used so the bounded subscription cannot disturb other clients.
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {observePublicationFromBrowser} from '../lib/publication-navigation-observer.js';
import {planFromSubstackArtifact,substackCandidate,observeSubstackPublication,reconcileSubstackObservation} from '../../../ubikia/src/publication/substack-observer.js';
let s;
try{
 const {values:v}=parseArgs({options:{artifact:{type:'string'},draft:{type:'string'},browser:{type:'string'},tab:{type:'string'},'wait-ms':{type:'string'},reconcile:{type:'boolean'},ledger:{type:'string'}}});
 if(v.ledger&&!v.reconcile)throw Error('ledger_requires_reconcile');
 const artifact=JSON.parse(readFileSync(v.artifact,'utf8'));
 const plan=planFromSubstackArtifact(artifact,v.draft);
 s=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
 const result=await observePublicationFromBrowser({session:s,browserId:v.browser,draftTabId:Number(v.tab),
  waitMs:Number(v['wait-ms']??0),candidateOf:url=>substackCandidate(plan,url),observe:url=>observeSubstackPublication(plan,url)});
 if(result.status!=='verified'){console.log(JSON.stringify(result,null,2));}
 else{
  const {entry,navigation}=result;
  const receipt=v.reconcile?await reconcileSubstackObservation(result,v.ledger?{ledgerPath:v.ledger}:{}):null;
  console.log(JSON.stringify({status:'verified',id:entry.id,url:entry.url,title:entry.title,published_at:entry.published_at,
    body_html_sha256:entry.evidence.body_html_sha256,source:entry.source,navigation,
    reconciled:!!receipt,changed:receipt?.changed??false,entry_count:receipt?.entry_count??null,submitted:false},null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1}
finally{s?.close()}
