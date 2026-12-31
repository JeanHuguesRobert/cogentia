import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';

// Real subprocess, CLI and isolated SQLite store; no provider inference.
test('ACP retains the continuation identity across transport loss, even without progress', {timeout:30000}, async()=>{
 const dir=mkdtempSync(join(tmpdir(),'acp-restart-'));
 const registry=join(dir,'.cogentia.json');writeFileSync(registry,JSON.stringify({repos:[]}));
 const env={PATH:process.env.PATH,HOME:dir,COGENTIA_REGISTRY:registry,COGENTIA_DATA_DIR:dir,COGENTIA_CONTINUATIONS_DB:join(dir,'continuations.sqlite'),CONTINUATION_ACP_KIND:'judgment',CONTINUATION_ACP_TIMEOUT_MS:'20000',CONTINUATION_ACP_POLL_MS:'500',CONTINUATION_ACP_STREAM:'0'};
 const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[resolve('scripts/cogentia.js'),...args,'--json'],{env,cwd:dir,encoding:'utf8',timeout:10000}));
 let child;
 const start=()=>{
  child=spawn(process.execPath,[resolve('scripts/continuation-acp-server.js')],{cwd:dir,env,stdio:['pipe','pipe','pipe']});
  const messages=[];let stderr='';child.stderr.on('data',d=>stderr+=d);
  const lines=createInterface({input:child.stdout});lines.on('line',line=>messages.push(JSON.parse(line)));
  const send=(id,method,params)=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  const wait=async(predicate)=>{const end=Date.now()+6500;while(Date.now()<end){const found=messages.find(predicate);if(found)return found;if(child.exitCode!==null)throw Error('ACP exited: '+stderr);await new Promise(r=>setTimeout(r,20));}throw Error('ACP message absent: '+JSON.stringify(messages)+' '+stderr);};
  return {send,wait,messages};
 };
 const stop=async()=>{if(child){const closed=once(child,'close');child.kill('SIGKILL');await closed;child=null;}};
 try {
  const first=start();first.send(1,'session/new',{_meta:{noStreaming:true}});
  const sessionId=(await first.wait(m=>m.id===1)).result.sessionId;
  first.send(2,'session/prompt',{sessionId,prompt:[{type:'text',text:'Synthetic restart question'}]});
  const observed=await first.wait(m=>m.method==='session/update'&&m.params?.update?._meta?.continuation?.continuationId);
  assert.equal(observed.params.sessionId,sessionId);
  const id=observed.params.update._meta.continuation.continuationId;
  assert.equal(cli('continuation','inspect',id).continuation.status,'active');
  assert.equal(first.messages.some(m=>m.id===2),false);
  await stop(); // real transport/process loss before the result exists
  const result=cli('continuation','resolve',id,'--payload-json',JSON.stringify({decision:'answer',answer:'Synthetic durable answer'}));assert.equal(result.ok,true);
  const second=start();second.send(3,'session/load',{continuationId:id,_meta:{noStreaming:true}});
  const resumed=(await second.wait(m=>m.id===3)).result.sessionId;
  second.send(4,'session/prompt',{sessionId:resumed,prompt:[]});
  const done=await second.wait(m=>m.id===4);assert.equal(done.result?._meta?.continuationId,id,JSON.stringify(done));
  const answers=second.messages.filter(m=>m.params?.update?.sessionUpdate==='agent_message_chunk');
  assert.deepEqual(answers.map(m=>m.params.update.content.text),['Synthetic durable answer']);
  assert.equal(second.messages.some(m=>m.params?.update?.sessionUpdate==='agent_thought_chunk'),false);
  const records=cli('continuation','list','--status','all').continuations;assert.equal(records.length,1);assert.equal(records[0].id,id);assert.equal(records[0].status,'resolved');
 } finally {await stop();rmSync(dir,{recursive:true,force:true});}
});
