import test from 'node:test';
import assert from 'node:assert/strict';
import {observeMcpSources,MCP_SOURCE_BRANCHES,classifyMcpWorktree} from './mcp-source-observation.js';
import path from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
const rev='a'.repeat(40);
function fixture({dirty=[],ahead=[],wrong=[],missing=[]}={}){
 return (repo,args)=>{
  const name=path.basename(repo);
  if(missing.includes(name))throw Error('missing');
  if(args[0]==='branch')return wrong.includes(name)?'private-work':MCP_SOURCE_BRANCHES[name];
  if(args[0]==='status')return dirty.includes(name)?' M file':'';
  return args[1]==='HEAD'&&ahead.includes(name)?'b'.repeat(40):rev;
 };
}
test('observe actual source state of all canonical siblings',()=>{
 const s=observeMcpSources('/fixture/cogentia',fixture({dirty:['inseme'],ahead:['cogentia'],missing:['Inox']}));
 assert.equal(s.cogentia.revision,'b'.repeat(40));assert.equal(s.inseme.dirty,true);assert.equal(s.Inox,null);
 assert.equal(s.operium.branch,'main');
});
test('health observation only reveals clean published source identities',()=>{
 const s=observeMcpSources('/fixture/cogentia',fixture({dirty:['inseme'],ahead:['cogentia'],wrong:['operium']}),{publishedOnly:true});
 assert.equal(s.cogentia,null);assert.equal(s.inseme,null);assert.equal(s.operium,null);
 assert.deepEqual(s.Inox,{branch:'master',revision:rev,dirty:false,execution_dirty:false,independent_work_count:0});
});

const enrollment='apps/platform/scripts/enroll-jhn-github-webhooks.mjs';
test('only qualified independent entrypoints avoid blocking execution',()=>{
 assert.deepEqual(classifyMcpWorktree('inseme','?? '+enrollment+'\0'),
  {dirty:true,execution_dirty:false,independent_work_count:1});
 assert.equal(classifyMcpWorktree('inseme',' M '+enrollment+'\0').execution_dirty,false);
 for(const entry of [' M packages/cop-core/src/index.ts','?? unknown.test.mjs',
  ' M docs/github-webhook-ingress.md','UU '+enrollment,' D packages/cop-core/src/index.ts\0?? '+enrollment,
  '?? '+enrollment+'/nested.js','bad']){
  assert.equal(classifyMcpWorktree('inseme',entry+'\0').execution_dirty,true,entry);
 }
 assert.equal(classifyMcpWorktree('operium','?? '+enrollment+'\0').execution_dirty,true);
});
test('published startup observation distinguishes independent WIP from a clean checkout',()=>{
 const base=fixture();
 const git=(repo,args)=>args[0]==='status'&&path.basename(repo)==='inseme'?'?? '+enrollment+'\0':base(repo,args);
 const s=observeMcpSources('/fixture/cogentia',git,{publishedOnly:true});
 assert.equal(s.inseme.dirty,true);assert.equal(s.inseme.execution_dirty,false);
 assert.equal(s.inseme.revision,rev);assert.equal(s.inseme.independent_work_count,1);
});

const inoxWip=' M lib/web-table.nox\0 M tools/web-table/render.mjs\0';
test('Inox WIP outside the MCP consumer scope is independent only with resource proof',()=>{
 const status=inoxWip+' M lib/inox.ts\0M  scripts/test-area-destruction.js\0?? lib/new.nox\0 D examples/old.nox\0';
 assert.equal(classifyMcpWorktree('Inox',status,{consumer:'mcp'}).execution_dirty,true);
 const qualified={consumer:'mcp',qualifiedInoxResources:true};
 assert.deepEqual(classifyMcpWorktree('Inox',status,qualified),
  {dirty:true,execution_dirty:false,independent_work_count:6});
 for(const consumer of [null,'consent','ona','agent-gateway'])
  assert.equal(classifyMcpWorktree('Inox',status,{...qualified,consumer}).execution_dirty,true);
 for(const entry of [' M experiments/javascript-inox/graph-cache.js',
  ' M tools/inox-image/core.mjs',' M package.json',' M package-lock.json',
  '?? experiments/package.json','?? tools/package.json',
  '?? experiments/javascript-inox/new.js',' D experiments/javascript-inox',
  ' T lib/inox.ts','UU lib/inox.ts',' M ',' M ../other','bad'])
  assert.equal(classifyMcpWorktree('Inox',status+entry+'\0',qualified).execution_dirty,true,entry);
});
test('MCP startup publishes qualified Inox HEAD without hiding independent WIP',()=>{
 const base=fixture();
 const git=(repo,args)=>args[0]==='status'&&path.basename(repo)==='Inox'?inoxWip:base(repo,args);
 const options={publishedOnly:true};
 let observations=0;
 const verifyResources=(root,revision)=>{
  observations++;assert.equal(root,'/fixture/cogentia');assert.equal(revision,rev);return true;
 };
 assert.equal(observeMcpSources('/fixture/cogentia',git,{...options,verifyResources}).Inox,null);
 assert.equal(observations,0);
 const s=observeMcpSources('/fixture/cogentia',git,{...options,consumer:'mcp',verifyResources});
 assert.deepEqual(s.Inox,{branch:'master',revision:rev,dirty:true,execution_dirty:false,independent_work_count:2});
 assert.equal(observations,1);
 for(const verifyResources of [()=>false,()=>{throw Error('resource observation unavailable');}]){
  const failed=observeMcpSources('/fixture/cogentia',git,{consumer:'mcp',verifyResources});
  assert.equal(failed.Inox.execution_dirty,true);
  assert.equal(observeMcpSources('/fixture/cogentia',git,{...options,consumer:'mcp',verifyResources}).Inox,null);
 }
 const relevant=(repo,args)=>args[0]==='status'&&path.basename(repo)==='Inox'?
  inoxWip+' M experiments/javascript-inox/graph-cache.js\0':base(repo,args);
 assert.equal(observeMcpSources('/fixture/cogentia',relevant,{...options,consumer:'mcp',verifyResources}).Inox,null);
 assert.equal(observations,1);
});

test('real Git resources admit independent Inox WIP and detect execution drift',t=>{
 const root=mkdtempSync(path.join(tmpdir(),'mcp-inox-scope-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=path.join(root,'Inox'),mcp=path.join(root,'cogentia');
 mkdirSync(repo);mkdirSync(mcp);
 const git=args=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const write=(file,value)=>{
  const p=path.join(repo,file);mkdirSync(path.dirname(p),{recursive:true});writeFileSync(p,value);
 };
 git(['init','-b','master']);
 write('package.json','{"type":"module"}');
 write('package-lock.json','{}');
 write('experiments/javascript-inox/graph-cache.js','export const fixture=1;');
 write('tools/inox-image/core.mjs','export const fixture=1;');
 write('lib/web-table.nox','published table');
 write('tools/web-table/render.mjs','published renderer');
 write('.gitignore','experiments/javascript-inox/ignored.js\ntools/package.json\n');
 git(['add','.']);
 git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','Fixture']);
 const revision=git(['rev-parse','HEAD']);
 git(['update-ref','refs/remotes/origin/master',revision]);
 const observe=()=>observeMcpSources(mcp,undefined,{consumer:'mcp',publishedOnly:true}).Inox;
 write('lib/web-table.nox','independent WIP');
 write('tools/web-table/render.mjs','independent WIP');
 assert.deepEqual(observe(),{branch:'master',revision,dirty:true,execution_dirty:false,independent_work_count:2});
 write('experiments/javascript-inox/ignored.js','unexpected resource');
 assert.equal(observe(),null);
 rmSync(path.join(repo,'experiments/javascript-inox/ignored.js'));
 write('tools/package.json','{"type":"commonjs"}');
 assert.equal(observe(),null);
 rmSync(path.join(repo,'tools/package.json'));
 write('experiments/javascript-inox/graph-cache.js','export const fixture=2;');
 assert.equal(observe(),null);
 write('experiments/javascript-inox/graph-cache.js','export const fixture=1;');
 assert.equal(observe().execution_dirty,false);
 assert.equal(git(['rev-parse','HEAD']),revision);
 assert.equal(git(['status','--porcelain']).split('\n').length,2);
});
