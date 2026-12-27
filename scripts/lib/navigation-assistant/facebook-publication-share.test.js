import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFacebookPublicationShare} from './facebook-publication-share.js';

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
