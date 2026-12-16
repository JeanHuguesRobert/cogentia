import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {WebSocket} from 'ws';
import {createNavigationGateway} from '../ops/navigation-assistant-gateway.js';
import {createHostedBrowserCapabilities} from './hosted-browser-capabilities.js';
import {normalizeJohnReadArguments} from './john-read-argument-gate.js';
import {compileLoadedPosts} from './browser-loaded-posts.js';

const url='https://www.facebook.com/InstitutMariani';
const browser_instance_id='thinkpad-fixture';
const args={action:'loaded_posts',browser_instance_id,tab_id:42,expected_url:url,max_chars:100};
const loc=new URL(url);
const visible=()=>[{}];
test('fixed selector reads loaded visible messages, dates and clean links only',()=>{
  const link={href:url+'/posts/567?tracking=private',getClientRects:visible,innerText:'15 déc.',querySelector:()=>null};
  const item={innerText:'Atelier à Corte',getClientRects:visible,closest:()=>({querySelectorAll:()=>[link]})};
  const hidden={...item,innerText:'HIDDEN',getClientRects:()=>[]};
  const doc={querySelector:()=>({querySelectorAll:()=>[hidden,item]})};
  const v=vm.runInNewContext(compileLoadedPosts(url,100),{location:loc,document:doc,URL,URLSearchParams});
  assert.deepEqual(JSON.parse(JSON.stringify(v)),{matched:true,posts:[{text:'Atelier à Corte',url:url+'/posts/567',date:'15 déc.',truncated:false}],truncated:false});
  assert.equal(vm.runInNewContext(compileLoadedPosts(url,100),{location:new URL(url+'/other')}).matched,false);
});
test('John rejects cross-site selectors, conversations and arbitrary code',()=>{
  assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',args),args);
  for (const fields of [{expected_url:'https://example.org/'},{expected_url:'https://www.facebook.com/messages/t/1'},{code:'bad'},{max_chars:20000}]) {
    assert.throws(()=>normalizeJohnReadArguments('browser.hosted.inspect',{...args,...fields}),/john_read_arguments_invalid/);
  }
});
test('opt-in browser routes only this read and verifies the returned target',async()=>{
  const gate=createNavigationGateway({instance:'loaded-posts-fixture'});
  await gate.listen(0,['127.0.0.1']);
  const base='ws://127.0.0.1:'+gate._bound[0].address().port;
  const gateway=base+'/assistant';
  let ext, wrong=false, duplicate=false, reads=0;
  try {
    ext=new WebSocket(base+'/extension');
    await new Promise((ok,no)=>{ext.once('open',ok);ext.once('error',no)});
    ext.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id}}));
    await new Promise(ok=>ext.once('message',ok));
    ext.on('message', data=>{
      const req=JSON.parse(String(data));
      if(req.method==='tabs.list'){
        const tabs=[{id:42,url},{id:17,url:'https://example.org/not-the-requested-tab'}];
        if(duplicate) tabs.push({id:9,url});
        ext.send(JSON.stringify({jsonrpc:'2.0',id:req.id,result:{tabs}}));
        return;
      }
      assert.equal(req.method,'page.evaluate');
      assert.equal(req.params.tabId,42);
      assert.equal(req.params.expectedUrl,url);
      reads++;
      ext.send(JSON.stringify({jsonrpc:'2.0',id:req.id,result:{tab:{id:42,url:wrong?url+'/other':url},value:{matched:true,posts:[{text:'Atelier',url:'https://other.example/posts/5',ignored:'private'}]}}}));
    });
    const withId=createHostedBrowserCapabilities({gateway,localReadBrowserInstanceId:browser_instance_id});
    const withoutId=createHostedBrowserCapabilities({gateway,localReadBrowserInstanceId:'another'});
    const get=(caps)=>caps.find(c=>c.name==='browser.hosted.inspect');
    await assert.rejects(()=>get(withoutId).execute(args),e=>e.code==='BROWSER_LOADED_POSTS_TARGET_INVALID');
    await assert.rejects(()=>get(withId).execute({action:'tabs',browser_instance_id}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
    assert.deepEqual(await get(withId).execute(args),{tab_id:42,posts:[{text:'Atelier',url:null,date:null,truncated:false}],truncated:false});
    wrong=true;
    await assert.rejects(()=>get(withId).execute(args),e=>e.code==='BROWSER_ELEMENT_TARGET_UNCONFIRMED');
    const {tab_id,...byUrl}=args;
    wrong=false;
    assert.equal((await get(withId).execute(byUrl)).tab_id,42);
    duplicate=true;
    await assert.rejects(()=>get(withId).execute(byUrl),e=>e.code==='BROWSER_LOADED_POSTS_TAB_NOT_UNIQUE');
    assert.equal(reads,3);
  } finally {ext?.close();await gate.close()}
});
