import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {siteEditorProjection,projectSiteEditorRole,facebookAdapterSource,siteOwnCommentReader} from './browser-site-adapters.js';
import {compileUidStructure} from './browser-element-target.js';
import {compileNonSecretFormFill} from './browser-form-script.js';
import {createFormPlanner} from './browser-form-recipes.js';
import {createInoxComparisonPlanner} from './browser-inox-recipe.js';
const url='https://www.facebook.com/post/fixture',role='facebook.comment-composer',epoch='a'.repeat(32);
const target={browser_instance_id:'fixture',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
function node(label,kind='rich'){
 const attrs={'aria-label':label,'role':kind==='rich'?'textbox':null,'contenteditable':kind==='rich'?'true':null};
 return {tagName:kind==='rich'?'DIV':'INPUT',type:'text',isContentEditable:kind==='rich',disabled:false,readOnly:false,
  isConnected:true,innerText:'old draft',getAttribute:k=>attrs[k]??null,setLabel(v){attrs['aria-label']=v},
  matches:selector=>selector==='[role="textbox"][contenteditable="true"]'&&kind==='rich'};
}
function environment(nodes,href=url){
 const selection={removeAllRanges(){},addRange(){}};
 const registry={epoch,elementUid:el=>epoch+':'+(nodes.indexOf(el)+1),resolveElementUid:uid=>nodes[Number(uid.split(':')[1])-1]};
 const doc={title:'Fixture',forms:[],querySelectorAll:s=>s==='iframe'?[]:s==='[role="textbox"][contenteditable="true"]'?nodes.filter(n=>n.isContentEditable):nodes,
  getSelection:()=>selection,createRange:()=>({selectNodeContents(){}}),
  execCommand(name,ui,text){if(name==='delete')doc.activeElement.innerText='';else if(name==='insertParagraph')doc.activeElement.innerText+='\n';else doc.activeElement.innerText+=text;return true}};
 for(const el of nodes)el.focus=()=>{doc.activeElement=el};
 const window={__cogentiaNavigationAssistant:{elementIdentity:registry,adapters:{},elementSignature:()=>({})}};
 return {document:doc,location:{href,origin:new URL(href).origin},window};
}
test('site selection matches exact HTTPS domain boundary and allowlists roles',()=>{
 for(const u of [url,'https://m.facebook.com','https://facebook.com'])assert.equal(siteEditorProjection(u).id,'facebook');
 for(const u of ['https://facebook.com.example.org','https://evilfacebook.com','http://facebook.com','https://facebook.com@evil.example','https://user@facebook.com','https://corsematin.com']){
  assert.equal(siteEditorProjection(u),null);assert.deepEqual(projectSiteEditorRole(u,role),{});
  assert.ok(!compileUidStructure(u).includes('function editorRole'));
 }
 assert.deepEqual(projectSiteEditorRole(url,'PRIVATE_PERSON'),{});
 assert.deepEqual(projectSiteEditorRole(url,role),{semantic_role:role});
});
test('canonical adapter and UID projection share recognition; no personalized labels or text returned',()=>{
 const french=node('Commenter en tant que PRIVATE_PERSON'),english=node('Comment as PRIVATE_PERSON'),reply=node('Répondre à PRIVATE_PERSON'),other=node('Search','plain');
 const env=environment([french,english,reply,other]);env.document.activeElement=french;
 const raw=runInNewContext(compileUidStructure(url),env);
 assert.deepEqual(Array.from(raw.fields,f=>f.semantic_role),[role,role,null,null]);
 assert.deepEqual(Array.from(raw.fields,f=>f.focused),[true,false,false,false]);
 env.document.activeElement=english;
 assert.deepEqual(Array.from(runInNewContext(compileUidStructure(url),env).fields,f=>f.focused),[false,true,false,false]);
 env.document.activeElement=french;
 runInNewContext(facebookAdapterSource(),env);
 assert.equal(env.window.__cogentiaNavigationAssistant.adapters.facebook.commentComposer().count,2);
 assert.ok(compileUidStructure(url).length<16000);
 assert.ok(!JSON.stringify(raw).includes('PRIVATE_PERSON'));assert.ok(!JSON.stringify(raw).includes('old draft'));
 assert.equal(raw.element_uids[0],target.uid);
});
test('role-specific plan selects among unrelated editors, rejects ambiguity and other origin',async()=>{
 const fields=[{tag:'div',contenteditable:true,disabled:false,readonly:false,semantic_role:role,element_target:target},
  {tag:'textarea',disabled:false,readonly:false,element_target:{...target,uid:epoch+':2'}}];
 const input={structure:{origin:new URL(url).origin,truncated:false,fields},expected_url:url,operation:'replace-all',selection:'unique',
  semantic_role:role,browser_instance_id:'fixture',tab_id:7,text:'fixture only'};
 const reference=createFormPlanner();
 const planners=[reference];
 if(process.env.COGENTIA_INOX_DIRECTORY)planners.push(await createInoxComparisonPlanner(process.env.COGENTIA_INOX_DIRECTORY));
 for(const planner of planners){
  assert.deepEqual(planner.plan(input),reference.plan(input));
  assert.equal(planner.plan(input).arguments.semantic_role,role);
  assert.deepEqual(planner.plan(input).arguments.element_target,target);
  assert.throws(()=>planner.plan({...input,semantic_role:undefined}),/ambiguous/);
  assert.throws(()=>planner.plan({...input,structure:{...input.structure,fields:[...fields,fields[0]]}}),/ambiguous/);
  assert.throws(()=>planner.plan({...input,expected_url:'https://example.org',structure:{...input.structure,origin:'https://example.org'}}),/role_unsupported/);
 }
});
test('role is checked on the same UID immediately before editing; no retry or substitute',()=>{
 const el=node('Comment as PRIVATE_PERSON'),env=environment([el]);
 const args={elementTarget:target,expectedUrl:url,text:'new draft',fieldKind:'contenteditable',semanticRole:role};
 const code=compileNonSecretFormFill(args);
 assert.equal(runInNewContext(code,env).ok,true);assert.equal(el.innerText,'new draft');
 el.setLabel('Reply to PRIVATE_PERSON');assert.equal(runInNewContext(code,env).reason,'element_role_changed');
 el.setLabel('Comment as PRIVATE_PERSON');el.focus=()=>{env.document.activeElement=el;el.setLabel('Reply to PRIVATE_PERSON')};
 assert.equal(runInNewContext(code,env).reason,'element_role_changed');assert.equal(el.innerText,'new draft');
 assert.throws(()=>compileNonSecretFormFill({...args,expectedUrl:'https://example.org'}),/semantic_role_invalid/);
 assert.throws(()=>compileNonSecretFormFill({...args,elementTarget:undefined,fieldIndex:0}),/semantic_role_invalid/);
});

test('post-edit role change reports unconfirmed effect, not a pre-edit stale target',()=>{
 const el=node('Comment as PRIVATE_PERSON'),env=environment([el]);
 env.document.execCommand=(name,ui,text)=>{if(name==='delete')el.innerText='';else {el.innerText=text;el.setLabel('Reply to PRIVATE_PERSON')}return true};
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:url,text:'new draft',fieldKind:'contenteditable',semanticRole:role});
 assert.equal(runInNewContext(code,env).reason,'element_role_changed_after_edit');
 assert.equal(el.innerText,'new draft');
});

test('site role uses the default Inox planning route in a composed release',
 {skip:!process.env.COGENTIA_INOX_DIRECTORY},async()=>{
 const {prepareFormAssistRequest}=await import('./browser-form-recipe-runner.js');
 const fields=[{tag:'textarea',disabled:false,readonly:false,element_target:{...target,uid:epoch+':2'}},
  {tag:'div',contenteditable:true,disabled:false,readonly:false,semantic_role:role,element_target:target}];
 const req=await prepareFormAssistRequest({inspect:async()=>({origin:new URL(url).origin,truncated:false,fields}),
  expected_url:url,operation:'replace-all',selection:'unique',semantic_role:role,
  browser_instance_id:'fixture',tab_id:7,text:'fixture only',request_id:'role-default-inox'});
 assert.deepEqual(req.input.arguments.element_target,target);
 assert.equal(req.input.arguments.semantic_role,role);
});

test('editor context projects only a bounded cancellation relationship in its own scope',async()=>{
 const {editorContext}=await import('../../browser-stdlib/adapters/facebook-editor.js');
 const {projectEditorContext}=await import('./browser-site-adapters.js');
 const editor=node('Commenter en tant que PRIVATE_PERSON'),composer=node('Commenter en tant que PRIVATE_PERSON');
 const cancel={getAttribute:()=>null,innerText:'Annuler',getClientRects:()=>[{}],
   contains:n=>n===cancel,closest:()=>cancel};
 editor.contains=n=>n===editor;composer.contains=n=>n===composer;
 const scope={querySelectorAll:s=>s==='[contenteditable="true"]'?[editor]:[cancel],
  contains:n=>[editor,cancel,scope].includes(n)};
 const common={querySelectorAll:s=>s==='[contenteditable="true"]'?[editor,composer]:[cancel]};
 editor.parentElement=scope;scope.parentElement=common;composer.parentElement=common;
 const registry={elementUid:n=>epoch+':'+([scope,cancel].indexOf(n)+1)};
 const context=editorContext(editor,registry);
 assert.deepEqual(context,{scope_uid:epoch+':1',cancel_uid:epoch+':2',ancestor_distance:1,actionable:true});
 assert.equal(editorContext(composer,registry),null);
 assert.deepEqual(projectEditorContext(url,{...context,private_text:'discard me'},epoch),{edit_context:context});
 assert.deepEqual(projectEditorContext(url,{...context,cancel_uid:'b'.repeat(32)+':2'},epoch),{});
 assert.deepEqual(projectEditorContext('https://example.org',context,epoch),{});
 cancel.getClientRects=()=>[];assert.equal(editorContext(editor,registry),null);
 cancel.getClientRects=()=>[{}];cancel.closest=()=>null;
 assert.equal(editorContext(editor,registry).actionable,false);
});


test('Facebook replacement stops after ignored deletion; never appends to uncleared draft',()=>{
 const el=node('Comment as fixture'),env=environment([el]);
 const calls=[];
 env.document.execCommand=(name,ui,text)=>{calls.push(name);return true};
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:url,text:'first\n\nsecond',fieldKind:'contenteditable',semanticRole:role});
 const receipt=runInNewContext(code,env);
 assert.equal(receipt.reason,'editor_clear_unconfirmed');
 assert.deepEqual(calls,['delete']);
 assert.equal(el.innerText,'old draft');
});
test('Facebook replacement uses explicit paragraph operations and independent normalized readback',()=>{
 const el=node('Comment as fixture'),env=environment([el]),calls=[];
 env.document.execCommand=(name,ui,text)=>{calls.push(name);
  if(name==='delete')el.innerText='';
  else if(name==='insertParagraph')el.innerText+='\n';
  else if(name==='insertText')el.innerText+=String(text).replace(/\n/g,'');
  return true;
 };
 const text='first\n\nsecond';
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:url,text,fieldKind:'contenteditable',semanticRole:role});
 const receipt=runInNewContext(code,env);
 assert.equal(receipt.ok,true);assert.equal(receipt.insertedLength,text.length);
 assert.deepEqual(calls,['delete','insertText','insertParagraph','insertParagraph','insertParagraph','insertText']);
 assert.equal(el.innerText,'first\n\n\nsecond');
});

test('standalone Facebook post composer is distinct from chat and comment editors',()=>{
 const postUrl='https://www.facebook.com/post/create',postRole='facebook.post-composer';
 const post=node('Quoi de neuf, fixture ?'),chat=node('Aa'),comment=node('Comment as fixture'),hidden=node('What\'s on your mind?');
 for(const n of [post,chat,comment,hidden]){
  n.ownerDocument={location:new URL(postUrl)};n.getClientRects=()=>[{}];
 }
 hidden.getClientRects=()=>[];
 const env=environment([post,chat,comment,hidden],postUrl);
 const raw=runInNewContext(compileUidStructure(postUrl),env);
 assert.deepEqual(Array.from(raw.fields,f=>f.semantic_role),[postRole,null,role,null]);
 assert.equal(raw.fields[0].edit_context,null);
 assert.deepEqual(projectSiteEditorRole(postUrl,postRole),{semantic_role:postRole});
 runInNewContext(facebookAdapterSource(),env);
 env.document.activeElement=post;
 assert.equal(env.window.__cogentiaNavigationAssistant.adapters.facebook.commentComposer().count,1);
 assert.equal(env.window.__cogentiaNavigationAssistant.adapters.facebook.insertComment('do not insert').ok,false);
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:postUrl,text:'Neutral draft',fieldKind:'contenteditable',semanticRole:postRole});
 assert.equal(runInNewContext(code,env).ok,true);assert.equal(post.innerText,'Neutral draft');
 assert.equal(chat.innerText,'old draft');assert.equal(comment.innerText,'old draft');
 post.ownerDocument.location=new URL('https://www.facebook.com/');
 assert.equal(runInNewContext(code,env).reason,'element_role_changed');
});

// Fixture for the observed Lexical state API. The actual editor is
// separately qualified by the live Reality Test.
function lexicalFixture(el,{discardBreaks=false,reject=false}={}){
 let state;
 const wrap=obj=>({toJSON:()=>obj});
 el.__lexicalEditor={getRootElement:()=>el,getEditorState:()=>state,
  parseEditorState:json=>wrap(JSON.parse(json)),setEditorState(next){
   if(reject)throw Error('fixture refusal');
   state=next;
   el.innerText=next.toJSON().root.children[0].children.map(n=>n.type==='linebreak'?(discardBreaks?'':'\n'):n.text).join('');
  }};
}
test('Instagram caption recognition and Lexical state replacement preserve exact lines and hashtags',()=>{
 const igUrl='https://www.instagram.com/',igRole='instagram.caption-composer';
 const caption=node('Ajoutez une légende...'),other=node('Message'),hidden=node('Ajoutez une légende...');
 for(const n of [caption,other,hidden]){
  n.getClientRects=()=>[{}];n.closest=()=>({});
  const original=n.getAttribute;
  n.getAttribute=k=>k==='aria-placeholder'?(n===other?'Message':'Ajoutez une légende...'):original(k);
 }
 hidden.getClientRects=()=>[];
 const env=environment([caption,other,hidden],igUrl);
 const raw=runInNewContext(compileUidStructure(igUrl),env);
 assert.deepEqual(Array.from(raw.fields,f=>f.semantic_role),[igRole,null,null]);
 assert.deepEqual(projectSiteEditorRole(igUrl,igRole),{semantic_role:igRole});
 assert.deepEqual(projectSiteEditorRole(url,igRole),{});
 lexicalFixture(caption);
 env.document.execCommand=()=>assert.fail('native state only');
 const text='First\n\nSecond\n#Corse';
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:igUrl,text,fieldKind:'contenteditable',semanticRole:igRole});
 assert.equal(runInNewContext(code,env).ok,true);
 assert.equal(caption.innerText,text);
 assert.equal(other.innerText,'old draft');
 const nodes=caption.__lexicalEditor.getEditorState().toJSON().root.children[0].children;
 assert.equal(nodes.filter(n=>n.type==='linebreak').length,3);
 assert.equal(nodes.at(-1).type,'hashtag');
 caption.closest=()=>null;
 assert.equal(runInNewContext(code,env).reason,'element_role_changed');
});
test('Instagram refuses missing state API, rejected restore and lost visible newlines',()=>{
 const igUrl='https://www.instagram.com/',igRole='instagram.caption-composer';
 const el=node('Ajoutez une légende...');
 const get=el.getAttribute;
 el.getAttribute=k=>k==='aria-placeholder'?'Ajoutez une légende...':get(k);
 el.getClientRects=()=>[{}];el.closest=()=>({});
 const env=environment([el],igUrl);
 const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:igUrl,text:'one\n\ntwo',fieldKind:'contenteditable',semanticRole:igRole});
 assert.equal(runInNewContext(code,env).ok,false);
 assert.equal(el.innerText,'old draft');
 lexicalFixture(el,{reject:true});
 assert.equal(runInNewContext(code,env).ok,false);
 assert.equal(el.innerText,'old draft');
 lexicalFixture(el,{discardBreaks:true});
 const receipt=runInNewContext(code,env);
 assert.equal(receipt.ok,false);assert.equal(receipt.insertedLength,0);assert.equal(el.innerText,'onetwo');
});

test('French standalone post prompt variant is recognized only on the visible creation editor',()=>{
 const href='https://www.facebook.com/post/create',postRole='facebook.post-composer';
 const post=node('Que voulez-vous dire\u00a0?'),comment=node('Comment as fixture'),chat=node('Aa'),hidden=node('Que voulez-vous dire ?'),other=node('Que voulez-vous dire au sujet de ce commentaire ?');
 const nodes=[post,comment,chat,hidden,other];
 for(const n of nodes){n.ownerDocument={location:new URL(href)};n.getClientRects=()=>[{}];}
 hidden.getClientRects=()=>[];
 const env=environment(nodes,href);
 assert.deepEqual(Array.from(runInNewContext(compileUidStructure(href),env).fields,f=>f.semantic_role),[postRole,role,null,null,null]);
 post.ownerDocument.location=new URL('https://www.facebook.com/');
 assert.equal(runInNewContext(compileUidStructure(href),env).fields[0].semantic_role,null);
});

test('Facebook comment and post use the same Lexical engine as Instagram when observed on the bound target',()=>{
 for(const [href,semanticRole,label] of [[url,role,'Comment as fixture'],
  ['https://www.facebook.com/post/create','facebook.post-composer','Quoi de neuf, fixture ?']]){
  const el=node(label),other=node('Comment as other');
  el.ownerDocument={location:new URL(href)};el.getClientRects=()=>[{}];
  const env=environment([el,other],href);
  lexicalFixture(el);
  env.document.execCommand=()=>assert.fail('native Lexical, not DOM commands');
  const text='First\n\nSecond\n#Corse\n# literal heading';
  const code=compileNonSecretFormFill({elementTarget:target,expectedUrl:href,text,fieldKind:'contenteditable',semanticRole});
  const result=runInNewContext(code,env);
  assert.equal(result.ok,true);assert.equal(result.insertedLength,text.length);
  assert.equal(el.innerText,text);assert.equal(other.innerText,'old draft');
  const nodes=el.__lexicalEditor.getEditorState().toJSON().root.children[0].children;
  assert.equal(nodes.filter(n=>n.type==='hashtag').length,1);
 }
});

test('Lexical engine refusal never falls back to DOM insertion; absence probe has no effect',()=>{
 const el=node('Comment as fixture'),env=environment([el]);
 env.document.execCommand=()=>assert.fail('no alternate write');
 const args={elementTarget:target,expectedUrl:url,text:'one\n\ntwo',fieldKind:'contenteditable',semanticRole:role};
 let result=runInNewContext(compileNonSecretFormFill({...args,lexicalOnly:true}),env);
 assert.equal(result.reason,'lexical_engine_absent');assert.equal(el.innerText,'old draft');
 assert.equal(env.document.activeElement,undefined);
 lexicalFixture(el,{reject:true});
 result=runInNewContext(compileNonSecretFormFill(args),env);
 assert.equal(result.ok,false);assert.equal(el.innerText,'old draft');
 lexicalFixture(el,{discardBreaks:true});
 result=runInNewContext(compileNonSecretFormFill(args),env);
 assert.equal(result.ok,false);assert.equal(el.innerText,'onetwo');
});

test('shared Lexical engine respects exact destination policy, including caption length',()=>{
 const el=node('Ajoutez une légende...'),env=environment([el],'https://www.instagram.com/');
 const get=el.getAttribute;
 el.getAttribute=k=>k==='aria-placeholder'?'Ajoutez une légende...':get(k);
 el.getClientRects=()=>[{}];el.closest=()=>({});
 lexicalFixture(el);env.document.execCommand=()=>assert.fail('no alternative write');
 const result=runInNewContext(compileNonSecretFormFill({elementTarget:target,expectedUrl:'https://www.instagram.com/',text:'x'.repeat(2201),fieldKind:'contenteditable',semanticRole:'instagram.caption-composer'}),env);
 assert.equal(result.ok,false);assert.equal(el.innerText,'old draft');
});

test('TUI replacement shares Lexical engine and checks expected existing text',()=>{
 const el=node('Comment as fixture'),env=environment([el]);
 lexicalFixture(el);env.document.activeElement=el;
 env.document.execCommand=()=>assert.fail('no DOM commands for Lexical');
 runInNewContext(facebookAdapterSource(),env);
 const adapter=env.window.__cogentiaNavigationAssistant.adapters.facebook;
 assert.equal(adapter.replaceComment('new draft',{expectedStart:'wrong'}).ok,false);
 assert.equal(el.innerText,'old draft');
 const text='First\n\nSecond';
 assert.equal(adapter.replaceComment(text,{expectedStart:'old'}).ok,true);
 assert.equal(el.innerText,text);
});

test('own-comment read adapter is selected only from the registered HTTPS site',()=>{
 assert.equal(typeof siteOwnCommentReader('https://www.facebook.com/example/posts/123'),'function');
 for(const u of ['https://facebook.com.example.org','http://facebook.com','https://user@facebook.com','https://www.instagram.com','https://example.org'])assert.equal(siteOwnCommentReader(u),null);
});

test('a dispatched Lexical state with delayed DOM preserves pending status, not success',()=>{
 const el=node('Comment as fixture'),env=environment([el]);
 lexicalFixture(el);const ed=el.__lexicalEditor,apply=ed.setEditorState;
 ed.setEditorState=next=>{apply(next);el.innerText='old draft'};
 const result=runInNewContext(compileNonSecretFormFill({elementTarget:target,expectedUrl:url,text:'one\n\ntwo',fieldKind:'contenteditable',semanticRole:role,lexicalOnly:true}),env);
 assert.equal(result.ok,false);assert.equal(result.reason,'lexical_readback_pending');assert.equal(result.insertedLength,0);assert.equal(result.uid,target.uid);
});

test('Facebook Lexical autolink normalization confirms the exact authored URL only',async()=>{
 const {lexicalStateText}=await import('../../browser-stdlib/lexical-editor.js');
 const full='https://jeanhugues.substack.com/p/essay',text='First\n'+full+'\n#Corse';
 const node={type:'autolink',version:1,isUnlinked:false,url:full,children:[{type:'text',text:full}]};
 const state=n=>({toJSON:()=>({root:{type:'root',children:[{type:'paragraph',children:[{type:'text',text:'First'},{type:'linebreak'},n,{type:'linebreak'},{type:'hashtag',text:'#Corse'}]}]}})});
 assert.equal(lexicalStateText(state(node),{autoLinks:true}),text);
 assert.equal(lexicalStateText(state(node)),null);
 for(const n of [{...node,url:'https://example.org/other'}, {...node,isUnlinked:true},{...node,children:[{type:'hashtag',text:full}]}, {...node,url:'javascript:alert(1)',children:[{type:'text',text:'javascript:alert(1)'}]}, {...node,url:'https://a:b@example.org',children:[{type:'text',text:'https://a:b@example.org'}]}])assert.equal(lexicalStateText(state(n),{autoLinks:true}),null);
});
