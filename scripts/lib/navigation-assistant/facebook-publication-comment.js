const DEFAULT_COMMENT_ROLE='facebook.comment-composer';

export function buildFacebookPublicationComment({publicationUrl,author='',summary,commentary}={}){
  if(typeof publicationUrl!=='string'||!/^https:\/\/www\.facebook\.com\/[^/]+\/posts\//i.test(publicationUrl)) throw Error('facebook_comment_publication_url_invalid');
  if(typeof summary!=='string'||!summary.trim()) throw Error('facebook_comment_summary_invalid');
  const lines=[];
  if(author.trim()) lines.push(`${author.trim()} :`);
  lines.push(summary.trim());
  if(typeof commentary==='string'&&commentary.trim()) lines.push(commentary.trim());
  return {kind:'publication.comment.facebook/v1',destination:{site:'facebook',semantic_role:DEFAULT_COMMENT_ROLE},publication:{url:publicationUrl},body:lines.join('\n\n'),submitted:false};
}
