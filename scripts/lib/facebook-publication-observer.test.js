import test from 'node:test';
import assert from 'node:assert/strict';
import {compileFacebookObservation,inspectFacebookPublication} from './facebook-publication-observer.js';
const authorUrl='https://www.facebook.com/example',url=authorUrl+'/posts/pfbid123',preparedText='Neutral fixture text. Second paragraph.';
const observation={status:'observed',url,author_url:authorUrl,public_audience:true,text:preparedText,preview_domain:'example.org',preview_title:'Example'};
test('only the exact permalink and author are accepted; no publication action in compiled observation',()=>{
 assert.throws(()=>compileFacebookObservation({url:'https://other.example/posts/pfbid123',authorUrl,preparedText}),/target_invalid/);
 assert.throws(()=>compileFacebookObservation({url,authorUrl:'https://www.facebook.com/other',preparedText}),/target_invalid/);
 const code=compileFacebookObservation({url,authorUrl,preparedText});
 assert.match(code,/data-ad-preview/);assert.match(code,/facebook_message_truncated/);
 assert.doesNotMatch(code,/\.click\(|\.submit\(|fetch\(/);
});
test('exact browser/tab/URL receipt and leased inventory are mandatory',async()=>{
 let calls=0;
 const options={browserId:'fixture',tabId:7,url,authorUrl,preparedText};
 const session={async withTabLease(browserId,tabId,fn){assert.equal(browserId,'fixture');assert.equal(tabId,7);
 return fn({async call(method,args){calls++;assert.equal(args.browser_instance_id,'fixture');
 if(method==='tabs.list')return {tabs:[{id:7,url}]};
 assert.equal(args.tabId,7);assert.equal(args.expectedUrl,url);return {tab:{id:7,url},value:observation};
 }})}};
 assert.deepEqual(await inspectFacebookPublication({...options,session}),observation);assert.equal(calls,2);
 const changed={async withTabLease(_b,_t,fn){return fn({call:async()=>({tabs:[{id:7,url:authorUrl}]})})}};
 assert.equal((await inspectFacebookPublication({...options,session:changed})).reason,'facebook_tab_changed');
});

test('fresh composer enrolment binds original tab; new public permalink requires exact destination',async()=>{
 const {observeFacebookPublicationFromBrowser,compileFacebookShareEnrollment}=await import('./facebook-publication-observer.js');
 const draft_url='https://www.facebook.com/share_channel/#',preview_url='https://demo.substack.com/p/essay';
 const plan={author_url:authorUrl,prepared_text:preparedText,source:{repository:'owner/repo',path:'essay.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)},preview_url,preview_title:'Essay',linked_publication_id:'substack:123',draft_url};
 assert.match(compileFacebookShareEnrollment(plan),/facebook_composer_text_unconfirmed/);
 assert.doesNotMatch(compileFacebookShareEnrollment(plan),/\.click\(|\.submit\(/);
 let listener,phase='draft',reads=0;
 const session={
  onEvent(fn){listener=fn;return ()=>{listener=undefined}},
  async withTabLease(_b,_t,fn){return fn(this)},
  async call(method,args){
   if(method==='events.subscribe'){phase='post';return {subscribed:true}}
   if(method==='events.unsubscribeAll')return {subscribed:false};
   if(method==='tabs.list')return {tabs:[{id:8,url:authorUrl+'/posts/pfbid999'},{id:7,url:phase==='draft'?draft_url:url}]};
   assert.equal(method,'page.evaluate');reads++;
   if(phase==='draft')return {tab:{id:7,url:draft_url},value:{ok:true,submitted:false}};
   return {tab:{id:7,url},value:{status:'observed',url,author_url:authorUrl,public_audience:true,text:preparedText,preview_domain:'demo.substack.com',preview_title:'Essay',preview_url}};
  }
 };
 const result=await observeFacebookPublicationFromBrowser({session,browserId:'fixture',draftTabId:7,plan,waitMs:500});
 assert.equal(result.status,'verified');assert.equal(result.entry.evidence.correlation,'bound_transition');assert.equal(reads,2);assert.equal(listener,undefined);
});

test('a unique expanded permalink dialog supersedes only truncated background duplicates',async()=>{
 const {runInNewContext}=await import('node:vm');
 const message=(text,dialog=false)=>({innerText:text,getClientRects:()=>[1],contains:()=>false,closest:()=>dialog?{}:null,querySelectorAll:()=>[],parentElement:null});
 const partial=message('Neutral fixture text. … En voir plus'),full=message(preparedText,true);
 const code=compileFacebookObservation({url,authorUrl,preparedText});
 const run=nodes=>runInNewContext(code,{URL,location:{href:url},document:{querySelectorAll:()=>nodes}});
 assert.equal(run([partial,full]).reason,'facebook_post_context_unconfirmed');
 assert.equal(run([message(preparedText),full]).reason,'facebook_message_ambiguous_or_missing');
 assert.equal(run([partial,full,message(preparedText,true)]).reason,'facebook_message_ambiguous_or_missing');
 assert.equal(run([partial]).reason,'facebook_message_truncated');
});

test('confirmation resumes feed locator discovery, not publication; known locator needs no polling',async()=>{
 const {recoverConfirmedFacebookSharePermalink,compileFacebookFeedShareLookup}=await import('./facebook-publication-observer.js');
 const plan={author_url:authorUrl,prepared_text:'Neutral fixture text. Second paragraph. A longer prepared share to establish a matching prefix.',source:{repository:'owner/repo',path:'essay.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)},preview_url:'https://demo.substack.com/p/essay',preview_title:'Essay',linked_publication_id:'substack:123'};
 const options={browserId:'fixture',tabId:7,plan};
 assert.deepEqual(await recoverConfirmedFacebookSharePermalink(options),{status:'awaiting_confirmation'});
 assert.deepEqual(await recoverConfirmedFacebookSharePermalink({...options,confirmed:true,plan:{...plan,known_permalink:url}}),{status:'candidate',url});
 const code=compileFacebookFeedShareLookup(plan);
 assert.doesNotMatch(code,/\.submit\(|fetch\(/);
 const feed='https://www.facebook.com/';
 const embed='<iframe src="https://www.facebook.com/plugins/post.php?href='+encodeURIComponent(url)+'&amp;show_text=true"></iframe>';
 const responses=[{status:'menu_opened'},true,embed];
 let calls=0;
 const session={async withTabLease(_b,_t,fn){return fn(this)},async call(method,args){
  if(method==='tabs.list')return {tabs:[{id:7,url:feed}]};
  assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,feed);
  calls++;return {tab:{id:7,url:feed},value:responses.shift()};
 }};
 assert.deepEqual(await recoverConfirmedFacebookSharePermalink({...options,confirmed:true,session,waitMs:2000}),{status:'candidate',url});
 assert.equal(calls,3);
});

test('feed lookup executes on a truncated matching public card and ignores unrelated or ambiguous cards',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {compileFacebookFeedShareLookup}=await import('./facebook-publication-observer.js');
 const text='Dans Memento, Christopher Nolan nous raconte l’histoire d’un homme qui ne peut plus former de nouveaux souvenirs. Second paragraph.';
 const plan={author_url:authorUrl,prepared_text:text,source:{repository:'owner/repo',path:'essay.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)},preview_url:'https://demo.substack.com/p/essay',preview_title:'Essay',linked_publication_id:'substack:123'};
 let clicks=0;
 const card=(prefix,author=authorUrl,postUrl=null)=>{
  const attrs=label=>({getAttribute:()=>label,getClientRects:()=>[1],click:()=>clicks++});
  const m={innerText:prefix,getClientRects:()=>[1],contains:()=>false};
  m.parentElement={parentElement:null,querySelectorAll:s=>s.includes('data-ad-preview')?[m]:s==='a[href]'?[{href:author},...(postUrl?[{href:postUrl}]:[])]:s==='[aria-label],[title]'?[attrs('Modifier l’audience. Cette publication est actuellement partagée avec Public.')]:s==='[aria-label]'?[attrs('Actions pour cette publication de Example')]:[]};
  return m;
 };
 const truncated=text.split(' Second')[0]+'… En voir plus';
 const run=(nodes,openMenu=false)=>runInNewContext(compileFacebookFeedShareLookup(plan,{openMenu}),{URL,location:{href:'https://www.facebook.com/'},document:{querySelectorAll:()=>nodes}});
 assert.equal(run([card(truncated)]).status,'embed_required');
 assert.equal(run([card(truncated)],true).status,'menu_opened');
 assert.equal(clicks,1);
 assert.equal(run([card(truncated,'https://www.facebook.com/other')],true).reason,'facebook_feed_card_ambiguous_or_missing');
 assert.equal(run([card(truncated),card(truncated)],true).reason,'facebook_feed_card_ambiguous_or_missing');
 assert.equal(run([card(truncated,authorUrl,url)]).url,url);
 assert.equal(clicks,1);
});
