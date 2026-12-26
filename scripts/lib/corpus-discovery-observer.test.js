import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {createDiscoveryObserver,readDiscoveryReport,ADMITTED_DOCUMENT,MAX_DOCUMENTS_PER_DAY} from './corpus-discovery-observer.js';

test('bounded daily counts, no raw request data, expiry and restart',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'corpus-observer-'));
  try{
    const file=path.join(dir,'counts.json');
    let now=Date.parse('2026-12-21T12:00:00Z');
    const config={file,base:'https://corpus.example.org',clock:()=>now,retentionDays:2};
    let observer=createDiscoveryObserver(config);
    function request(url,ua='',referer='',status=200,method='GET',type='text/html'){
      const req={url,method,headers:{'user-agent':ua,referer,cookie:'SECRET_COOKIE','x-forwarded-for':'192.0.2.11'}};
      const res=new EventEmitter();res.statusCode=status;res.getHeader=()=>type;
      observer.observe(req,res);res.emit('finish');
    }
    request('/search?q=SECRET_QUERY&format=json','Googlebot SECRET_UA','https://www.google.com/search?q=SECRET_REF',200,'GET','application/json');
    request('/private/SECRET_PATH','unknown','https://SECRET_HOST.invalid/path',404);
    request('/llms.txt','OAI-SearchBot','',304);
    request('/sitemap.xml','Corpus-RealityTest-Bot/1.0','',200,'HEAD','application/xml');
    request('/health');
    observer.flush();
    const raw=fs.readFileSync(file,'utf8');
    assert.doesNotMatch(raw,/SECRET|192\.0\.2\.11/);
    assert.equal(fs.statSync(file).mode&0o777,0o600);
    const day=readDiscoveryReport(file,{now,retentionDays:2}).days['2026-12-21'];
    assert.equal(day.requests,4);assert.equal(day.agents.claimed_googlebot,1);assert.equal(day.agents.claimed_oai_searchbot,1);
    assert.equal(day.agents.synthetic_probe,1);assert.equal(day.responses.not_modified,1);
    assert.equal(day.routes.other,1);assert.equal(day.representations.xml,1);
    assert.equal(day.referrals.search_engine,1);
    observer=createDiscoveryObserver(config);request('/');observer.flush();
    assert.equal(readDiscoveryReport(file,{now,retentionDays:2}).days['2026-12-21'].requests,5);
    now+=2*86400000;request('/');observer.flush();
    assert.deepEqual(Object.keys(readDiscoveryReport(file,{now,retentionDays:2}).days),['2026-12-23']);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('document counts are admission-bound, bounded, and survive restart without raw query data',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'corpus-doc-count-'));
 try{
  const file=path.join(dir,'counts.json'),now=Date.parse('2026-12-26T12:00:00Z');
  const config={file,clock:()=>now};let observer=createDiscoveryObserver(config);
  function request(key,status=200,method='GET'){
   const req={url:'/untrusted/SECRET?q=SECRET',method,headers:{}};const res=new EventEmitter();res.statusCode=status;res.getHeader=()=> 'text/html';
   if(key!==undefined)res[ADMITTED_DOCUMENT]=key;observer.observe(req,res);res.emit('finish');
  }
  request();request('/repo/private',404);request('/repo/known',200,'HEAD');
  request('/repo/public.md');request('/repo/public.md',304);
  for(let i=1;i<=MAX_DOCUMENTS_PER_DAY;i++)request('/repo/'+i+'.md');
  observer.flush();observer=createDiscoveryObserver(config);request('/repo/public.md');observer.flush();
  const data=readDiscoveryReport(file,{now,strict:true}).days['2026-12-26'];
  assert.equal(Object.keys(data.documents.counts).length,MAX_DOCUMENTS_PER_DAY);assert.equal(data.documents.counts['/repo/public.md'],3);assert.equal(data.documents.other,1);
  assert.doesNotMatch(fs.readFileSync(file,'utf8'),/SECRET|private|known/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
