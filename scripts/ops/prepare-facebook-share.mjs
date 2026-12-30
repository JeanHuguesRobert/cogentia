// One pure preparation of the existing Facebook sharing and observation plans.
import {readFileSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {prepareSubstackFacebookShare} from '../lib/navigation-assistant/facebook-publication-share.js';
import {renderCommittedSubstackDraft} from '../../../ubikia/src/publication/substack-renderer.js';
import {renderFacebookPlain} from '../../../ubikia/src/publication/facebook-renderer.js';
import {loadUserConfiguration} from '../../../ubikia/src/config/load-user-profile.js';
import {validateFacebookObservationPlan} from '../../../ubikia/src/publication/facebook-observer.js';
try{
 const {values:v}=parseArgs({options:{publication:{type:'string'},author:{type:'string'},checkout:{type:'string'},
   ledger:{type:'string'},profile:{type:'string'},commentary:{type:'string'},help:{type:'boolean'}}});
 if(v.help){console.log('Usage: node scripts/ops/prepare-facebook-share.mjs --publication substack:ID --author https://www.facebook.com/PROFILE [--checkout PATH] [--commentary MARKDOWN_FILE] [--ledger PATH] [--profile PATH]');}
 else{
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
  const ledger=JSON.parse(readFileSync(v.ledger||join(root,'ubikia/publications/ledger/publications.json'),'utf8'));
  const entry=ledger.entries.find(e=>e.id===v.publication);
  const owner=entry?.source?.repository?.split('/')[0];
  if(!v.profile&&(!owner||! /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(owner)))throw Error('publication_profile_required');
  const publicProfile=v.profile||join(root,owner,'.ubikia/profile.json');
  const configuration=await loadUserConfiguration({publicProfile});
  if(!v.profile&&configuration.config.account!==owner)throw Error('publication_profile_account_mismatch');
  const r=await prepareSubstackFacebookShare({ledger,publicationId:v.publication,authorUrl:v.author,
   publicationPolicy:configuration.config.publicationPolicy,
   commentary:v.commentary?readFileSync(v.commentary,'utf8').trim():undefined,
   loadArtifact:source=>{
    if(!/^[\w.-]+\/[\w.-]+$/.test(source.repository)||source.repository.split('/').some(s=>s==='.'||s==='..'))
     throw Error('source_repository_invalid');
    return renderCommittedSubstackDraft({checkout:v.checkout||join(root,source.repository.split('/')[1]),repository:source.repository,revision:source.commit,path:source.path});
   },render:renderFacebookPlain});
  if(r.status==='prepared')validateFacebookObservationPlan(r.observationPlan);
  console.log(JSON.stringify(r,null,2));
 }
}catch(e){console.error(e.message);process.exitCode=1}
