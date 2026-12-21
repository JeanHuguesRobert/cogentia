// #330: OAuth negotiation at the HTTP boundary, before the Events dispatcher.
const methods=new Set(['events/list','events/subscribe','events/unsubscribe']);
export const isMcpEventRequest=message=>methods.has(message?.method);
export function mcpEventsAuthFailure({enabled,requests,identity,reason,audience}){
 if(!enabled||!requests.some(isMcpEventRequest)||identity)return null;
 if(reason==='oauth_admission_unavailable')return {status:503,error:reason};
 if(reason==='oauth_session_revoked')return {status:403,error:reason};
 return {status:401,error:'principal_authentication_required',challenge:`Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource/mcp',audience).href}", scope="openid"`};
}
// Deliberately omit credentials, client IDs, filters, callback URLs and bodies.
export function mcpEventsObservation({enabled,message,response,identity,status,credentialPresent}){
 if(!enabled||(!isMcpEventRequest(message)&&!['initialize','server/discover'].includes(message?.method)))return null;
 return {kind:'mcp-events-discovery',method:message.method,credential_present:credentialPresent===true,admitted:!!identity,http_status:status,
  ...(Number.isInteger(response?.error?.code)?{rpc_error:response.error.code}:{}),
  ...(Array.isArray(response?.result?.events)?{event_count:response.result.events.length}:{}),
  ...(['initialize','server/discover'].includes(message.method)?{advertised:!!response?.result?.capabilities?.events}:{})};
}
