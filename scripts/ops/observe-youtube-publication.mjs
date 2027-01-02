// Ubikia #45: same bounded browser observer and existing Ubikia recorder.
// The plan must originate from the actual prepared Studio video, not a title search.
import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {observePublicationFromBrowser} from '../lib/publication-navigation-observer.js';
import {validateYouTubeObservationPlan,observeYouTubePublication} from '../../../ubikia/src/publication/youtube-observer.js';
import {recordYouTubePublication} from '../../../ubikia/src/audible/record-publication.js';
let session;
try{
 const {values:v}=parseArgs({options:{plan:{type:'string'},browser:{type:'string'},tab:{type:'string'},'wait-ms':{type:'string'},artifact:{type:'string'},handoff:{type:'string'},reconcile:{type:'boolean'},ledger:{type:'string'},slug:{type:'string'}}});
 if(!v.plan||!v.browser||!v.tab||(v.reconcile&&(!v.artifact||!v.handoff))||(!v.reconcile&&(v.ledger||v.artifact||v.slug||v.handoff)))throw Error('youtube_observer_arguments_invalid');
 const plan=validateYouTubeObservationPlan(JSON.parse(await readFile(v.plan,'utf8')));
 const url='https://youtu.be/'+plan.video_id;
 let source=null;
 if(v.reconcile){
  const h=JSON.parse(await readFile(v.handoff,'utf8'));
  const manifest=JSON.parse(await readFile(path.join(v.artifact,'manifest.json'),'utf8'));
  const pkg=JSON.parse(await readFile(path.join(v.artifact,'youtube-package.json'),'utf8'));
  if(h.schema!=='ubikia.browser-publication-handoff.v1'||h.media?.sha256!==plan.video_sha256||
     h.metadata?.title!==plan.title||!/^[a-f0-9]{64}$/.test(h.source?.sha256||'')||
     h.source.sha256!==manifest.source_sha256||h.source.sha256!==pkg.provenance?.source_sha256)
    throw Error('youtube_handoff_provenance_conflict');
  if(h.source.kind==='facebook_snapshot'){
   const snapshot=await readFile(path.join(v.artifact,'source.md'));
   if(h.source.url!==pkg.source_url||
      !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(?:pfbid[A-Za-z0-9]+|[0-9]+)$/.test(h.source.url||'')||
      createHash('sha256').update(snapshot).digest('hex')!==h.source.sha256)
     throw Error('youtube_handoff_source_conflict');
   source={kind:'facebook_snapshot',url:h.source.url,sha256:h.source.sha256};
  }else{
   if(!/^[\w.-]+\/[\w.-]+$/.test(h.source.repository||'')||!h.source.path||
      !/^[a-f0-9]{40}$/.test(h.source.commit||''))throw Error('youtube_handoff_source_invalid');
   source={repository:h.source.repository,path:h.source.path,commit:h.source.commit,source_sha256:h.source.sha256};
  }
 }

 const candidateOf=value=>{
  try{
   const u=new URL(value);
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   if((u.hostname==='youtu.be'&&u.pathname==='/'+plan.video_id)||
      (['www.youtube.com','youtube.com'].includes(u.hostname)&&u.pathname==='/watch'&&u.searchParams.get('v')===plan.video_id)||
      (u.hostname==='studio.youtube.com'&&u.pathname==='/video/'+plan.video_id+'/edit'))return url;
  }catch{}
  return null;
 };
 session=await createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:10000});
 const result=await observePublicationFromBrowser({session,browserId:v.browser,draftTabId:Number(v.tab),
  waitMs:Number(v['wait-ms']??0),candidateOf,boundCandidate:url,observe:()=>observeYouTubePublication(plan)});
 if(result.status!=='verified'||!v.reconcile)console.log(JSON.stringify({...result,submitted:false,reconciled:false},null,2));
 else{
  // The recorder rechecks the local package and the public evidence at write time.
  const receipt=await recordYouTubePublication({outputDirectory:v.artifact,url,visibility:'public',
   recordedBy:'Ubikia — observation of author publication',publicObservationPlan:plan,source,
   ...(v.ledger?{ledgerPath:v.ledger}:{}),...(v.slug?{slug:v.slug}:{})});
  console.log(JSON.stringify(receipt.status==='waiting'?{...receipt,reconciled:false,submitted:false}:
   {status:'verified',id:receipt.ledger?.entry?.id,url:receipt.url,published_at:receipt.published_at,
    reconciled:true,changed:receipt.ledger?.changed??false,submitted:false},null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1}
finally{session?.close()}
