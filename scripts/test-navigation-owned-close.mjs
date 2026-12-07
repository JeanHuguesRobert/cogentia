import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {createNavigationGateway} from './ops/navigation-assistant-gateway.js';
import {createGatewaySession} from './lib/navigation-assistant/gateway-session.js';
import {createOwnedChatgptTabs} from '../browser-extension/owned-chatgpt-tabs.js';

test('live gateway requires a lease; reconnected extension rejects old ownership even for the same ID',async()=>{
 const gateway=createNavigationGateway({instance:'owned-test'});
 await gateway.listen(0,['127.0.0.1']);
 const port=gateway._bound[0].address().port;
 const url='ws://127.0.0.1:'+port, browser_instance_id='owned-test-browser';
 const sessions=[];
 let removals=0, forwarded=0;
 async function extension(){
   const peer=new WebSocket(url+'/extension');
   const owned=createOwnedChatgptTabs({tabs:{async create(p){return {id:42,...p};},
     async get(id){return {id,url:'https://chatgpt.com/'};},
     async remove(){removals++;}}});
   peer.on('message',async raw=>{
     const x=JSON.parse(raw);
     if(!['tabs.createOwned','tabs.closeOwned'].includes(x.method))return;
     forwarded++;
     try{const result=await (x.method==='tabs.createOwned'?owned.create(x.params):owned.close(x.params));
       peer.send(JSON.stringify({jsonrpc:'2.0',id:x.id,result}));}
     catch(e){peer.send(JSON.stringify({jsonrpc:'2.0',id:x.id,error:{code:-32028,message:e.message}}));}
   });
   await once(peer,'open');
   const registered=once(peer,'message');
   peer.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id}}));
   const [ack]=await registered;
   assert.equal(JSON.parse(ack).result.registered,true);
   return peer;
 }
 const opt={WebSocketClass:WebSocket,timeoutMs:1500};
 try{
   let peer=await extension();
   const creator=await createGatewaySession(url+'/assistant',opt);sessions.push(creator);
   const closer=await createGatewaySession(url+'/assistant',opt);sessions.push(closer);
   const newTab=()=>creator.call('tabs.createOwned',{browser_instance_id,url:'https://chatgpt.com/',active:false});
   const first=await newTab();
   const params={browser_instance_id,tabId:42,ownershipRef:first.ownershipRef};
   await assert.rejects(closer.call('tabs.closeOwned',params),/requires the current tab lease/);
   assert.equal(forwarded,1);
   const disconnected=once(peer,'close');
   peer.close();await disconnected;
   peer=await extension();
   const second=await newTab();
   assert.notEqual(first.ownershipRef,second.ownershipRef);
   await closer.withTabLease(browser_instance_id,42,async owner=>{
     await assert.rejects(owner.call('tabs.closeOwned',params),/not_current/);
     assert.equal(removals,0);
     assert.deepEqual(await owner.call('tabs.closeOwned',{...params,ownershipRef:second.ownershipRef}),{closedTabId:42});
   });
   assert.equal(removals,1);
 }finally{
   for(const s of sessions)s.close();
   await gateway.close();
 }
});

test('Fracta2 module refuses startup without opt-in and separate provider-channel configuration',async()=>{
 const {createMcpBrowserLifecycle}=await import('./ops/chatgpt-mcp-fifo-fracta2.mjs');
 await assert.rejects(createMcpBrowserLifecycle({browserInstanceId:'fracta2-hosted',env:{}}),/fifo_disabled/);
 await assert.rejects(createMcpBrowserLifecycle({browserInstanceId:'fracta2-hosted',
   env:{COGENTIA_MAGISTRAL_MCP_FIFO_ENABLE:'1'}}),/channel_or_transport_not_configured/);
});
