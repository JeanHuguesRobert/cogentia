import test from 'node:test';
import assert from 'node:assert/strict';
import {isConversationUrl,conversationMarkdown,captureConversation,readRenderedConversation} from './conversation-markdown.js';
import {hidePanel,enablePanel,showPanel,navigatorPanelSender,isNavigatorUrl,openExtendedNavigator,NAVIGATOR_URL} from './side-panel-controls.js';
const url='https://chatgpt.com/c/fixture';
test('exact conversation URL and local Markdown preserve message order and failures',()=>{
 assert(isConversationUrl(url));assert(!isConversationUrl('https://chatgpt.com/'));assert(!isConversationUrl('https://chatgpt.com.example.org/c/fixture'));
 const result=conversationMarkdown({url,title:'Inox : test',messages:[{role:'user',text:'bonjour\nmonde'},{role:'assistant',text:'Réponse'},{role:'assistant',text:'',renderFailed:true}]},'2026-12-27');
 assert.equal(result.filename,'Inox - test.md');assert.equal(result.count,3);assert.equal(result.failed,1);
 assert.match(result.markdown,/## 1 — user\n\nbonjour\nmonde[\s\S]*## 2 — assistant\n\nRéponse[\s\S]*Rendu de la réponse en échec/);
 assert.throws(()=>conversationMarkdown({messages:[]}),/Aucun message/);
});
test('local capture binds exact tab and URL before using fixed extraction function',async()=>{
 const target={id:1,windowId:2,url};let calls=0;
 const browser={tabs:{get:async()=>target},scripting:{executeScript:async args=>{
  calls++;assert.equal(args.func,readRenderedConversation);assert.deepEqual(args.target,{tabId:1,frameIds:[0]});assert.deepEqual(args.args,[url]);
  return [{result:{url,title:'T',messages:[{role:'user',text:'x'}]}}];
 }}};
 assert.equal((await captureConversation(browser,target)).count,1);
 await assert.rejects(captureConversation(browser,{...target,url:'https://chatgpt.com/c/other'}),/tab_changed/);
 assert.equal(calls,1);
});
test('native close, legacy disable, reopen enable, and native failure fallback',async()=>{
 const calls=[];const api={close:async x=>calls.push(x),setOptions:async x=>calls.push(x),getOptions:async()=>({enabled:false})};
 assert.equal(await hidePanel(api,7),'native');assert.deepEqual(calls,[{windowId:7}]);
 delete api.close;assert.equal(await hidePanel(api,7),'disabled');await enablePanel(api);
 assert.deepEqual(calls,[{windowId:7},{enabled:false},{enabled:true}]);
 api.close=async()=>{throw Error('unsupported');};assert.equal(await hidePanel(api,7),'disabled');
});

test('native gesture bridge accepts only the local Navigator top frame and opens the correct window',async()=>{
 const sender={id:'extension',frameId:0,url:NAVIGATOR_URL+'#browser=fixture&tab=1',tab:{windowId:7,url:NAVIGATOR_URL}};
 assert(navigatorPanelSender(sender,'extension'));
 for(const patch of [{id:'other'},{frameId:1},{url:'http://127.0.0.1:41594/'},{url:NAVIGATOR_URL+'?x=1'},{tab:{windowId:7,url:'https://example.test/'}}])
  assert(!navigatorPanelSender({...sender,...patch},'extension'));
 assert(!isNavigatorUrl('https://127.0.0.1:41593/'));
 const calls=[];let enabled=false;
 const api={open:async x=>{calls.push(['open',x]);if(!enabled)throw Error('disabled');},getOptions:async()=>({enabled}),setOptions:async x=>{enabled=x.enabled;calls.push(['set',x]);}};
 await showPanel(api,7);
 assert.deepEqual(calls,[['open',{windowId:7}],['set',{enabled:true}],['open',{windowId:7}]]);
 await assert.rejects(showPanel({},7),/indisponible/);
});
test('extended view reuses the exact tab, transfers only native identity and never guesses a remote loopback',async()=>{
 const calls=[];const source={id:1,windowId:7,url:'https://chatgpt.com/c/fixture'};
 const navigator={id:2,windowId:7,url:NAVIGATOR_URL,title:'Navigator — Core'};
 let tabs=[source,navigator];
 const browser={tabs:{query:async()=>tabs,get:async id=>tabs.find(t=>t.id===id),update:async(id,x)=>calls.push(['update',id,x]),create:async x=>{calls.push(['create',x]);return {id:99};}},windows:{update:async(id,x)=>calls.push(['window',id,x])}};
 assert.deepEqual(await openExtendedNavigator(browser,{browserId:'fracta2-hosted',windowId:7,source}),{created:false,tabId:2});
 assert.deepEqual(calls,[['update',2,{active:true,url:NAVIGATOR_URL+'#browser=fracta2-hosted&tab=1'}],['window',7,{focused:true}]]);
 tabs=[source];calls.length=0;
 await assert.rejects(openExtendedNavigator(browser,{browserId:'thinkpad-chrome',windowId:7,source}),/non observée/);assert.equal(calls.length,0);
 assert.deepEqual(await openExtendedNavigator(browser,{browserId:'fracta2-hosted',windowId:7,source}),{created:true,tabId:99});
 assert.deepEqual(calls,[['create',{windowId:7,url:NAVIGATOR_URL+'#browser=fracta2-hosted&tab=1',active:true}]]);
 tabs=[source,navigator,{...navigator,id:3}];calls.length=0;
 await assert.rejects(openExtendedNavigator(browser,{browserId:'fracta2-hosted',windowId:7,source}),/ambiguë/);assert.equal(calls.length,0);
 tabs=[source,{...navigator,pendingUrl:NAVIGATOR_URL}];
 await assert.rejects(openExtendedNavigator(browser,{browserId:'fracta2-hosted',windowId:7,source}),/non confirmée/);assert.equal(calls.length,0);
});

test('turn boundary uses rendered roles and final response identity without reading text',async()=>{
 const {readRenderedTurnBoundary}=await import('./conversation-markdown.js');
 const {runInNewContext}=await import('node:vm');
 const element=(attributes={},extra={})=>({getAttribute:k=>attributes[k]??null,hasAttribute:k=>Object.hasOwn(attributes,k),
   querySelector:()=>null,get innerText(){throw Error('text must not be read')},...extra});
 const user=element({'data-conversation-role':'user'},{closest:()=>element({'data-transcript-key':'user-message-fixture'})});
 const parent=element({'data-final-response':'','data-chatgpt-search-message-ids':'message-1 message-1'});
 const container=element({'data-local-conversation-final-assistant':'','data-transcript-key':'assistant-item'});
 const assistant=element({'data-conversation-role':'assistant'},{parentElement:parent,closest:()=>container});
 const run=({nodes=[user,assistant],generating=false,legacy=[]}={})=>{
   const main={querySelectorAll:s=>s==='[data-conversation-role]'?nodes:legacy};
   return runInNewContext('('+readRenderedTurnBoundary.toString()+')('+JSON.stringify(url)+')',{
    location:{href:url},document:{querySelector:s=>s==='main'?main:s.startsWith('#prompt-textarea')?{}:generating?{}:null}});
 };
 const complete=run();
 assert.equal(complete.state,'completed_observed');
 assert.equal(complete.visible_messages,2);
 assert.equal(complete.response_ids.join(','),'message-1');
 assert.equal(complete.user_key,'user-message-fixture');
 assert.equal(run({generating:true}).state,'generating');
 assert.equal(run({nodes:[user]}).state,'user_message_observed');
 const old=element({'data-message-author-role':'assistant','data-message-id':'legacy-1'},{closest:()=>null});
 assert.equal(run({nodes:[],legacy:[old]}).state,'idle_observed');
});

test('conversation concurrency compares identities and observable boundaries only',async()=>{
 const {conversationIdentity,compareConversationBoundaries,inspectConversationPeers,activateConversationPeer}=await import('./conversation-markdown.js');
 const a={id:1,windowId:1,url:'https://chatgpt.com/c/abc?src=history'},b={id:2,windowId:2,url:'https://chatgpt.com/c/abc#other'},c={id:3,windowId:1,url:'https://chatgpt.com/c/xyz'};
 assert.equal(conversationIdentity(a.url),conversationIdentity(b.url));
 assert.notEqual(conversationIdentity(a.url),conversationIdentity(c.url));
 assert.equal(conversationIdentity('https://example.com/c/abc'),null);
 const idle=(u,r)=>({state:'completed_observed',user_key:u,response_ids:r});
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('u',['r'])),'same');
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('u',['s'])),'different');
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('v',[])),'different');
 assert.equal(compareConversationBoundaries(idle('u',[]),idle('u',[])),'unknown');
 assert.equal(compareConversationBoundaries(idle('u',['r']),{state:'generating'}),'active');
 assert.equal(compareConversationBoundaries(idle('u',['r']),null),'unknown');
 let tabs=[a,b,c],calls=[];
 const browser={tabs:{query:async()=>tabs,get:async id=>tabs.find(t=>t.id===id),update:async(id,v)=>calls.push([id,v])},windows:{update:async(id,v)=>calls.push([id,v])},scripting:{executeScript:async({target})=>[{result:idle('u',[String(target.tabId)])}]}};
 assert.deepEqual(await inspectConversationPeers(browser,a),{peers:[{id:2,windowId:2,relation:'different'}]});
 await activateConversationPeer(browser,a,2);
 assert.deepEqual(calls,[[2,{active:true}],[2,{focused:true}]]);
 await assert.rejects(activateConversationPeer(browser,a,3),/peer_changed/);
 tabs=[a,{...b,discarded:true},c];assert.deepEqual(await inspectConversationPeers(browser,a),{peers:[{id:2,windowId:2,relation:'unknown'}]});
 tabs=[a,c];assert.deepEqual(await inspectConversationPeers(browser,a),{peers:[]});
});
