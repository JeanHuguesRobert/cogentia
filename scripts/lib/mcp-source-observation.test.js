import test from 'node:test';
import assert from 'node:assert/strict';
import {observeMcpSources,MCP_SOURCE_BRANCHES} from './mcp-source-observation.js';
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
 assert.deepEqual(s.Inox,{branch:'master',revision:rev,dirty:false});
});
