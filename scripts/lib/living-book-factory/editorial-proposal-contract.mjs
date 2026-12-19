// Domain registration for the generic proposal binder. No provider authority.
import {readerProfiles} from './editorial-profiles.mjs';
import {editorialResultIdentity} from './editorial-result.mjs';
export function editorialProposalContract({registry,books}={}){
 const profiles=readerProfiles(registry,books);
 return Object.freeze({producer_ref:'living-book.editorial-judgment',
   producer_class:'judgment_boundary',privacy:'private',
   handler_ref:'handler:living-book.editorial-judgment',capability:'judgment',
   check:({record,repository})=>profiles.filter(p=>editorialResultIdentity(repository,record.id,p)).length===1});
}
