import test from 'node:test';
import assert from 'node:assert/strict';
import {observeMcpSources,MCP_SOURCE_BRANCHES,classifyMcpWorktree} from './mcp-source-observation.js';
import path from 'node:path';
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
