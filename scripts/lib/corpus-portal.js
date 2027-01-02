// Shared portal model and first search-index policy; no independent source corpus.
import {hasCarnetsCatalogue} from './corpus-carnets.js';
export const PORTAL_TITLE='Notre Corpus vivant — Living Corpus';
export const PORTAL_DESCRIPTION='Bibliothèque ouverte de connaissances, méthodes, recherches et expérimentations de Cogentia Commons, accessible aux humains et aux agents artificiels.';
export const encodeCorpusPath=(repo,file='')=>'/'+[repo,...(file?file.split('/'):[])].map(encodeURIComponent).join('/')+(file?'':'/');
const scalar=(value)=>typeof value==='string'?value.trim():value instanceof Date&&!Number.isNaN(+value)?value.toISOString().slice(0,10):undefined;
export function publicDocumentMetadata(data) {
  const result={};
  if(!data||typeof data!=='object'||Array.isArray(data))return result;
  for(const key of ['title','description','language','creator','author','license','document_role','document_kind','visibility','lifecycle_state','status','canonical_url','last_modified_at','date']){
    const value=scalar(data[key]);
    if(value)result[key]=value.slice(0,key==='description'?2000:1000);
  }
  if(Object.hasOwn(data,'tags')){
    if(Array.isArray(data.tags)&&data.tags.length<=256&&data.tags.every(t=>typeof t==='string'&&t.length<=160))result.tags=[...data.tags];
    else result.tags_invalid=true;
  }
  if(typeof data.seo_index==='boolean')result.seo_index=data.seo_index;
  if(data.noindex===true||data.robots==='noindex')result.seo_index=false;
  return result;
}
export function normalizePublicBase(value) {
  if(!value)return null;
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.port)throw Error('invalid_public_base_url');
  return u.origin;
}
export function seoIndexable(file,metadata={},origin='',repoName='') {
  if(!/\.(md|markdown)$/i.test(file)||metadata.seo_index===false)return false;
  // Initial positive editorial selection. Generated sites and work artifacts
  // retain direct access; search-engine indexing is not a visibility gate.
  if(/(^|\/)(?:\.[^/]+|archive|archives|legacy|history|generated|node_modules|dist|builds?|site|tests?|fixtures)(\/|$)/i.test(file))return false;
  if(!metadata.title||!metadata.description||metadata.visibility!=='public')return false;
  const pivot=sections.some(s=>s.refs.some(([repo,path])=>repo===repoName&&path===file));
  // A living source need not be frozen to merit discovery. Select substantive
  // working sources by documentary kind rather than repository location.
  const substantiveWorking=metadata.document_role==='source'&&
    /^(?:research-paper|research|doctrine|[a-z][a-z0-9-]*-proposal|proposal)$/.test(metadata.document_kind||'');
  if(metadata.lifecycle_state!=='active'&&!(metadata.lifecycle_state==='working'&&(pivot||substantiveWorking)))return false;
  if(!['source','index','trail'].includes(metadata.document_role)&&!(pivot&&metadata.document_role==='adapted'))return false;
  if(metadata.canonical_url){
    try{
      const u=new URL(metadata.canonical_url);
      // A separately published page or another document owns its own SEO.
      const prefix='/'+origin.toLowerCase()+'/blob/';
      if(u.hostname!=='github.com'||!u.pathname.toLowerCase().startsWith(prefix)||!decodeURIComponent(u.pathname).endsWith('/'+file))return false;
    }catch{return false;}
  }
  return true;
}
const sections=[
  {id:'comprendre',title:'Comprendre',description:'Finalités, convictions et carte générale.',refs:[
    ['JeanHuguesRobert','research/corpus-map.md','Carte globale du Corpus'],
    ['JeanHuguesRobert','CONVICTIONS.md','Convictions et finalités']]},
  {id:'concepts',title:'Explorer les concepts',description:'Doctrines, méthodes et relations.',refs:[
    ['cogentia','research/concepts.md','Registre des concepts'],
    ['barons-Mariani','research/second_method.md','Discours de la seconde méthode']]},
  {id:'projets',title:'Découvrir les projets',description:'Applications, recherches et expérimentations.',refs:[
    ['JeanHuguesRobert','PROJECTS.md','Projets du Corpus'],
    ['barons-Mariani','research/index.md','Index des recherches']]},
  {id:'publications',title:'Lire et découvrir les publications',description:'Parcours guidés et produits éditoriaux.',refs:[
    ['JeanHuguesRobert','research/public-navigation.md','Parcours de lecture'],
    ['ubikia','research/trails/carnets.md','Guide de lecture des Carnets'],
    ['ubikia','README.md','Dérivation et publication']]},
  {id:'sources',title:'Parcourir les sources',description:'Documents, code et données dans les dépôts.',refs:[
    ['cogentia','research/cogentia_commons_living_corpus.md','Définition et méthode du Corpus']]},
  {id:'cooperation',title:'Coopérer',description:'Comprendre les méthodes de contribution et de critique.',refs:[
    ['cogentia','docs/knowledge_mesh.md','Navigation et coopération'],
    ['cogentia','research/human_contribution_views.md','Contributions humaines']]}
];
export function buildPortalModel(reader,node){
  const repositories=reader.listRepos();
  const admitted=new Set(repositories.map(r=>r.name)), inventory=new Map();
  function ref([repo,file,label]){
    if(!admitted.has(repo))return null;
    if(!inventory.has(repo))inventory.set(repo,reader.referenceInventory(repo));
    const entry=inventory.get(repo)?.files.get(file);
    if(!entry||entry.size>inventory.get(repo).maxResource)return null;
    return {title:label,url:encodeCorpusPath(repo,file),description:entry.metadata?.description};
  }
  const cards=sections.map(({refs,...section})=>({...section,links:refs.map(ref).filter(Boolean)})).filter(s=>s.links.length);
  for(const card of cards){
    if(card.id==='concepts')card.links.unshift({title:'Catalogue des concepts et alias',url:'/concepts'},{title:'Tags et sélecteurs',url:'/tags'});
    if(card.id==='publications'){
      card.links.unshift({title:'Catalogue des Livres Vivants',url:'/livres-vivants'});
      if(hasCarnetsCatalogue(reader))card.links.unshift({title:'Les Carnets du baron Mariani',url:'/carnets'});
    }
    if(card.id==='cooperation'){card.links.unshift({title:'Participer et proposer une correction',url:'/contribuer'});const contact=ref(['JeanHuguesRobert','README.md','Coordonnées et contact']);if(contact)card.links.push({...contact,url:contact.url+'#contact'});}
  }
  const links=[{title:'Quoi de neuf dans le Corpus ?',url:'/nouveautes'},{title:'Recherche par mots-clés',url:'/search'},{title:'Guide LLM',url:'/llms.txt'},{title:'Projection textuelle',url:'/llms-full.txt'},{title:'Inventaire JSON',url:'/?format=json'},{title:'Sitemap',url:'/sitemap.xml'},{title:'État du service',url:'/health'}];
  if(hasCarnetsCatalogue(reader))links.unshift({title:'Graphe des articles des Carnets (JSON)',url:'/carnets?format=json'});
  return {title:PORTAL_TITLE,description:PORTAL_DESCRIPTION,language:'fr',node,sections:cards,agents:links,repositories:repositories.map(r=>({...r,url:encodeCorpusPath(r.name)}))};
}
export function portalMarkdown(model) {
  return '# '+model.title+'\n\n'+model.description+'\n\n'+model.sections.map(s=>'## '+s.title+'\n\n'+s.description+'\n\n'+s.links.map(l=>'- ['+l.title+']('+l.url+')').join('\n')).join('\n\n')+
    '\n\n## Agents artificiels\n\n'+model.agents.map(l=>'- ['+l.title+']('+l.url+')').join('\n')+
    '\n\n## Dépôts publics\n\n'+model.repositories.map(r=>'- ['+r.name+']('+r.url+')').join('\n')+'\n';
}
export function sitemapEntries(reader,base) {
  const entries=[{loc:base+'/'},{loc:base+'/concepts'},{loc:base+'/livres-vivants'},{loc:base+'/contribuer'},{loc:base+'/nouveautes'}];
  if(hasCarnetsCatalogue(reader))entries.push({loc:base+'/carnets'});
  for(const repo of reader.listRepos()){
    const inv=reader.referenceInventory(repo.name);
    if(!inv)continue;
    for(const [file,entry] of inv.files){
      if(entry.size>inv.maxResource||!seoIndexable(file,entry.metadata,repo.origin,repo.name))continue;
      const date=entry.metadata?.last_modified_at;
      entries.push({loc:base+encodeCorpusPath(repo.name,file),...(/^\d{4}-\d{2}-\d{2}$/.test(date||'')?{lastmod:date}:{})});
    }
  }
  return entries.sort((a,b)=>a.loc.localeCompare(b.loc));
}
