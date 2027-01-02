// Projection of explicitly assigned document tags. The selector grammar and
// evaluator are owned by Inseme, just like the other shared COP primitives.
import {normalizeLabelId,parseLabelSelector,normalizeLabelSelector,formatLabelSelector,compileLabelSelector} from '../../../inseme/packages/labels/index.js';
import {encodeCorpusPath} from './corpus-portal.js';
import {situatedBookIds,buildSituatedBook} from './corpus-portal-navigation.js';
import {isGeneratedNavigationDoc} from './document-classifier.js';
const compare=(a,b)=>a<b?-1:a>b?1:0;
const pinIdentity=pins=>JSON.stringify([...pins].sort((a,b)=>compare(a.name,b.name)));
export function documentTags(metadata={}){
 if(metadata.tags_invalid)return {status:'invalid'};
 if(!Array.isArray(metadata.tags))return {status:'undeclared'};
 try{return {status:'known',tags:[...new Set(metadata.tags.map(normalizeLabelId))].sort(compare)};}
 catch{return {status:'invalid'};}
}
export function tagFilterUrl(tree,{book,page,format}={}){
 const q=formatLabelSelector(tree),params=new URLSearchParams();
 if(q!=='TRUE')params.set('q',q);
 if(book)params.set('book',book);
 if(page&&page!==1)params.set('page',String(page));
 if(format)params.set('format',format);
 return '/tags'+(params.size?'?'+params:'');
}
export function tagFacetLinks(tree,id,book){
 // Compose with the current tree, never reconstruct a different parser in UI.
 const base={book},link=x=>{try{return tagFilterUrl(normalizeLabelSelector(x),base);}catch{return null;}};
 return {select:link({all:[id]}),and:link({all:[tree,id]}),or:link({any:[tree,id]}),not:link({all:[tree,{not:id}]})};
}
export function buildTagFilter(reader,tree,{book:bookId,page=1}={}){
 tree=normalizeLabelSelector(tree);
 const predicate=compileLabelSelector(tree),pins=reader.listRepos(),byName=new Map(pins.map(p=>[p.name,p]));
 const book=bookId?buildSituatedBook(reader,bookId):null;
 if(bookId&&!book)return null;
 const members=book?new Set(book.documents.map(d=>d.repo+'\0'+d.path)):null;
 if(book&&(book.scope_revision!==byName.get('cogentia')?.revision||book.documents.some(d=>d.revision!==byName.get(d.repo)?.revision)))throw Error('tag_snapshot_changed');
 const summary={documents:0,known:0,undeclared:0,invalid:0,matched:0,distinct_tags:0},facets=new Map(),documents=[];
 for(const pin of pins){
  if(book&&!book.documents.some(d=>d.repo===pin.name))continue;
  const inv=reader.referenceInventory(pin.name);
  if(!inv||inv.revision!==pin.revision||inv.origin!==pin.origin)throw Error('tag_snapshot_changed');
  for(const [path,entry] of inv.files){
   if(!/\.(md|markdown)$/i.test(path)||isGeneratedNavigationDoc(path)||entry.size>inv.maxResource||members&&!members.has(pin.name+'\0'+path))continue;
   summary.documents++;
   const assignment=documentTags(entry.metadata);
   summary[assignment.status]++;
   if(assignment.status!=='known')continue;
   const tags=assignment.tags,match=predicate(tags);
   for(const id of tags){const facet=facets.get(id)||{id,total:0,matched:0};facet.total++;if(match)facet.matched++;facets.set(id,facet);}
   if(match)documents.push({repo:pin.name,path,title:entry.metadata?.title||path,url:encodeCorpusPath(pin.name,path),revision:pin.revision,tags});
  }
 }
 const books=situatedBookIds(reader).map(b=>b.id);
 if(pinIdentity(reader.listRepos())!==pinIdentity(pins))throw Error('tag_snapshot_changed');
 summary.matched=documents.length;summary.distinct_tags=facets.size;
 const pageSize=100;
 documents.sort((a,b)=>compare(a.repo,b.repo)||compare(a.path,b.path));
 const ranked=[...facets.values()].sort((a,b)=>b.matched-a.matched||b.total-a.total||compare(a.id,b.id));
 return {scope:book?{book:book.id,title:book.title,unavailable_declared_sources:book.unavailable_declared_sources}:{corpus:'public'},books,pins,selector:tree,query:formatLabelSelector(tree),summary,facets:ranked.slice(0,30).map(f=>({...f,links:tagFacetLinks(tree,f.id,bookId)})),documents:documents.slice((page-1)*pageSize,page*pageSize),page,page_size:pageSize,pages:Math.max(1,Math.ceil(documents.length/pageSize))};
}
export {parseLabelSelector};
