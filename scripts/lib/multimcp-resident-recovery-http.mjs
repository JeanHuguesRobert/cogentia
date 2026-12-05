/** Local maintenance transport, not a public MCP tool or a new authority. */
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
export const RECOVERY_PATH='/ops/local/multimcp/cps-reconcile';
const LOCAL_URL='http://127.0.0.1:8791'+RECOVERY_PATH;
const enabled=env=>env.COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED==='1';
const failed=status=>({ok:false,status});
const counts=['scanned','scheduled','accepted','resume_attempts','not_ready','needs_reconciliation'];
function project(value){
 if(typeof value?.ok!=='boolean'||!['observed','needs_reconciliation','busy','not_connected'].includes(value.status))return failed('invalid_recovery_receipt');
 const result={ok:value.ok,status:value.status};
 for(const name of counts){const n=value[name];if(n===undefined)continue;if(!Number.isSafeInteger(n)||n<0||n>100)return failed('invalid_recovery_receipt');result[name]=n;}
 if(!Number.isSafeInteger(result.scanned)||!Number.isSafeInteger(result.scheduled)||["scheduled","accepted","resume_attempts"].some(k=>(result[k]||0)>3))return failed('invalid_recovery_receipt');
 if(value.john_actions!==undefined){
  const a=value.john_actions;
  if(typeof a?.ok!=='boolean'||!['observed','needs_reconciliation','busy','not_started'].includes(a.status))return failed('invalid_action_recovery_receipt');
  result.john_actions={ok:a.ok,status:a.status};
  for(const name of ['scanned','scheduled','waiting','completed','needs_reconciliation']){
   if(!Number.isSafeInteger(a[name])||a[name]<0||a[name]>3)return failed('invalid_action_recovery_receipt');result.john_actions[name]=a[name];
  }
  if(!a.ok){result.ok=false;result.status='needs_reconciliation';}
 }
 return result.status==='not_connected'?{...result,ok:false}:result;
}
export function createLocalMultiMcpRecoveryHandler({env={},runtime,johnActions=null}={}){
 return async req=>{
  if(!enabled(env)||!runtime?.enabled||typeof runtime.reconcileAcceptedCpsReturns!=='function')return {status:404,body:failed('not_enabled')};
  if(req.method!=='POST'||req.url!==RECOVERY_PATH)return {status:405,body:failed('invalid_request')};
  if(!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket?.remoteAddress)||
    req.headers?.forwarded||req.headers?.['x-forwarded-for']||req.headers?.['x-forwarded-host']||req.headers?.['x-forwarded-proto'])return {status:403,body:failed('local_transport_required')};
  if(req.headers?.['transfer-encoding']||Number(req.headers?.['content-length']||0)!==0)return {status:400,body:failed('empty_request_required')};
  const auth=resolveCallerAuth(env,{headers:req.headers});
  if(auth.auth!=='jhn'||auth.reason!=='jhn_attested'||auth.allowMutate!==true||auth.actor!=='agent:jhn'||auth.principal_ref!=='principal:jhn'||auth.mandate_ref!=='mandate:chatgpt-corpus-coding')return {status:403,body:failed('not_authorized')};
  try{
   const actions=johnActions?.enabled?await johnActions.step({max_actions:3}):undefined;
   const resumed=await runtime.reconcileAcceptedCpsReturns({max_tasks:100,max_resumes:3});
   const body=project({...resumed,...(actions?{john_actions:actions}:{})});return {status:body.ok?200:503,body};
  }
  catch{return {status:503,body:failed('recovery_unavailable')};}
 };
}
export async function requestLocalMultiMcpRecovery({env={},fetchImpl=globalThis.fetch}={}){
 if(!enabled(env))return {ok:true,status:'not_enabled',scheduled:0};
 const token=String(env.COGENTIA_MCP_JHN_TOKEN||'').trim();
 if(!token)return failed('local_recovery_auth_unconfigured');
 let response;
 try{response=await fetchImpl(LOCAL_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token,'X-Cogentia-Actor':'agent:jhn','X-Cogentia-Principal':'principal:jhn','X-Cogentia-Mandate':'mandate:chatgpt-corpus-coding'}});}
 catch{return failed('local_recovery_transport_unconfirmed');}
 if(!response.ok&&response.status!==503)return failed('local_recovery_http_'+response.status);
 try{const body=project(await response.json());return response.ok?body:{...body,ok:false};}catch{return failed('invalid_recovery_receipt');}
}
