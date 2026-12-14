import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const entry=fileURLToPath(new URL('../server.mjs',import.meta.url));
function waitLog(proc,pattern,timeout=5000){
  return new Promise((resolve,reject)=>{
    let output='';
    const timer=setTimeout(()=>finish(new Error('timeout '+pattern+' '+output)),timeout);
    const onData=chunk=>{output+=String(chunk);const m=output.match(pattern);if(m)finish(null,m);};
    const onExit=(code,signal)=>finish(new Error('early exit '+code+'/'+signal+' '+output));
    function finish(error,value){
      clearTimeout(timer);
      proc.stdout.off('data',onData);proc.off('exit',onExit);proc.off('error',finish);
      if(error)reject(error);else resolve(value);
    }
    proc.stdout.on('data',onData);proc.once('exit',onExit);proc.once('error',finish);
  });
}
async function start(dbPath){
  const proc=spawn(process.execPath,[entry],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',CAMPAIGNS_DB:dbPath,CAMPAIGNS_INBOX:''},stdio:['ignore','pipe','pipe']});
  proc.stderr.resume();
  const exit=once(proc,'exit');
  try{
    const [,port]=await waitLog(proc,/contributive-service listening 127\.0\.0\.1:(\d+)/);
    return {proc,exit,port:Number(port)};
  }catch(e){if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGKILL');await exit;throw e;}
}
test('explicit stop drains an admitted write, closes SQLite, then a new process reads it', {timeout:20000},async()=>{
  const dir=mkdtempSync(join(tmpdir(),'3code-graceful-'));
  const dbPath=join(dir,'db.sqlite');
  let first,second,req;
  try{
    first=await start(dbPath);
    const body=JSON.stringify({title:'Synthetic lifecycle test',goal:'Synthetic only'});
    req=request({host:'127.0.0.1',port:first.port,path:'/3code/api/campaigns',method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),Expect:'100-continue'},agent:false});
    const response=new Promise((resolve,reject)=>{
      req.on('error',reject);
      req.on('response',res=>{let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(text)}));res.on('error',reject);});
    });
    // Avoid unhandled rejection if the fixture fails before awaiting response.
    response.catch(()=>{});
    const admitted=once(req,'continue');req.flushHeaders();await admitted;
    req.write(body.slice(0,10));
    const draining=waitLog(first.proc,/contributive-service draining SIGTERM/);
    first.proc.kill('SIGTERM');await draining;
    assert.equal(first.proc.exitCode,null);
    await assert.rejects(fetch('http://127.0.0.1:'+first.port+'/3code/api/health',{signal:AbortSignal.timeout(2000)}));
    const stopped=waitLog(first.proc,/contributive-service stopped SIGTERM/);
    req.end(body.slice(10));
    const result=await response;assert.equal(result.status,201);
    await stopped;assert.deepEqual(await first.exit,[0,null]);
    second=await start(dbPath);
    assert.notEqual(second.proc.pid,first.proc.pid);
    const restored=await fetch('http://127.0.0.1:'+second.port+'/3code/api/campaigns/'+result.body.id);
    assert.equal(restored.status,200);assert.equal((await restored.json()).campaign.title,'Synthetic lifecycle test');
    const stoppedAgain=waitLog(second.proc,/contributive-service stopped SIGINT/);
    second.proc.kill('SIGINT');await stoppedAgain;assert.deepEqual(await second.exit,[0,null]);
  }finally{
    req?.destroy();
    for(const child of [first,second])if(child){
      if(child.proc.exitCode===null&&child.proc.signalCode===null)child.proc.kill('SIGKILL');
      await child.exit;
    }
    rmSync(dir,{recursive:true,force:true});
  }
});

test('local lifecycle preserves first reason and completion across duplicate stop requests',async()=>{
  const {makeServer}=await import('../server.mjs');
  const dir=mkdtempSync(join(tmpdir(),'3code-local-stop-'));
  const server=makeServer({dbPath:join(dir,'db.sqlite')});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    assert.equal(server.shouldStop,false);
    const first=server.requestStop(false);
    assert.equal(server.shouldStop,true);
    assert.equal(server.requestStop('second'),first);
    assert.equal(server.stopReason,false);
    await first;
    assert.equal(server.listening,false);
  }finally{
    if(server.listening)await server.requestStop('cleanup');
    rmSync(dir,{recursive:true,force:true});
  }
});
