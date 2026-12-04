/** Reuse the commissioned work dispatcher for deterministic program calls.
 * Host-owned work binding; program arguments cannot select work or authority.
 * The existing runner supplies the durable claim, receipts and Step ledger.
 */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {HOST_PROCESS,normalizeWorkAct} from './commissioned-work-routes.js';
export function createMultiMcpCommissionedDispatch({dispatcher,invoke,resolveWork,prepareInoxAct=null}={}){
 if(typeof dispatcher?.run!=='function'||typeof invoke!=='function'||typeof resolveWork!=='function')
   throw TypeError('commissioned_dispatch_dependencies_required');
 const inox=tool=>typeof prepareInoxAct==='function'&&tool?.provider==='inox'&&['compute','resume_integer'].includes(tool.name);
 const supported=tool=>tool?.provider==='cogentia'&&tool.name==='cogentia_host_process_run'||inox(tool);
 return Object.freeze({
   supports:({tool,context})=>supported(tool)&&!!resolveWork(context),
   async invoke({tool,context,args,ordinal,live}){
     const work=resolveWork(context);
     if(!work||!supported(tool)||!Number.isSafeInteger(ordinal)||ordinal<0||
       typeof work.program_ref!=='string'||!work.program_ref||!work.packet_ref||!work.auth||
       !live())throw Error('commissioned_program_binding_unavailable');
     if(inox(tool))args=prepareInoxAct(tool.name,args);
     const route={capability:HOST_PROCESS,target:args?.target,provider:args?.provider,execution_mode:args?.execution_mode};
     const act=normalizeWorkAct(route,args);
     if(!act)throw Error('commissioned_program_act_invalid');
     const id='program:'+hashPayload({program_ref:work.program_ref,ordinal}).slice(7);
     const result=await dispatcher.run({auth:work.auth,semanticSurface:work.semanticSurface===true,
       args:{work_ref:work.packet_ref,work_turn:{id,kind:'act'},...(work.semanticSurface?{capability:HOST_PROCESS,arguments:act}:act)},
       invoke:async(input,ctx,claim)=>{
         if(!live())throw Error('program_deadline_exceeded');
         return invoke(input,ctx,claim,work.auth);
       }});
     const receipt=result?.turn_receipt;
     const effect=receipt?.result,spend=effect?.trace?.verification?.cop_spend;
     if(receipt?.turn?.id!==id||spend?.accounting_complete!==true||spend.packet_ref!==work.packet_ref||
       spend.budget_id!=='budget:'+work.packet_ref||spend.accounting_locality!=='packet')
       throw Error('commissioned_program_receipt_unverified');
     return {verified:true,receipt_ref:'work:'+work.packet_ref+':'+id,
       response:{result:{structuredContent:effect,isError:effect.ok!==true}}};
   }
 });
}
