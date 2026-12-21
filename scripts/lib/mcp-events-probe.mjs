/** P0, #330: an isolated, webhook-only SDK probe in the existing MCP Core.
 * Nothing is enabled by importing this module. The host supplies the pinned
 * official SDK, a subscription store, an authorized sender and a fresh owner
 * check. No CPS claim, inference, production dispatch or permission is created.
 * The notification is intentionally synthetic, not an offer of real work.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export const PROBE_EVENT = 'cogentia.probe.ready';
export const EVENTS_EXTENSION = 'io.modelcontextprotocol/events';
const version = '2026-07-28';
const ownerKey = identity => JSON.stringify([identity.principal_ref, identity.oauth_client_id, identity.client_ref]);
const invalid = (code,message) => ({error:{code,message}});
const header = (headers,name) => Object.entries(headers).find(([key])=>key.toLowerCase()===name.toLowerCase())?.[1];

export function createMcpEventsProbe({sdk,webhookStore,webhookSender,ownerActive,retryDelaysMs=[10]}={}) {
  const {EventsExtension,McpServer,createMcpHandler,z,Webhook}=sdk||{};
  if (![EventsExtension,McpServer,createMcpHandler,Webhook,webhookSender,ownerActive].every(x=>typeof x==='function') || !z ||
      !['get','put','delete','listByName'].every(k=>typeof webhookStore?.[k]==='function')) throw Error('events_probe_dependencies_required');
  const scope=new AsyncLocalStorage();
  const targets=new Map();
  const extension=new EventsExtension({webhookTtlMs:3600000,webhookStore,webhookRetryDelaysMs:retryDelaysMs,
    getPrincipal:()=>scope.getStore()||null,
    webhookSender:async request=>{
      const body=JSON.parse(request.body);
      if(body.type==='verification') return webhookSender(request);
      const id=header(request.headers,'x-mcp-subscription-id');
      const record=await webhookStore.get(id);
      if(!record || record.expiresAt<=Date.now() || await ownerActive(record.principal)!==true) return {status:410,body:''};
      // Authenticated provider identity selects the dialect, not untrusted clientInfo.
      const [, , client]=JSON.parse(record.principal);
      if(client!=='client:chatgpt') return webhookSender(request);
      // OpenAI's draft requires webhook-id === eventId and no control notifications.
      if(body.type) return {status:200,body:''};
      if(typeof body.eventId!=='string' || body.name!==PROBE_EVENT) return {status:413,body:''};
      const at=new Date(Number(header(request.headers,'webhook-timestamp'))*1000);
      const signatures=[new Webhook(record.secret).sign(body.eventId,at,request.body)];
      if(record.previousSecret?.expiresAt>Date.now()) signatures.push(new Webhook(record.previousSecret.secret).sign(body.eventId,at,request.body));
      const headers=Object.fromEntries(Object.entries(request.headers).filter(([k])=>!['webhook-id','webhook-signature'].includes(k.toLowerCase())));
      return webhookSender({...request,headers:{...headers,'webhook-id':body.eventId,'webhook-signature':signatures.join(' ')}});
    }});
  const feed=extension.registerEvent(PROBE_EVENT,{description:'Benign Cogentia test notification; no work assignment or authority.',
    emitOnly:true,replay:false,inputSchema:z.object({}).strict(),payloadSchema:z.object({probe_id:z.string()}).strict(),
    match:(ctx,event)=>ctx.principal===targets.get(event.eventId)});
  const handler=createMcpHandler(()=>new McpServer({name:'cogentia-events-probe',version:'0.1.0'},{extensions:[extension]}));
  let closed=false;
  async function handle({method,params,identity}){
    if(closed||!identity?.principal_ref||!identity?.oauth_client_id||!identity?.client_ref)
      return invalid(-32001,'Event owner not admitted');
    const owner=ownerKey(identity);
    if(await ownerActive(owner)!==true)return invalid(-32001,'Event owner not admitted');
    if(!['events/list','events/subscribe','events/unsubscribe'].includes(method))return invalid(-32601,'Method not found');
    if(method!=='events/list' && (params.name!==PROBE_EVENT || Object.keys(params.arguments||{}).length))return invalid(-32602,'Unknown probe or filter');
    if(method==='events/subscribe' && params.delivery?.mode!=='webhook') return invalid(-32602,'Webhook delivery required');
    // Translate legacy draft messages to the official SDK's modern request shape.
    // Explicitly whitelist fields; never forward caller-supplied identity metadata.
    const {name,arguments:args,delivery,cursor,ttlMs}=params;
    const rpc={jsonrpc:'2.0',id:1,method,params:{...(method==='events/list'?{}:{name,arguments:args||{},delivery}),
      ...(method==='events/subscribe'?{cursor:cursor??null,...(ttlMs===undefined?{}:{ttlMs})}:{}),
      _meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientInfo':{name:'cogentia-probe-adapter',version:'0.1.0'},
        'io.modelcontextprotocol/clientCapabilities':{extensions:{[EVENTS_EXTENSION]:{}}}}}};
    const response=await scope.run(owner,()=>handler.fetch(new Request('http://probe.invalid/mcp',{method:'POST',
      headers:{accept:'application/json, text/event-stream','content-type':'application/json','mcp-method':method,'mcp-protocol-version':version,...(name?{'mcp-name':name}:{})},body:JSON.stringify(rpc)})));
    const wire=await response.json();
    if(wire.error)return invalid(wire.error.code,wire.error.message);
    if(method==='events/list') return {result:{events:wire.result.events.map(event=>({...event,delivery:['webhook']}))}};
    const {resultType:_resultType,_meta:_meta,...result}=wire.result;
    return {result};
  }
  return {ready:true,openAiDraft:true,handle,
    // Trusted harness only; there is deliberately no public trigger tool.
    async emit({identity,probeId=randomUUID()}){
      if(closed||!identity?.principal_ref||!identity?.oauth_client_id||!identity?.client_ref||await ownerActive(ownerKey(identity))!==true)throw Error('events_probe_owner_not_admitted');
      const eventId='evt_'+randomUUID(); targets.set(eventId,ownerKey(identity));
      try{await feed.emit({eventId,data:{probe_id:probeId}});await extension.settled({signal:AbortSignal.timeout(10000)});return {eventId,probeId};}
      finally{targets.delete(eventId);}
    },
    async close(){closed=true;await handler.close();}
  };
}
