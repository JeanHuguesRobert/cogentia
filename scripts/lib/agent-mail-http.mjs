// HTTP projection of the same authenticated MCP tools and COP admission.
const routes=Object.freeze({
 status:{method:'GET',tool:'cogentia_agent_mail_status'},
 send:{method:'POST',tool:'cogentia_agent_mail_send'},
 receive:{method:'POST',tool:'cogentia_agent_mail_receive'},
 provision:{method:'POST',tool:'cogentia_agent_mail_provision'}
});
export async function handleAgentMailHttp(req,res,{method,pathOnly,readBody,sendJson,core,resolveTransport}){
 res.setHeader('Cache-Control','no-store');
 const route=pathOnly==='/v1/agent/members/declare'
  ? {method:'POST',tool:'cogentia_agent_member_declare'}
  : Object.hasOwn(routes,pathOnly.slice('/v1/agent/mail/'.length))?
     routes[pathOnly.slice('/v1/agent/mail/'.length)]:null;
 if(!route)return sendJson(res,404,{ok:false,error:'not_found'});
 if(method!==route.method){res.setHeader('Allow',route.method);return sendJson(res,405,{ok:false,error:'method_not_allowed'});}
 let args={};
 if(method==='POST'){
  try{args=JSON.parse(await readBody(req,32768));}
  catch{return sendJson(res,400,{ok:false,error:'invalid_json'});}
  if(!args||typeof args!=='object'||Array.isArray(args))return sendJson(res,400,{ok:false,error:'invalid_arguments'});
 }
 const transport=await resolveTransport();
 // MCP routing headers describe the outer transport, never an inner RPC.
 const inner={...transport,protocolVersionHeader:'',mcpMethod:'',mcpName:''};
 const rpc=await core.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/call',
  params:{name:route.tool,arguments:args}},inner);
 const result=rpc?.result?.structuredContent;
 if(!result)return sendJson(res,400,{ok:false,error:rpc?.error?.message||'tool_result_missing'});
 const pending=result.data?.status==='owner_action_required'||
   result.data?.mailbox?.status==='owner_action_required';
 if(pending)return sendJson(res,202,result);
 if(rpc.result.isError||result.ok===false){
  const code=result.error_class||result.data?.error_class||'';
  return sendJson(res,code==='tier_forbidden'||/forbidden|authorization|actor|mandate|denied/.test(code)?403:400,result);
 }
 return sendJson(res,200,result);
}

import {readFileSync} from 'node:fs';
export const agentMailPage=readFileSync(new URL('../ops/agent-mail-ui.html',import.meta.url),'utf8');
