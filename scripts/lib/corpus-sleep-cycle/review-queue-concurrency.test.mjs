import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,openSync,closeSync,constants} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {SleepCycleReviewQueue} from './review-queue.js';

const moduleURL=new URL('./review-queue.js',import.meta.url).href;
const worker=String.raw`
import {SleepCycleReviewQueue} from ${JSON.stringify(moduleURL)};
const q=new SleepCycleReviewQueue({root:process.argv[1]});
process.stdin.resume();
process.stdin.once('data',()=>{
 try {
   const r=q.appendSignals([{id:'shared-candidate',signal_kind:'projection_drift'},{id:'independent-'+process.argv[2],signal_kind:'projection_drift'}],{requireConcurrent:true,maxWaitMs:1000});
   console.log(JSON.stringify(r));
 }catch(e){console.error(e.code||e.message);process.exitCode=1;}
 process.stdin.pause();
});
`;
test('simultaneous foreground and sleep writers share one admission, preserve independent observations', {skip:process.platform!=='linux'},async t=>{
 const root=mkdtempSync(join(tmpdir(),'queue-concurrency-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const children=Array.from({length:6},(_,i)=>spawn(process.execPath,['--input-type=module','-e',worker,root,String(i)],{stdio:['pipe','pipe','pipe']}));
 const completed=children.map(c=>new Promise((resolve,reject)=>{
  let out='',err='';c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>err+=b);c.on('error',reject);c.on('close',code=>code===0?resolve(JSON.parse(out)):reject(Error(err)));
 }));
 for(const c of children)c.stdin.end('go');
 const receipts=await Promise.all(completed);
 assert.equal(receipts.reduce((n,r)=>n+r.added,0),7);
 const q=new SleepCycleReviewQueue({root}),raw=readFileSync(q.queueFile,'utf8').trim().split('\n').map(JSON.parse);
 assert.equal(raw.length,7);assert.equal(raw.filter(x=>x.id==='shared-candidate').length,1);
 assert.equal(q.appendSignals([{id:'shared-candidate'}],{requireConcurrent:true}).added,0);
 q.recordReviewDecision('shared-candidate',{decision:'accepted',notes:'fixture'});
 assert.equal(q.loadAllSignalsMap().get('shared-candidate').review_status,'accepted');
});
test('busy lock defers without writes and owner death releases it', {skip:process.platform!=='linux'},async t=>{
 const root=mkdtempSync(join(tmpdir(),'queue-lock-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const q=new SleepCycleReviewQueue({root});
 const script=`import fs from 'node:fs';import {spawnSync} from 'node:child_process';const fd=fs.openSync(process.argv[1],fs.constants.O_APPEND|fs.constants.O_RDWR);const r=spawnSync('flock',['-n','3'],{stdio:['ignore','ignore','pipe',fd]});if(r.status!==0)process.exit(2);console.log('locked');setInterval(()=>{},1000);`;
 const holder=spawn(process.execPath,['--input-type=module','-e',script,q.queueFile],{stdio:['ignore','pipe','pipe']});
 t.after(()=>holder.kill('SIGKILL'));
 await new Promise((resolve,reject)=>{holder.stdout.once('data',x=>String(x).includes('locked')?resolve():reject(Error(String(x))));holder.once('exit',c=>reject(Error('holder exited '+c)));holder.once('error',reject)});
 assert.throws(()=>q.appendSignals([{id:'pending'}],{requireConcurrent:true,maxWaitMs:0}),{code:'REVIEW_QUEUE_BUSY'});
 assert.equal(readFileSync(q.queueFile,'utf8'),'');
 const done=once(holder,'close');holder.kill('SIGKILL');await done;
 assert.equal(q.appendSignals([{id:'pending'}],{requireConcurrent:true}).added,1);
});
