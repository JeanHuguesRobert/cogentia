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

test('native binding title owns only its prefix and survives title replacements',async()=>{
 const {projectDocumentTitlePrefix}=await import('../title-projection.js');
 const {runInNewContext}=await import('node:vm');
 const location=new URL(url),window={},attributes=new Map(),document={head:{},title:'Original',documentElement:{getAttribute:k=>attributes.get(k)??null}};
 let cb;
 class MutationObserver{constructor(fn){this.fn=fn;}observe(){cb=this.fn;}disconnect(){if(cb===this.fn)cb=null;}}
 const run=needed=>runInNewContext('('+projectDocumentTitlePrefix.toString()+')('+[location.href,'! ',needed,'[COGENTIA JUDGMENT','data-cogentia-title-attention'].map(x=>JSON.stringify(x)).join(',')+')',{location,window,document,MutationObserver});
 assert.equal(run(true).marked,true);assert.equal(document.title,'! Original');
 document.title='Rewritten';cb();assert.equal(document.title,'! Rewritten');
 run(true);assert.equal(document.title,'! Rewritten');
 run(false);assert.equal(document.title,'Rewritten');
 attributes.set('data-cogentia-title-attention','true');cb();assert.equal(document.title,'! Rewritten');
 attributes.delete('data-cogentia-title-attention');cb();assert.equal(document.title,'Rewritten');
 document.title='! Personal';run(true);run(false);assert.equal(document.title,'! Personal');
 document.title='[COGENTIA JUDGMENT - NE PAS INTERAGIR] | Job';run(true);assert.match(document.title,/^\[COGENTIA JUDGMENT/);
 document.title='Next';run(true);location.pathname='/c/different';document.title='Different';cb();assert.equal(document.title,'Different');assert.equal(cb,null);
});

test('human response attention distinguishes observed completion, stop, baseline, branch and foreground',async()=>{
 const {advanceConversationAttention:advance}=await import('./chatgpt-conversation.js');
 const done=(u,r)=>({state:'completed_observed',user_key:u,response_ids:[r]});
 const gen=u=>({state:'generating',user_key:u,response_ids:[]});
 let s=advance(null,done('u1','r1'));assert.equal(s.pending,null);
 s=advance(s,done('u0','r0'));assert.equal(s.pending,null,'branch is not completion');
 s=advance(s,gen('u2'));s=advance(s,done('u2','r2'));assert.ok(s.pending);
 const pending=s.pending;s=advance(s,done('u2','r2'));assert.equal(s.pending,pending);
 s=advance(s,done('u2','r2'),{visible:true});assert.equal(s.pending,null);
 s=advance(s,gen('u3'));s=advance(s,gen('u3'),{stop:true});
 s=advance(s,done('u3','r3'));assert.equal(s.pending,null,'stop is not completion even with final markers');
 s=advance(s,gen('u4'));s=advance(s,{state:'render_failed'});s=advance(s,done('u4','r4'));assert.equal(s.pending,null);
 s=advance(s,gen('u5'));s=advance(s,done('u5','r5'),{visible:true});assert.equal(s.pending,null);
 s=advance(s,gen('u6'));s=advance(s,done('u5','r5'));assert.equal(s.pending,null,'unrelated view');
});
