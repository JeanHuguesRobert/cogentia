/** Current conversational OAuth admission, separate from token verification
 * and from COP mandate authority. Uses the existing personal Twin registry
 * and its private instance_config. No provider credentials in returned data.
 */
import {isSupabaseWorkDeliveryToken} from './work-delivery-access.js';
import {resolveVerifiedOAuthContext} from './mcp-oauth-identity.js';

export const ADMISSION_KEY='mcp_oauth_admission';
export const ADMISSION_SCHEMA='cogentia.mcp-oauth-admission/v1';
const admitted=new WeakMap();
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const sessionRef=v=>typeof v==='string'&&/^oauth-session:sha256:[a-f0-9]{64}$/.test(v);
const ref=(v,p)=>typeof v==='string'&&v.startsWith(p)&&v.length>p.length&&!/\s/.test(v);
const distinct=a=>new Set(a).size===a.length;
const deny=reason=>Object.freeze({ok:false,reason});
const personalStatuses=new Set(['claimed','active','autonomous']);

export function validateMcpOAuthAdmissionPolicy(p){
  return p?.schema===ADMISSION_SCHEMA&&ref(p.principal,'principal:')&&ref(p.twin_root_ref,'twin:')&&
    Array.isArray(p.client_ids)&&p.client_ids.every(uuid)&&distinct(p.client_ids)&&
    Array.isArray(p.client_profiles)&&p.client_profiles.length===p.client_ids.length&&
    distinct(p.client_profiles.map(x=>x?.client_id))&&p.client_profiles.every(x=>
      p.client_ids.includes(x?.client_id)&&ref(x.client_ref,'client:')&&ref(x.logical_agent_ref,'agent:'))&&
    Array.isArray(p.revoked_session_refs)&&p.revoked_session_refs.every(sessionRef)&&distinct(p.revoked_session_refs);
}

function endpoint(env,token){
  try{
    const u=new URL(env.SUPABASE_URL||'');
    const key=env.SUPABASE_SERVICE_ROLE_KEY;
    if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||
      typeof key!=='string'||!key||token.issuer!==u.origin+'/auth/v1'||
      token.issuer!==env.COGENTIA_MCP_OAUTH_ISSUER||token.audience!==env.COGENTIA_MCP_OAUTH_RESOURCE)return null;
    return {origin:u.origin,key};
  }catch{return null;}
}

// One canonical policy lookup for request admission and asynchronous delivery.
async function readCurrentPolicy(subject,ep,fetchFn){
  const read=async(table,params)=>{
    const url=new URL('/rest/v1/'+table,ep.origin);
    url.search=new URLSearchParams(params);
    const response=await fetchFn(url,{headers:{apikey:ep.key,Authorization:'Bearer '+ep.key,Accept:'application/json'},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3000)});
    if(!response.ok)throw Error('admission_backend_unavailable');
    const rows=await response.json();
    if(!Array.isArray(rows))throw Error('admission_backend_invalid');
    return rows;
  };
  try{
    const instances=await read('instances',{
      select:'id,principal_id,subject_root_ref,subject_kind,deployment_kind,status',
      principal_id:'eq.'+subject,subject_kind:'eq.living_person',deployment_kind:'eq.personal',
      status:'in.(claimed,active,autonomous)',limit:'2'
    });
    if(instances.length!==1)return deny('oauth_personal_twin_not_unique');
    const i=instances[0];
    if(!uuid(i.id)||i.principal_id!==subject||i.subject_kind!=='living_person'||
       i.deployment_kind!=='personal'||!personalStatuses.has(i.status)||!ref(i.subject_root_ref,'twin:'))
      return deny('oauth_personal_twin_invalid');
    const rows=await read('instance_config',{
      select:'instance_id,key,value,version,is_secret,is_public',
      instance_id:'eq.'+i.id,key:'eq.'+ADMISSION_KEY,limit:'2'
    });
    if(rows.length!==1)return deny('oauth_admission_policy_missing');
    const row=rows[0];
    if(row.instance_id!==i.id||row.key!==ADMISSION_KEY||row.is_secret!==true||row.is_public!==false||
       !Number.isSafeInteger(row.version)||row.version<1||typeof row.value!=='string'||row.value.length>1024*1024)
      return deny('oauth_admission_policy_invalid');
    let p;
    try{p=JSON.parse(row.value);}catch{return deny('oauth_admission_policy_invalid');}
    if(!validateMcpOAuthAdmissionPolicy(p)||p.twin_root_ref!==i.subject_root_ref)return deny('oauth_admission_policy_invalid');
    return {ok:true,policy:p,version:row.version};
  }catch{return deny('oauth_admission_unavailable');}
}

export async function admitSupabaseMcpSession(token,{env=process.env,fetchFn=fetch,now=()=>Date.now()}={}){
  if(!isSupabaseWorkDeliveryToken(token)||!Number.isFinite(now())||token.claims.exp*1000<=now()||
      !uuid(token.subject)||!uuid(token.claims.session_id))return deny('oauth_session_evidence_required');
  const ep=endpoint(env,token);
  if(!ep)return deny('oauth_admission_unavailable');
  const lookup=await readCurrentPolicy(token.subject,ep,fetchFn);
  if(!lookup.ok)return lookup;
  const p=lookup.policy;
  try{
    const binding={issuer:token.issuer,subject:token.subject,principal:p.principal,
      twin_root_ref:p.twin_root_ref,client_ids:p.client_ids,client_profiles:p.client_profiles};
    const context=resolveVerifiedOAuthContext(token,JSON.stringify([binding]),now());
    if(!context?.oauth_session_ref)return deny('oauth_client_not_admitted');
    if(p.revoked_session_refs.includes(context.oauth_session_ref))return deny('oauth_session_revoked');
    const result=Object.freeze({ok:true});
    admitted.set(result,{token,context:Object.freeze({...context,oauth_admission:'instance_config',
      oauth_admission_version:lookup.version})});
    return result;
  }catch{return deny('oauth_admission_unavailable');}
}

// Private transport evidence only; never return it as an MCP tool result.
// This is not a bearer token, a new identity, or proof of a current request.
export function readMcpEventSubscriptionEvidence(admission,token,nowMs=Date.now()){
  const context=readAdmittedMcpOAuthContext(admission,token,nowMs);
  if(!context?.client_ref||!context?.oauth_session_ref)return null;
  return Object.freeze({issuer:token.issuer,audience:token.audience,subject:token.subject,
    principal_ref:context.principal_ref,twin_root_ref:context.twin_root_ref,
    oauth_client_id:context.oauth_client_id,client_ref:context.client_ref,
    logical_agent_ref:context.logical_agent_ref,oauth_session_ref:context.oauth_session_ref});
}

// Only the protected subscription store may supply this evidence. Re-read
// the existing policy without retaining an access/refresh token. It authorizes
// a benign notification only; all MCP calls still require live OAuth admission.
export async function revalidateMcpEventSubscription(evidence,{env=process.env,fetchFn=fetch}={}){
  if(env.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE!=='instance_config'||!uuid(evidence?.subject)||
    !uuid(evidence.oauth_client_id)||!sessionRef(evidence.oauth_session_ref))return false;
  const ep=endpoint(env,evidence);if(!ep)return false;
  const result=await readCurrentPolicy(evidence.subject,ep,fetchFn);if(!result.ok)return false;
  const p=result.policy;
  return p.principal===evidence.principal_ref&&p.twin_root_ref===evidence.twin_root_ref&&
    p.client_ids.includes(evidence.oauth_client_id)&&!p.revoked_session_refs.includes(evidence.oauth_session_ref)&&
    p.client_profiles.some(x=>x.client_id===evidence.oauth_client_id&&x.client_ref===evidence.client_ref&&
      x.logical_agent_ref===evidence.logical_agent_ref);
}

// A copied or fabricated result is not request admission evidence.
export function readAdmittedMcpOAuthContext(admission,token,nowMs=Date.now()){
  const entry=admitted.get(admission);
  return entry&&entry.token===token&&Number.isFinite(nowMs)&&token.claims.exp*1000>nowMs?entry.context:null;
}
export function resolveMcpOAuthRequestContext({env=process.env,token,admission,nowMs=Date.now()}={}){
  const source=env.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE||'environment';
  if(source==='instance_config')return readAdmittedMcpOAuthContext(admission,token,nowMs);
  if(source!=='environment')return null;
  return resolveVerifiedOAuthContext(token,env.COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS,nowMs);
}

// OAuth identity is deliberately not inferred from a historical JHN credential.
// Preserve the MCP transport status and also carry the host's tool-level
// linking challenge in the single-call JSON-RPC response (#325).
export function mcpIdentityAuthFailure({identity,reason,audience,message}) {
  if(identity)return null;
  if(reason==='oauth_admission_unavailable')return {status:503,body:{error:reason}};
  if(reason==='oauth_session_revoked')return {status:403,body:{error:reason}};
  const challenge=`Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource/mcp',audience).href}", scope="openid"`;
  const body=message?.jsonrpc==='2.0'&&message.method==='tools/call'&&
    message.params?.name==='cogentia_identity'&&message.id!=null
    ? {jsonrpc:'2.0',id:message.id,result:{isError:true,
        content:[{type:'text',text:'OAuth authentication required.'}],
        _meta:{'mcp/www_authenticate':[`${challenge}, error="invalid_token", error_description="OAuth authentication required"`]}}}
    : {error:'principal_authentication_required'};
  return {status:401,challenge,body};
}
