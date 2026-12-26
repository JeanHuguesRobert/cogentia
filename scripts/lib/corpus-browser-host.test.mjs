import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {startCorpusBrowserHost} from './corpus-browser-host.mjs';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'corpus-host-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=join(root,'cogentia');mkdirSync(repo);
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{stdio:['ignore','pipe','pipe'],encoding:'utf8'}).trim();
 git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('remote','add','origin','https://github.com/fixture/cogentia.git');
 writeFileSync(join(repo,'README.md'),'# Public fixture\n');writeFileSync(join(repo,'private.md'),'---\nvisibility: private\n---\nSECRET');git('add','.');git('commit','-m','fixture');git('update-ref','refs/remotes/origin/main','HEAD');
 const registry=join(root,'registry.json'),origins=join(root,'origins.json');
 writeFileSync(registry,JSON.stringify({repos:[{name:'cogentia',path:repo,branch:'main',visibility:'public'}]}));
 writeFileSync(origins,JSON.stringify({schema:'cogentia.public-origins/v1',verified_at:new Date().toISOString(),origins:{cogentia:'fixture/cogentia'}}));
 return {root:repo,env:{PATH:process.env.PATH,CORPUS_REGISTRY:registry,CORPUS_PUBLIC_ORIGINS_FILE:origins,CORPUS_PUBLIC_BASE_URL:'https://corpus.example.org',CORPUS_NODE_ID:'fixture'},origins};
}
function start(t,options){
 const states=[];let ready;const listening=new Promise(resolve=>ready=resolve);
 const host=startCorpusBrowserHost({...options,onState:s=>{states.push(s);if(['listening','failed','exit'].includes(s.kind))ready(s);}});
 t.after(()=>host.close());return {host,states,listening};
}
test('lazy embedded listener keeps public routes separate and host alive',async t=>{
 const f=fixture(t),{host,states,listening}=start(t,{...f,port:0});
 const ready=await listening;assert.equal(ready.kind,'listening');assert.equal(states.some(s=>s.kind==='loaded'),false);
 const base='http://127.0.0.1:'+ready.port;
 const main=http.createServer((req,res)=>res.end('MCP fixture'));main.listen(0,'127.0.0.1');await once(main,'listening');t.after(()=>new Promise(r=>main.close(r)));
 const ping=()=>fetch('http://127.0.0.1:'+main.address().port+'/health');
 const [health,h]=await Promise.all([fetch(base+'/health'),ping()]);assert.equal(await h.text(),'MCP fixture');assert.equal(health.status,200);
 const body=await health.json();assert.equal(body.service,'corpus-file-browser');assert.equal(body.source_at_startup.cogentia.branch,'main');assert.equal(states.filter(s=>s.kind==='loaded').length,1);
 assert.equal(await (await fetch(base+'/cogentia/README.md?format=raw')).text(),'# Public fixture\n');
 for(const path of ['/mcp','/tools','/ops/status','/cogentia/private.md'])assert.equal((await fetch(base+path)).status,404,path);
 assert.equal((await fetch(base+'/mcp',{method:'POST'})).status,405);
 await host.close();assert.equal(await (await ping()).text(),'MCP fixture');
});
test('stale admission fails closed and failed bind does not stop parent',async t=>{
 const f=fixture(t);writeFileSync(f.origins,JSON.stringify({schema:'cogentia.public-origins/v1',verified_at:'2000-01-01T00:00:00Z',origins:{cogentia:'fixture/cogentia'}}));
 const first=start(t,{...f,port:0}),ready=await first.listening;assert.equal(ready.kind,'listening');
 const response=await fetch('http://127.0.0.1:'+ready.port+'/health');assert.equal(response.status,503);assert.equal(first.states.some(s=>s.kind==='loaded'),false);
 const second=start(t,{...f,port:ready.port});assert.equal((await second.listening).kind,'failed');await second.host.close();
 assert.equal((await fetch('http://127.0.0.1:'+ready.port+'/health')).status,503);
});
