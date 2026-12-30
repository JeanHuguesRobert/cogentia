import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFacebookPublicationShare,canonicalFacebookPostUrl} from './facebook-publication-share.js';

test('builds a publication share package without submission',()=>{
 const r=buildFacebookPublicationShare({publicationUrl:'https://example.com/p/article',title:'Titre',subtitle:'Sous-titre',hashtags:['autonomie','corse']});
 assert.equal(r.kind,'publication.share.facebook/v1');
 assert.equal(r.destination.composerUrl,'https://www.facebook.com/post/create');
 assert.equal(r.body,'Sous-titre\n\nhttps://example.com/p/article\n\n#autonomie #corse');
 assert.equal(r.submitted,false);
});

test('uses optional commentary and rejects invalid publication identity',()=>{
 const r=buildFacebookPublicationShare({publicationUrl:'https://example.com/p/article',title:'Titre',commentary:'À lire.'});
 assert.equal(r.body,'À lire.\n\nhttps://example.com/p/article');
 assert.throws(()=>buildFacebookPublicationShare({publicationUrl:'',title:'Titre'}),/facebook_share_publication_url_invalid/);
 assert.throws(()=>buildFacebookPublicationShare({publicationUrl:'https://example.com/p/article',title:''}),/facebook_share_title_invalid/);
});

test('canonicalizes Facebook post links and drops transient routing parameters',()=>{
 const raw='https://www.facebook.com/jeanhuguesrobert/posts/pfbid0mrQWtdNHh2BEALB4xLTJ6y5H7pwqyfMnjHLgeiM4Rz4ZFoa5y4i9tCmqDG6HEfnl?__cft__[0]=temporary&__tn__=%2CO';
 assert.equal(canonicalFacebookPostUrl(raw),'https://www.facebook.com/jeanhuguesrobert/posts/pfbid0mrQWtdNHh2BEALB4xLTJ6y5H7pwqyfMnjHLgeiM4Rz4ZFoa5y4i9tCmqDG6HEfnl');
 assert.equal(canonicalFacebookPostUrl('https://www.facebook.com/jeanhuguesrobert'),null);
});

test('embed dialog extracts exactly one same-author permalink, not arbitrary iframe or other profile',async()=>{
 const {facebookPermalinkFromEmbed,inspectFacebookEmbedPermalink}=await import('./facebook-publication-share.js');
 const author='https://www.facebook.com/example',url=author+'/posts/pfbid123';
 const embed=href=>'<iframe src="https://www.facebook.com/plugins/post.php?href='+encodeURIComponent(href)+'&amp;show_text=true"></iframe>';
 assert.equal(facebookPermalinkFromEmbed(embed(url),author),url);
 assert.equal(facebookPermalinkFromEmbed(embed('https://www.facebook.com/other/posts/pfbid123'),author),null);
 assert.equal(facebookPermalinkFromEmbed(embed(url)+embed(url),author),null);
 assert.equal(facebookPermalinkFromEmbed(embed(url).replace('www.facebook.com/plugins','example.org/plugins'),author),null);
 assert.equal(facebookPermalinkFromEmbed(embed(url).replace('&amp;show_text=true','&amp;href='+encodeURIComponent(url)),author),null);
 assert.equal(facebookPermalinkFromEmbed(embed('https://user:pass@www.facebook.com/example/posts/pfbid123'),author),null);
 let calls=0;
 const session={withTabLease:async(b,t,fn)=>{assert.equal(b,'fixture');assert.equal(t,7);return fn({call:async(method,args)=>{calls++;assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,author);assert.doesNotMatch(args.code,/\.click\(|\.submit\(|clipboard/);return {tab:{id:7,url:author},value:embed(url)}}})}};
 assert.equal(await inspectFacebookEmbedPermalink(session,{browserId:'fixture',tabId:7,authorUrl:author}),url);assert.equal(calls,1);
});

test('verified Substack record supplies source, title, link, tags and observation plan without inference',async()=>{
 const {prepareSubstackFacebookShare}=await import('./facebook-publication-share.js');
 const {createHash}=await import('node:crypto');
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const source={repository:'owner/repo',path:'publications/a.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)};
 const e={id:'substack:123',platform:'substack',status:'published',visibility:'public',title:'Titre public',
  subtitle:'Sous-titre',url:'https://example.substack.com/p/a',source,published_html:'<p>Corps</p>',
  evidence:{remote_verification:'confirmed',body_html_sha256:hash('<p>Corps</p>')}};
 const artifact={schema:'ubikia.substack-draft/v1',publication:'not_submitted',
  source:{repository:source.repository,path:source.path,revision:source.commit,sha256:source.source_sha256},
  html:'<p>Corps</p>',html_sha256:hash('<p>Corps</p>'),tags:['ai safety','autonomie']};
 let loads=0,renders=0;
 const options={ledger:{entries:[e]},publicationId:e.id,authorUrl:'https://www.facebook.com/example',
  loadArtifact:async s=>{loads++;assert.deepEqual(s,source);return artifact},
  render:async (body,profile)=>{renders++;assert.equal(profile,'facebook.plain');
   return {schema:'ubikia.facebook-plain/v1',profile,text:body,source_sha256:hash(body),text_sha256:hash(body),publication:'not_submitted'}}};
 const result=await prepareSubstackFacebookShare(options);
 assert.equal(result.status,'prepared');
 assert.equal(result.share.body,'Titre public\n\nSous-titre\n\nhttps://example.substack.com/p/a\n\n#aisafety #autonomie');
 assert.deepEqual(result.observationPlan.source,source);
 assert.equal(result.observationPlan.linked_publication_id,e.id);
 assert.equal(result.observationPlan.prepared_text,result.renderedArtifact.text);
 assert.equal(result.renderedArtifact.size.utf16_units,result.renderedArtifact.text.length);
 assert.equal(result.submitted,false);
 const custom=await prepareSubstackFacebookShare({...options,commentary:'Une contribution assistée.',hashtags:['IA']});
 assert.ok(custom.share.body.startsWith('Une contribution assistée.'));
 assert.ok(custom.share.body.endsWith('#IA'));
 const duplicate={id:'facebook:456',platform:'facebook',status:'published',url:'https://www.facebook.com/example/posts/456',product:{linked_publication_id:e.id}};
 assert.equal((await prepareSubstackFacebookShare({...options,ledger:{entries:[e,duplicate]}})).status,'already_recorded');
 assert.equal(loads,2);assert.equal(renders,2);
 await assert.rejects(()=>prepareSubstackFacebookShare({...options,ledger:{entries:[{...e,published_html:'modified'}]}}),/verified_source_required/);
 await assert.rejects(()=>prepareSubstackFacebookShare({...options,loadArtifact:async()=>({...artifact,source:{...artifact.source,revision:'c'.repeat(40)}})}),/artifact_mismatch/);
 await assert.rejects(()=>prepareSubstackFacebookShare({...options,render:async()=>({})}),/render_mismatch/);
});

test('waits for semantic composer, not just URL; reuses registry identity',async()=>{
 const {waitForFacebookPublicationComposer}=await import('./facebook-publication-share.js');
 const url='https://www.facebook.com/post/create',epoch='a'.repeat(32);
 const raw={document_epoch:epoch,fields:[{semantic_role:'facebook.post-composer',contenteditable:true}],element_uids:[epoch+':1']};
 const replies=[
  {tab:{id:7,url},value:{...raw,fields:[],element_uids:[]}},
  {tab:{id:7,url},value:{...raw,fields:[...raw.fields,...raw.fields],element_uids:[epoch+':1',epoch+':2']}},
  {tab:{id:7,url},value:raw}
 ];
 let calls=0;
 const r=await waitForFacebookPublicationComposer({browserId:'fixture',tabId:7,timeoutMs:2000,
  session:{call:async(method,args)=>{calls++;assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,url);assert.match(args.code,/elementIdentity/);return replies.shift()}}});
 assert.equal(calls,3);
 assert.equal(r.value,url);
 assert.deepEqual(r.element_target,{browser_instance_id:'fixture',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'});
});

test('composer wait reports failed observation, never declares a bare URL ready',async()=>{
 const {waitForFacebookPublicationComposer}=await import('./facebook-publication-share.js');
 const url='https://www.facebook.com/post/create';
 await assert.rejects(()=>waitForFacebookPublicationComposer({browserId:'fixture',tabId:7,timeoutMs:50,
  session:{call:async()=>({tab:{id:7,url},value:url})}}),/document_not_confirmed/);
 await assert.rejects(()=>waitForFacebookPublicationComposer({browserId:'fixture',tabId:7,timeoutMs:50,
  session:{call:async()=>{throw Error('Gateway RPC timeout: page.evaluate')}}}),/Gateway RPC timeout/);
});

test('personal editorial tags retain exact spelling and deduplicate thematic equivalents',async()=>{
 const {prepareSubstackFacebookShare}=await import('./facebook-publication-share.js');
 const {createHash}=await import('node:crypto');
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const source={repository:'owner/repo',path:'a.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)};
 const e={id:'substack:123',platform:'substack',status:'published',visibility:'public',title:'Title',url:'https://example.substack.com/p/a',source,published_html:'<p>A</p>',evidence:{remote_verification:'confirmed',body_html_sha256:hash('<p>A</p>')}};
 const options={ledger:{entries:[e]},publicationId:e.id,authorUrl:'https://www.facebook.com/example',publicationPolicy:{socialHashtags:['#Capable','#Suvranu']},
 loadArtifact:async()=>({schema:'ubikia.substack-draft/v1',publication:'not_submitted',source:{repository:source.repository,path:source.path,revision:source.commit,sha256:source.source_sha256},html:e.published_html,html_sha256:hash(e.published_html),tags:['capable','ia','suvranu']}),
 render:async(body,profile)=>({schema:'ubikia.facebook-plain/v1',profile,text:body,source_sha256:hash(body),text_sha256:hash(body),publication:'not_submitted'})};
 const r=await prepareSubstackFacebookShare(options);
 assert.ok(r.share.body.endsWith('#Capable #Suvranu #ia'));
 const override=await prepareSubstackFacebookShare({...options,hashtags:['autonomie']});
 assert.ok(override.share.body.endsWith('#Capable #Suvranu #autonomie'));
 await assert.rejects(()=>prepareSubstackFacebookShare({...options,publicationPolicy:{socialHashtags:['bad tag']}}),/personal_hashtags_invalid/);
});
