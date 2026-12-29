import test from 'node:test';
import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {createNavigationGateway} from '../ops/navigation-assistant-gateway.js';
import {createHostedBrowserCapabilities} from './hosted-browser-capabilities.js';
import {SAFE_DOM_STRUCTURE_CODE} from './browser-safe-dom-structure.js';

test('versioned registered personal extension supports ordinary gateway inspection without per-device opt-in',async()=>{
 const gate=createNavigationGateway({instance:'registered-inspect-fixture'});
 await gate.listen(0,['127.0.0.1']);
 const base='ws://127.0.0.1:'+gate._bound[0].address().port;
 const id='personal-chromium-fixture',url='https://example.org/editor';
 let ext,decoy,versioned=false;
 const seen=[];
 const epoch='a'.repeat(32);
 const target={browser_instance_id:id,tab_id:42,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
 try{
  ext=new WebSocket(base+'/extension');
  await new Promise((ok,no)=>{ext.once('open',ok);ext.once('error',no)});
  ext.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:id}}));
  await new Promise(ok=>ext.once('message',ok));
  ext.on('message',data=>{
   const req=JSON.parse(String(data));
   seen.push(req.method);
   // The gateway consumes the routing selector before forwarding.
   assert.equal(req.params.browser_instance_id,undefined);
   const tab={id:42,url,title:'Fixture'};
   let result;
   if(req.method==='tabs.list')result={tabs:[tab]};
   else{
    assert.equal(req.method,'page.evaluate');
    assert.equal(req.params.tabId,42);
    const code=req.params.code;
    const value=code.includes('resolveElementUid')&&code.includes('Fixture caption')
      ?{ok:true,insertedLength:15,document_epoch:epoch,uid:target.uid,submitted:false}
      :code===SAFE_DOM_STRUCTURE_CODE
      ?{title:'Fixture',origin:'https://example.org',forms:1,fields:[{tag:'div',contenteditable:true,value:'NOT_EXPOSED'}]}
      :code.includes('iframe')?{origin:'https://example.org',frames:[]}
      :{title:'Fixture',url,text:'Neutral fixture text',links:[{label:'Document',url:'https://example.org/doc',secret:'discard'}]};
    result={tab,value};
   }
   ext.send(JSON.stringify({jsonrpc:'2.0',id:req.id,result}));
  });
  decoy=new WebSocket(base+'/extension');
  await new Promise((ok,no)=>{decoy.once('open',ok);decoy.once('error',no)});
  decoy.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:'fracta2-hosted'}}));
  await new Promise(ok=>decoy.once('message',ok));
  decoy.on('message',()=>assert.fail('wrong instance selected'));
  const caps=createHostedBrowserCapabilities({gateway:base+'/assistant',
    localReadBrowserInstanceId:'different-instance',
    frameTransport:{withFrame(){throw Error('wrong CDP transport')}}});
  const read=caps.find(c=>c.name==='browser.hosted.inspect');
  const select={browser_instance_id:id};
  await assert.rejects(()=>read.execute({...select,action:'tabs'}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  const fill=caps.find(c=>c.name==='browser.form.fill');
  const args={...select,tab_id:42,expected_url:url,element_target:target,field_kind:'contenteditable',text:'Fixture caption'};
  await assert.rejects(()=>fill.execute(args),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  ext.send(JSON.stringify({type:'bridge.hello',extensionVersion:'1.0.22',protocolVersion:2}));
  const inventory=caps.find(c=>c.name==='browser.navigation.instances');
  // Wait for the hello to be visible, not an arbitrary fixed sleep.
  for(let i=0;i<20&&!versioned;i++){
   const r=await inventory.execute();
   versioned=r.browsers.some(b=>b.browser_instance_id===id&&b.extension_version==='1.0.22');
  }
  assert.ok(versioned);
  assert.equal((await read.execute({...select,action:'tabs'})).tabs[0].url,'https://example.org');
  assert.equal((await read.execute({...select,action:'tabs',include_url:true})).tabs[0].url,url);
  const structure=await read.execute({...select,action:'structure',tab_id:42});
  assert.equal(structure.fields[0].contenteditable,true);
  assert.ok(!JSON.stringify(structure).includes('NOT_EXPOSED'));
  assert.equal((await read.execute({...select,action:'frames',tab_id:42})).frame_identity,'dom_index_not_cdp_frame_id');
  const plain=await read.execute({...select,action:'context',tab_id:42,max_chars:7});
  assert.equal(plain.text,'Neutral');assert.equal(plain.links,undefined);
  const doc=await read.execute({...select,action:'context',tab_id:42,include_url:true,include_links:true});
  assert.deepEqual(doc.links,[{label:'Document',url:'https://example.org/doc'}]);
  await assert.rejects(()=>read.execute({...select,action:'frame_tree',tab_id:42,expected_url:url}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  await assert.rejects(()=>read.execute({browser_instance_id:'absent',action:'tabs'}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  const interact=caps.find(c=>c.name==='browser.hosted.interact');
  await assert.rejects(()=>interact.execute({...select,action:'activate',tab_id:42}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  const receipt=await fill.execute(args);
  assert.deepEqual(receipt,{ok:true,inserted_length:15,tab_id:42,element_target:target,submitted:false});
  await assert.rejects(()=>fill.execute({...args,element_target:{...target,frame_id:'other-frame'},expected_frame_origin:'https://example.org'}),e=>e.code==='BROWSER_INSTANCE_UNSUPPORTED');
  await assert.rejects(()=>fill.execute({...args,element_target:{...target,browser_instance_id:'fracta2-hosted'}}),e=>e.code==='BROWSER_ELEMENT_TARGET_INVALID');
  assert.deepEqual(seen,['tabs.list','tabs.list','page.evaluate','page.evaluate','page.evaluate','page.evaluate','page.evaluate']);
 }finally{ext?.close();decoy?.close();await gate.close()}
});
