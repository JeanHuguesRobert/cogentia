import test from 'node:test';
import assert from 'node:assert/strict';
const url='https://chatgpt.com/c/fixture';
test('turn boundary uses rendered roles and final response identity without reading text',async()=>{
 const {readRenderedTurnBoundary}=await import('./chatgpt-conversation.js');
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


test('conversation identity and comparison require observed metadata, not content',async()=>{
 const {conversationIdentity,compareConversationBoundaries}=await import('./chatgpt-conversation.js');
 assert.equal(conversationIdentity('https://chatgpt.com/c/abc?src=history'),conversationIdentity('https://chatgpt.com/c/abc#other'));
 assert.equal(conversationIdentity('https://example.com/c/abc'),null);
 const idle=(u,r)=>({state:'completed_observed',user_key:u,response_ids:r});
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('u',['r'])),'same');
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('u',['s'])),'different');
 assert.equal(compareConversationBoundaries(idle('u',['r']),idle('v',[])),'different');
 assert.equal(compareConversationBoundaries(idle('u',[]),idle('u',[])),'unknown');
 assert.equal(compareConversationBoundaries(idle('u',['r']),{state:'generating'}),'active');
 assert.equal(compareConversationBoundaries(idle('u',['r']),null),'unknown');
});
