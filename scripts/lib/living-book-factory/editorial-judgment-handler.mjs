// Compose with the already admitted generic Judgment Handler.
// No local inference provider, grant, wake, dispatcher or publication Act.
import {createContinuationJudgmentHandler} from '../continuation-judgment-handler.mjs';
import {prepareEditorialWork} from './editorial-source-resolution.mjs';
import {readerProfiles} from './editorial-profiles.mjs';
import {validEditorialChoice,persistEditorialChoice,editorialResultIdentity} from './editorial-result.mjs';
export function createEditorialJudgmentHandler({registry,repository,books,invokeAdmitted,verifyReceipt}={}){
 if(typeof invokeAdmitted!=='function'||typeof verifyReceipt!=='function')throw Error('trusted_private_judgment_dependencies_required');
 const profiles=readerProfiles(registry,books);
 return async function resolve(capability,continuation,context){
  if(capability!=='judgment'||context?.admission?.granted!==true||!context.admission.authorization_ref)return null;
  const id=continuation?.continuationId;
  if(!/^ctn_proposal_[a-f0-9]{64}$/.test(id||'')||continuation.packetRef!=='continuation:'+id)return null;
  const profile=profiles.find(p=>editorialResultIdentity(repository,id,p));
  if(!profile)return null;
  let qualification;
  const handler=createContinuationJudgmentHandler({
   loadRequest:async binding=>{
    const current=repository.load(id);
    if(current?.status!=='active'||binding.packet_ref!=='continuation:'+id)return null;
    const work=prepareEditorialWork({registry,repository,id,book:profile.book_id});
    if(!work.ok)return null;
    qualification=work.qualification;
    return {privacy:'private',kind:'living-book.editorial-judgment/v1',
      question:'Qualify the intention, propose the smallest useful transformation, or state the conflict. Do not execute or publish.',
      intention:work.intention,target:work.target,qualification,
      expected_response:{status:['proposed','conflict','needs_clarification','blocked'],reason:'string',proposal:{summary:'string'}}};
   },
   invokeAdmitted:async ({binding,request})=>{
    const observed=await invokeAdmitted({binding,request});
    if(observed?.ok!==true||!validEditorialChoice(observed.choice)||
       !await verifyReceipt({binding,request,observed}))throw Error('private_judgment_result_unverified');
    return observed;
   },
   persistResult:r=>persistEditorialChoice({repository,profile,...r,source_ref:qualification.source_ref})
  });
  return handler(capability,continuation,context);
 };
}
