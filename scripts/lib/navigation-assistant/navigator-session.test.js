import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {initNavigatorSession,readNavigatorSession} from './navigator-session.js';
import {createNavigatorServer} from '../../ops/cognitive-navigator.mjs';
test('private session preserves port and token across restart; conflicting port is rejected',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'navigator-session-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const a=initNavigatorSession(41001,root),b=initNavigatorSession(41001,root);
 assert.deepEqual(a,b);assert.deepEqual(a,readNavigatorSession(root));
 assert.equal(fs.statSync(path.join(root,'navigator-session.json')).mode&0o777,0o600);
 assert.throws(()=>initNavigatorSession(41002,root),/port_conflict/);
 fs.chmodSync(path.join(root,'navigator-session.json'),0o644);assert.throws(()=>readNavigatorSession(root),/not_private/);
});
test('new server generation preserves session but rejects stale activation',async()=>{
 const token='a'.repeat(64),navigator={scope:'all',async activate(){throw Error('must not dispatch')}};
 const first=createNavigatorServer({token,navigator});const second=createNavigatorServer({token,navigator});
 assert.notEqual(first.generation,second.generation);
 await new Promise(resolve=>second.server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+second.server.address().port;
  const r=await fetch(base+'/api/version',{headers:{authorization:'Bearer '+token}});assert.equal(r.status,200);assert.equal((await r.json()).generation,second.generation);
  const html=await (await fetch(base)).text();assert(html.includes('content="'+second.generation+'"'));
  const stale=await fetch(base+'/api/activate',{method:'POST',headers:{authorization:'Bearer '+token,origin:base,'content-type':'application/json','x-navigator-generation':first.generation},body:JSON.stringify({revision:1,tabId:2})});assert.equal(stale.status,409);assert.equal((await stale.json()).error,'stale_generation');
 }finally{await new Promise(resolve=>second.server.close(resolve));}
});
