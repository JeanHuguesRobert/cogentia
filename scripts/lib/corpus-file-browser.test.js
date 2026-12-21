import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createPublicResourceReader, readPublicOriginAttestation } from './corpus-file-browser.js';
import { createCorpusFileBrowser } from './corpus-file-browser-http.js';

function git(repo,...args) {
  return execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}
function makeRepo(base,name,files) {
  const dir=path.join(base,name);
  fs.mkdirSync(dir);
  git(dir,'init','-b','main');
  git(dir,'config','user.name','Fixture'); git(dir,'config','user.email','fixture@example.invalid');
  git(dir,'remote','add','origin','https://github.com/fixture/'+name+'.git');
  for(const [file,body] of Object.entries(files)) {
    const target=path.join(dir,file); fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,body);
  }
  git(dir,'add','.');git(dir,'commit','-m','published fixture');
  git(dir,'update-ref','refs/remotes/origin/main','HEAD');
  return dir;
}
test('robot-first HTTP surface exposes only admitted published objects',async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'corpus-http-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const readme='# Hello\n\n[Next](docs/a%20b.md)\n\n[bad](javascript:alert(1))\n\n<script>alert(1)</script>\n';
  const binary=Buffer.from([0,255,12,8]);
  const repo=makeRepo(base,'cogentia',{
    'README.md':readme,
    'docs/a b.md':'# A page\n',
    'docs/code.js':'console.log("hello");\n',
    'docs/x.html':'<script>bad()</script>',
    'docs/file.bin':binary,
    'docs/hidden.md':'---\nvisibility: private\n---\nSECRET',
    'docs/private.yaml':'visibility: confidential\ntext: SECRET\n',
    'docs/private.json':'{"visibility":"internal","text":"SECRET"}',
    'only-private/secret.md':'---\npublished: false\n---\nSECRET',
    'bad.md':'---\nvisibility: [private\n---\nSECRET',
    'docs/ok.yaml':'visibility: public\ntext: OK\n',
  });
  fs.symlinkSync('/etc/passwd',path.join(repo,'external'));
  git(repo,'add','external');git(repo,'commit','-m','public symlink');
  git(repo,'update-ref','refs/remotes/origin/main','HEAD');
  const first=git(repo,'rev-parse','HEAD');
  fs.writeFileSync(path.join(repo,'README.md'),'WORKTREE ONLY');
  fs.writeFileSync(path.join(repo,'untracked.md'),'UNTRACKED');
  fs.writeFileSync(path.join(repo,'local.md'),'LOCAL ONLY');
  git(repo,'add','local.md');git(repo,'commit','-m','local commit');
  makeRepo(base,'private-fixture',{'README.md':'PRIVATE REPO'});
  makeRepo(base,'unadmitted',{'README.md':'NOT ADMITTED'});
  const registry=path.join(base,'.cogentia.json');
  const config={repos:[{name:'cogentia',path:repo,branch:'main',visibility:'public'},
    {name:'private-fixture',path:path.join(base,'private-fixture'),branch:'main',visibility:'private'},
    {name:'unadmitted',path:path.join(base,'unadmitted'),branch:'main',visibility:'public'}]};
  const saveRegistry=()=>fs.writeFileSync(registry,JSON.stringify(config));
  saveRegistry();
  const admittedOrigins={'cogentia':'fixture/cogentia','private-fixture':'fixture/private-fixture'};
  const reader=createPublicResourceReader({root:base,registryPath:registry,admittedOrigins});
  const errors=[];
  const server=createCorpusFileBrowser(reader,{nodeId:'fixture-node',onError:e=>errors.push(e.message)});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port;
  const get=(p,options)=>fetch(url+p,options);
  const root=await (await get('/?format=json')).json();
  assert.equal(root.node,'fixture-node');assert.deepEqual(root.repositories.map(r=>r.name),['cogentia']);
  assert.equal(root.repositories[0].revision,first);
  assert.match(await (await get('/')).text(),/href="\/cogentia\/"/);
  assert.match(await (await get('/llms.txt')).text(),/\/cogentia\//);
  assert.match(await (await get('/robots.txt')).text(),/Allow: \//);
  const list=await (await get('/cogentia/?format=json')).json();
  assert.deepEqual(list.entries.map(e=>e.name),['docs','README.md']);
  const docs=await (await get('/cogentia/docs/?format=json')).json();
  assert.deepEqual(docs.entries.map(e=>e.name).sort(),['a b.md','code.js','file.bin','ok.yaml','x.html']);
  const html=await get('/cogentia/README.md',{headers:{'User-Agent':'ExampleBot/1.0'}});
  assert.equal(html.status,200);assert.match(html.headers.get('content-type'),/text\/html/);
  const body=await html.text();assert.match(body,/<h1 id="hello">Hello<\/h1>/);
  assert.match(body,/href="docs\/a%20b.md"/);assert.doesNotMatch(body,/<script>|href="javascript:/i);
  assert.match(body,/Raw bytes/);
  const raw=await get('/cogentia/README.md?format=raw');
  assert.equal(await raw.text(),readme);assert.equal(raw.headers.get('x-corpus-revision'),first);
  assert.equal((await get('/cogentia/README.md?format=raw',{headers:{'If-None-Match':raw.headers.get('etag')}})).status,304);
  const head=await get('/cogentia/README.md?format=raw',{method:'HEAD'});
  assert.equal(head.status,200);assert.equal(await head.text(),'');assert.equal(Number(head.headers.get('content-length')),Buffer.byteLength(readme));
  assert.equal(await (await get('/cogentia/docs/a%20b.md?format=raw')).text(),'# A page\n');
  assert.deepEqual(Buffer.from(await (await get('/cogentia/docs/file.bin?format=raw')).arrayBuffer()),binary);
  const code=await (await get('/cogentia/docs/x.html')).text();assert.doesNotMatch(code,/<script>/);assert.match(code,/&lt;script&gt;/);
  for(const p of ['private-fixture/','unadmitted/','cogentia/untracked.md','cogentia/local.md','cogentia/external','cogentia/docs/hidden.md?format=raw','cogentia/docs/private.yaml','cogentia/docs/private.json','cogentia/only-private/','cogentia/bad.md','cogentia/.git/config','cogentia/docs%2fhidden.md']) {
    assert.equal((await get('/'+p)).status,404,p);
  }
  assert.equal((await get('/cogentia',{redirect:'manual'})).status,308);
  assert.equal((await get('/cogentia/',{method:'POST'})).status,405);
  // Public visibility changes take effect without restarting or regenerating.
  fs.writeFileSync(path.join(repo,'README.md'),'# Public update\n');
  git(repo,'add','README.md');git(repo,'commit','-m','public update');
  git(repo,'update-ref','refs/remotes/origin/main','HEAD');
  assert.equal(await (await get('/cogentia/README.md?format=raw')).text(),'# Public update\n');
  config.repos[0].visibility='private';saveRegistry();
  assert.equal((await get('/cogentia/README.md?format=raw')).status,404);
  assert.deepEqual((await (await get('/?format=json')).json()).repositories,[]);
  assert.deepEqual(errors,[]);
});

test('public origin attestation expires and rejects invalid or future evidence',()=>{
  const now=Date.now();
  const proof={schema:'cogentia.public-origins/v1',verified_at:new Date(now-1000).toISOString(),origins:{cogentia:'fixture/cogentia'}};
  assert.deepEqual(readPublicOriginAttestation(proof,{now,maxAgeMs:2000}),proof.origins);
  assert.throws(()=>readPublicOriginAttestation(proof,{now,maxAgeMs:1000}),/stale/);
  assert.throws(()=>readPublicOriginAttestation({...proof,verified_at:new Date(now+1000).toISOString()},{now}),/stale/);
  assert.throws(()=>readPublicOriginAttestation({origins:proof.origins},{now}),/stale/);
});
