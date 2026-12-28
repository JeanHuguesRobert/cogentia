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
