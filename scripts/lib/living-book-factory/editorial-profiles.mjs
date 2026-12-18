// Local publication profiles describe allowable reader surfaces, not authority.
import fs from 'node:fs';
import path from 'node:path';
export const CAPABLE_READER='https://capable.acorsica.org/candidate.html';
export const legacyEditorialProfiles=Object.freeze([{book_id:'capable',readers:[CAPABLE_READER]}]);
const slug=/^[a-z0-9][a-z0-9-]*$/;
const route=/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.html$/;
const host=/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
export function readerProfiles(registry,bookIds){
 const conf=JSON.parse(fs.readFileSync(registry,'utf8'));
 const entries=conf.repos?.filter(r=>r.name==='barons-Mariani')||[];
 if(entries.length!==1)throw Error('canonical_publication_profiles_required');
 const file=path.resolve(path.dirname(registry),entries[0].path,'scripts/ops/living-book-publication-profiles.json');
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 if(data.schema!=='living-book.publication-profiles/v1'||!Array.isArray(bookIds)||!bookIds.length||
    new Set(bookIds).size!==bookIds.length)throw Error('explicit_editorial_book_scope_required');
 const profiles=bookIds.map(book_id=>{
   const p=data.books?.[book_id];
   if(!slug.test(book_id)||!p||!host.test(p.canonical_host)||!Array.isArray(p.editorial_readers)||!p.editorial_readers.length||
      new Set(p.editorial_readers).size!==p.editorial_readers.length||
      p.editorial_readers.some(r=>!route.test(r)||r.startsWith('/editions/')))throw Error('invalid_editorial_reader_profile');
   return {book_id,readers:p.editorial_readers.map(r=>'https://'+p.canonical_host+r)};
 });
 if(new Set(profiles.flatMap(p=>p.readers)).size!==profiles.flatMap(p=>p.readers).length)
   throw Error('ambiguous_editorial_reader_profile');
 return profiles;
}
export function matchReader(value,profiles=legacyEditorialProfiles){
 try{
   const u=new URL(value);
   if(u.protocol!=='https:'||u.username||u.password||u.searchParams.get('edit')!=='1')return null;
   const matches=profiles.filter(p=>p.readers.includes(u.origin+u.pathname));
   return matches.length===1?matches[0]:null;
 }catch{return null;}
}
export function editorialContext(profile){
 return {book_id:profile.book_id,origin_ref:'principal:jhn:living-book:'+profile.book_id,
   owner_ref:'principal:jhn',work_ref:'issue:JeanHuguesRobert/cogentia#375',
   reader_urls:profile.readers};
}
