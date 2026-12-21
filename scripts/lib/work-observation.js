/** Core provider for situated COP work observation. Trusted host adapters
 * supply the already authorized source paths and identity. No store creation. */
import {registerModule,invokeCapability} from './v3-modules.js';
import {readJudgmentNotebook} from './judgment-notebook.js';
import {readNasaWork} from './nasa-work-projection.js';
import {fetchIssueSnapshot} from './guide-issue-lookup.js';
import {parseIssueRef,projectCpsParticipation} from './cps-work-control.js';
registerModule({
 id:'work.observe',kind:'capability_provider',provides:{capabilities:['work.observe']},
 governance:{requires:[{locker:'private',mode:'read'}]},
 run:async({workPath,rootPath,continuationsPath,principal_ref,identity_ref,notebook,packet_ref,source_ref,limit})=>{
   if(source_ref!=null&&(notebook!=null||packet_ref!=null))
     throw Object.assign(Error('invalid_work_source_scope'),{error_class:'invalid_input'});
   if(notebook==='judgment')return readJudgmentNotebook({continuationsPath,principal_ref,identity_ref,limit});
   const result=readNasaWork({workPath,rootPath,principal_ref,identity_ref,notebook,packet_ref,source_ref,limit});
   if(source_ref!=null){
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
