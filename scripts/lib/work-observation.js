/** Core provider for situated COP work observation. Trusted host adapters
 * supply the already authorized source paths and identity. No store creation. */
import {registerModule,invokeCapability} from './v3-modules.js';
import {readJudgmentNotebook} from './judgment-notebook.js';
import {readNasaWork} from './nasa-work-projection.js';
registerModule({
 id:'work.observe',kind:'capability_provider',provides:{capabilities:['work.observe']},
 governance:{requires:[{locker:'private',mode:'read'}]},
 run:({workPath,rootPath,continuationsPath,principal_ref,identity_ref,notebook,packet_ref,limit})=>
   notebook==='judgment'
     ?readJudgmentNotebook({continuationsPath,principal_ref,identity_ref,limit})
     :readNasaWork({workPath,rootPath,principal_ref,identity_ref,notebook,packet_ref,limit})
});
export function observeWork(input,auth){
 return invokeCapability('work.observe',input,{auth,moduleId:'work.observe'});
}
