/** Client projection of the authenticated agent mail HTTP service. */
export async function agentMailHttpRequest(operation,args={},{
 env=process.env,fetcher=fetch
}={}){
 if(!['status','send','receive','provision','declare'].includes(operation))throw Error('invalid_mail_operation');
 const base=new URL(env.COGENTIA_AGENT_MAIL_URL||'http://127.0.0.1:8791');
 if(base.username||base.password||base.search||base.hash||
    (base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))))
  throw Error('mail_service_url_invalid');
 const token=env.COGENTIA_MCP_JHN_TOKEN;
 if(!token)throw Error('mail_service_token_required');
 const actor=env.COGENTIA_AGENT_MAIL_ACTOR||'agent:jhn';
 if(!['agent:jhn','agent:jhn.subagent:worker'].includes(actor))throw Error('mail_actor_invalid');
 const route=operation==='declare'?'/v1/agent/members/declare':'/v1/agent/mail/'+operation;
 const url=new URL(base.pathname.replace(/\/$/,'')+route,base.origin);
 const response=await fetcher(url,{method:operation==='status'?'GET':'POST',redirect:'error',
  headers:{authorization:'Bearer '+token,'content-type':'application/json',
   'x-cogentia-actor':actor,'x-cogentia-mandate':'mandate:chatgpt-corpus-coding'},
  ...(operation==='status'?{}:{body:JSON.stringify(args)}),signal:AbortSignal.timeout(30000)});
 const body=await response.json();
 if(response.ok&&(body?.data?.status==='owner_action_required'||body?.data?.mailbox?.status==='owner_action_required'))return body;
 if(!response.ok||body?.ok===false)throw Object.assign(Error(body?.error_class||body?.error||'mail_service_failed'),{result:body});
 return body;
}
