import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createMcpCore} from './cogentia-mcp-core.js';

test('MCP snippet reuses the view-aware bounded line reader, not the keyword search', async()=>{
  const calls=[];
  let oldDaemon=false;
  const server=createServer((req,res)=>{
    const u=new URL(req.url,'http://fixture');
    const args=Object.fromEntries(u.searchParams);
    calls.push({path:u.pathname,args,entry:req.headers['x-cogentia-entry'],auth:req.headers.authorization});
    res.setHeader('content-type','application/json');
    if(u.pathname!=='/api/context/lines'||args.view!=='public'||args.ref==='fixture:private.md'){
      res.statusCode=404;res.end(JSON.stringify({ok:false,error:'document_not_found'}));return;
    }
    const pinned=args.revision&&!oldDaemon;
    res.end(JSON.stringify({ok:true,view:'public',
      source_id:args.ref+(pinned?'@'+args.revision:'')+'#L'+args.start+'-L'+args.end,
      text:'fixture text',...(pinned?{revision:args.revision,source_kind:'published_git_blob',
        content_sha256:'b'.repeat(64),blob_id:'c'.repeat(40)}:{})}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const core=createMcpCore({COGENTIA_MCP_VIEW:'public',COGENTIA_DAEMON_URL:'http://127.0.0.1:'+server.address().port});
    const ref='fixture:public.md';
    for(const [args,start,end] of [[{},1,40],[{start:10},10,49],[{start:2,end:6},2,6]]){
      const result=await core.callTool('cogentia_docs_snippet',{ref,...args});
      assert.equal(result.source_id,ref+'#L'+start+'-L'+end);
      assert.deepEqual(calls.at(-1),{path:'/api/context/lines',args:{view:'public',ref,start:String(start),end:String(end)},entry:'public',auth:undefined});
    }
    const a=await core.callTool('cogentia_get_lines',{ref,start:2,end:6});
    const b=await core.callTool('cogentia_docs_snippet',{ref,start:2,end:6});
    assert.deepEqual(a,b);
    const revision="a".repeat(40);
    await core.callTool('cogentia_get_lines',{ref,start:2,end:6,revision});
    assert.equal(calls.at(-1).args.revision,revision);
    await core.callTool('cogentia_docs_snippet',{ref,start:2,end:6,revision});
    assert.equal(calls.at(-1).args.revision,revision);
    for(const name of ['cogentia_get_lines','cogentia_docs_snippet']){
      const qualified=await core.callTool(name,{ref:ref+'@'+revision,start:2,end:6});
      assert.equal(calls.at(-1).args.ref,ref);
      assert.equal(calls.at(-1).args.revision,revision);
      assert.equal(qualified.revision,revision);
      const citation=await core.callTool(name,{ref:qualified.source_id,start:2,end:6});
      assert.deepEqual(citation,qualified);
      const count=calls.length;
      await assert.rejects(core.callTool(name,{ref:ref+'@'+revision,start:2,end:6,revision:'b'.repeat(40)}),/conflicting reference/);
      assert.equal(calls.length,count);
    }
    oldDaemon=true;
    for(const name of ['cogentia_get_lines','cogentia_docs_snippet'])
      for(const args of [{ref,start:2,end:6,revision},{ref:ref+'@'+revision,start:2,end:6}])
        await assert.rejects(core.callTool(name,args),/revision_evidence_missing_or_mismatched/);
    const beforeInvalid=calls.length;
    for(const revision of ['','main',null])
      await assert.rejects(core.callTool('cogentia_get_lines',{ref,start:2,end:6,revision}),/invalid_revision/);
    assert.equal(calls.length,beforeInvalid);
    await assert.rejects(core.callTool('cogentia_docs_snippet',{ref:'fixture:private.md'}),/document_not_found/);
    const count=calls.length;
    await assert.rejects(core.callTool('cogentia_docs_snippet',{ref,start:0}),/integer/);
    assert.equal(calls.length,count);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
