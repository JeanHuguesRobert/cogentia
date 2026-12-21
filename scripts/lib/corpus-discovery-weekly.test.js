import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DISCOVERY_FIELDS,DISCOVERY_SCHEMA} from './corpus-discovery-observer.js';
import {previousCompleteUtcWeek,collectWeeklyDiscovery,renderWeeklyDiscovery} from './corpus-discovery-weekly.js';

const row=n=>({requests:n,...Object.fromEntries(Object.entries(DISCOVERY_FIELDS).map(([field,keys])=>[field,Object.fromEntries(keys.map((k,i)=>[k,i===0?n:0]))]))});
test('UTC preceding week across year boundary and Sunday invocation',()=>{
  assert.equal(previousCompleteUtcWeek('2027-01-04T00:00:00Z').start,'2026-12-28');
  assert.equal(previousCompleteUtcWeek('2026-12-20T23:59:59Z').start,'2026-12-07');
  assert.equal(previousCompleteUtcWeek('2026-12-21T06:00:00Z').start,'2026-12-14');
});
test('weekly aggregate respects gaps, stale evidence, schema and public field whitelist',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'discovery-weekly-'));
  try{
    const file=path.join(dir,'state.json'),webFile=path.join(dir,'web.json');
    const now='2026-12-21T08:00:00Z';
    const options={file,webFile,now,portal:'https://corpus.example.org',node:'fracta2'};
    let r=collectWeeklyDiscovery(options);
    assert.equal(r.totals,null);
    assert.match(renderWeeklyDiscovery(r),/Completed requests: unknown/);
    const data={schema:DISCOVERY_SCHEMA,updated_at:'2026-12-21T07:00:00Z',days:{'2026-12-14':row(7),'2026-12-20':row(4),'2026-12-21':row(900)},secret:'SECRET'};
    data.days['2026-12-14'].agents.SECRET_AGENT=42;
    fs.writeFileSync(file,JSON.stringify(data));
    fs.writeFileSync(webFile,JSON.stringify({observed_at:'2026-12-21T06:00:00Z',checks:[
      {url:'https://corpus.example.org/',ok:true,secret:'SECRET'},
      {url:'https://corpus.example.org/sitemap.xml',ok:false},
      {url:'https://private.example.org/SECRET',ok:false}
    ]}));
    r=collectWeeklyDiscovery(options);
    assert.equal(r.totals.requests,11);assert.equal(r.observed_days.length,2);
    assert.equal(r.coverage,'partial');assert.equal(r.missing_days.length,5);
    assert.equal(r.comparison,null);assert.equal(r.web.checks.length,2);
    assert.doesNotMatch(JSON.stringify(r),/SECRET|private.example/);
    assert.match(renderWeeklyDiscovery(r),/Completed requests on observed days: 11/);
    assert.match(renderWeeklyDiscovery(r),/sitemap.xml: fail/);
    for(const d of r.window.days)data.days[d]=row(1);
    fs.writeFileSync(file,JSON.stringify(data));
    r=collectWeeklyDiscovery(options);
    assert.equal(r.coverage,'daily_presence_only');assert.equal(r.totals.requests,7);
    assert.equal(r.comparison,null);
    data.updated_at='2026-12-20T22:00:00Z';
    fs.writeFileSync(file,JSON.stringify(data));
    r=collectWeeklyDiscovery(options);assert.equal(r.coverage,'partial');
    data.updated_at='2026-12-22T00:00:00Z';fs.writeFileSync(file,JSON.stringify(data));
    assert.equal(collectWeeklyDiscovery(options).totals,null);
    data.updated_at='2026-12-21T07:00:00Z';data.days['2026-12-14'].agents.claimed_googlebot=99;
    fs.writeFileSync(file,JSON.stringify(data));
    assert.equal(collectWeeklyDiscovery(options).totals,null);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
