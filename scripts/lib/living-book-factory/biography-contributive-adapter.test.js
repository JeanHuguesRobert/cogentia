import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {makeServer} from '../../../apps/contributive-service/server.mjs';
import {SERVICE,collectContributiveBiography,validateObservation} from './biography-contributive-adapter.js';
import {loadBookBiography} from './book-biography.js';
import {makeLivingTract,detachedTract} from './living-tract.js';

test('real local service: explicit binding, public observations, review and revocation',async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lbf-contributive-'));
  const server=makeServer({dbPath:path.join(root,'test.sqlite')});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const local='http://127.0.0.1:'+server.address().port+'/3code';
  try {
    async function call(p,body,token){
      const r=await fetch(local+p,{method:body===undefined?'GET':'POST',
        headers:{'Content-Type':'application/json',...(token?{'x-management-token':token}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)})});
      assert(r.ok,await r.clone().text());return r.json();
    }
    const campaign=await call('/api/campaigns',{title:'Fixture biography',goal:'Local test only'});
    const token=campaign.management_token;
    await call('/api/campaigns/'+campaign.id+'/activate',{},token);
    const mission=await call('/api/missions',{campaign_id:campaign.id,title:'Contribute'},token);
    const copy=await call('/api/copies',{campaign_id:campaign.id,mission_id:mission.id,title:'Private title not projected'});
    const other=await call('/api/copies',{campaign_id:campaign.id,mission_id:mission.id,title:'Unassociated'});
    const accepted=await call('/api/contributions',{copy_id:copy.id,message:'Message not projected'});
    await call('/api/contributions',{copy_id:copy.id,message:'Pending private content'});
    await call('/api/contributions/'+accepted.id+'/review',{status:'accepted'},token);
    await call('/api/contributions',{copy_id:other.id,message:'Unassociated'});
    const binding={schema:'living-book.contributive-bindings/v1',book_id:'fixture',copies:[{copy_id:copy.id,campaign_id:campaign.id,mission_id:mission.id}]};
    const requests=[];
    const fetcher=async(url,options)=>{
      requests.push(url);
      assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
      const r=await fetch(local+url.slice(SERVICE.length),options);
      return {ok:r.ok,url,text:()=>r.text()};
    };
    const obs=await collectContributiveBiography('fixture',binding,{fetcher});
    assert.deepEqual(requests,[SERVICE+'/api/copies/'+copy.id]);
    assert.deepEqual(obs.events.map(e=>e.kind).sort(),['contribution.received','copy.declared']);
    assert.equal(obs.events.find(e=>e.kind==='contribution.received').id,'cs-contribution-'+accepted.id);
    assert(!JSON.stringify(obs).includes('Message not projected'));
    assert(!JSON.stringify(obs).includes('Pending private content'));
    assert(!JSON.stringify(obs).includes(token));
    assert(!JSON.stringify(obs).includes(other.id));
    validateObservation('fixture',binding,obs);
    assert.throws(()=>validateObservation('fixture',binding,{...obs,events:[...obs.events,obs.events[0]]}));
    await assert.rejects(collectContributiveBiography('fixture',{...binding,copies:[{...binding.copies[0],mission_id:null}]},{fetcher}),/scope differs/);
    const p=path.join(root,'projections');fs.mkdirSync(p);
    fs.writeFileSync(path.join(p,'contributive-bindings.json'),JSON.stringify(binding));
    fs.writeFileSync(path.join(p,'contributive-observation.json'),JSON.stringify(obs));
    const bio=loadBookBiography(root,'fixture');
    assert.equal(bio.sources.contributive_service,'public-observation');
    assert.equal(bio.indicators.find(x=>x.id==='declarations').documented_events,1);
    assert.equal(bio.indicators.find(x=>x.id==='contributions').documented_events,1);
    assert.equal(bio.indicators.find(x=>x.id==='copies').documented_events,0);
    assert(bio.indicators.every(x=>x.total===null));
    const tract=makeLivingTract({book:{id:'fixture',title:'Fixture',canonical_host:'fixture.example'}});
    tract.biography=bio;
    assert(detachedTract(tract).files['biographie.html'].toString().includes('Le service contributif est observé au'));
    // A withdrawn contribution is not silently republished by the next snapshot.
    await call('/api/contributions/'+accepted.id+'/review',{status:'rejected'},token);
    const after=await collectContributiveBiography('fixture',binding,{fetcher});
    assert.equal(after.events.length,1);
    const revoked=await fetch(local+'/api/copies/'+copy.id,{method:'PATCH',
      headers:{'Content-Type':'application/json','x-copy-edit-token':copy.edit_token},
      body:JSON.stringify({expected_revision:1,status:'revoked'})});
    assert.equal(revoked.status,200);
    await assert.rejects(collectContributiveBiography('fixture',binding,{fetcher}),/unavailable/);
  } finally {await new Promise(resolve=>server.close(resolve));fs.rmSync(root,{recursive:true,force:true});}
});
