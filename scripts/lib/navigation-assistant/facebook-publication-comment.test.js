import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFacebookPublicationComment} from './facebook-publication-comment.js';

test('builds a bounded Facebook comment package without submission',()=>{
 const r=buildFacebookPublicationComment({
  publicationUrl:'https://www.facebook.com/vincent.carlotti.3/posts/pfbid02RtLij5cszJ9F9ptmcbLZP8fXrXsrb6cDaXzNcSLKfHsbwFSAPAsgKwWYYGR61Nrpl',
  author:'Vincent',summary:'Un commentaire de lecture.',commentary:'Merci pour le partage.'
 });
 assert.equal(r.kind,'publication.comment.facebook/v1');
 assert.equal(r.destination.semantic_role,'facebook.comment-composer');
 assert.equal(r.submitted,false);
});
