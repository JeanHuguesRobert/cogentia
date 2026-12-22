/** Core provider for situated COP work observation. Trusted host adapters
 * supply the already authorized source paths and identity. No store creation. */
import {registerModule,invokeCapability} from './v3-modules.js';
registerModule({
 id:'work.observe',kind:'capability_provider',provides:{capabilities:['work.observe']},
 governance:{requires:[{locker:'private',mode:'read'}]},
 run:async({workPath,rootPath,continuationsPath,principal_ref,identity_ref,notebook,packet_ref,source_ref,limit})=>{
   if(source_ref!=null&&(notebook!=null||packet_ref!=null))
     throw Object.assign(Error('invalid_work_source_scope'),{error_class:'invalid_input'});
   // Keep the shared dispatcher resident, not every implementation it can
   // select. The registry admits the call before these branch-local imports.
   if(notebook==='judgment'){
     const {readJudgmentNotebook}=await import('./judgment-notebook.js');
     return readJudgmentNotebook({continuationsPath,principal_ref,identity_ref,limit});
   }
   const {readNasaWork}=await import('./nasa-work-projection.js');
   const result=readNasaWork({workPath,rootPath,principal_ref,identity_ref,notebook,packet_ref,source_ref,limit});
   if(source_ref!=null){
     const [{fetchIssueSnapshot},{parseIssueRef,projectCpsParticipation}]=await Promise.all([
       import('./guide-issue-lookup.js'),import('./cps-work-control.js')
     ]);
     // Reuse the already bounded read-only Corpus GitHub adapter. Do not
     // widen its repository allowlist or infer an assignment from a comment.
     const issue=await fetchIssueSnapshot(parseIssueRef(source_ref),{includeComments:true});
     result.participation=projectCpsParticipation({ref:source_ref,issue});
   }
   return result;
 }
});
export function observeWork(input,auth){
 return invokeCapability('work.observe',input,{auth,moduleId:'work.observe'});
}
