import test from 'node:test';
import assert from 'node:assert/strict';
import {isConversationUrl,conversationMarkdown,captureConversation,readRenderedConversation} from './conversation-markdown.js';
import {hidePanel,enablePanel} from './side-panel-controls.js';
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
