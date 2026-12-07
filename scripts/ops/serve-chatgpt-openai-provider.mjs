#!/usr/bin/env node
/** ChatGPT browser OpenAI adapter using the generic continuation kernel.
 * One authenticated, local browser action transport is injected at startup.
 * The optional upstream John/COP transport is not a core dependency.
 */
import {homedir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createChatgptLocalStore} from '../lib/chatgpt-openai-local-store.mjs';
import {createChatgptOpenAiBridge} from '../lib/chatgpt-openai-bridge.mjs';
import {createChatgptOpenAiHttpServer} from '../lib/chatgpt-openai-http.mjs';
import {createChatgptBrowserTurnRunner} from '../lib/chatgpt-openai-browser-runner.mjs';

const key=process.env.COGENTIA_BROWSER_CHAT_PROVIDER_KEY||
  process.env.COGENTIA_API_KEY||'';
if(key.length<16)throw Error('local_provider_api_key_required');
const port=Number(process.env.COGENTIA_BROWSER_CHAT_PORT||8898);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('invalid_provider_port');
const statePath=process.env.COGENTIA_BROWSER_CHAT_STATE_DB||
  join(homedir(),'.local','state','cogentia','chatgpt-browser-provider.sqlite');

async function selectActionTransport(){
  const localModule=process.env.CHATGPT_BROWSER_ACTION_MODULE||'';
  if(localModule){
    if(!isAbsolute(localModule))throw Error('browser_action_module_must_be_absolute_local_file');
    const mod=await import(pathToFileURL(localModule).href);
    if(typeof mod.createBrowserAction!=='function')
      throw Error('browser_action_module_must_export_createBrowserAction');
    const invoke=await mod.createBrowserAction({adapter:'chatgpt-browser'});
    if(typeof invoke!=='function')throw Error('invalid_browser_action_transport');
    return {invoke,mode:'operator_injected_browser_action'};
  }
  const token=process.env.COGENTIA_MCP_JHN_TOKEN||'';
  if(!token)throw Error('browser_action_module_or_existing_john_token_required');
  // Optional governed adapter: injected only when this route is selected.
  const {createGovernedJohnBrowserAction}=await import('../lib/chatgpt-cps-john-dispatch.js');
  return {invoke:createGovernedJohnBrowserAction({token}),mode:'existing_john_browser_transport'};
}
const queueModule=process.env.CHATGPT_BROWSER_MCP_QUEUE_MODULE||'';
let mode,server,dispose;
if(queueModule){
  if(process.env.CHATGPT_BROWSER_ACTION_MODULE)
    throw Error('mcp_queue_and_legacy_browser_transport_are_mutually_exclusive');
  if(!isAbsolute(queueModule))throw Error('mcp_queue_module_must_be_absolute_local_file');
  const browserInstanceId=process.env.COGENTIA_HOSTED_BROWSER_INSTANCE;
  const adapter=await import(pathToFileURL(queueModule).href);
  if(typeof adapter.createMcpBrowserLifecycle!=='function')
    throw Error('mcp_queue_module_must_export_createMcpBrowserLifecycle');
  const {runTurn,closeTab,dispose:disposeLifecycle}=await adapter.createMcpBrowserLifecycle({browserInstanceId});
  const {createChatgptMcpFifo}=await import('../lib/chatgpt-mcp-fifo.mjs');
  const queue=createChatgptMcpFifo({path:statePath,browserInstanceId,runTurn,closeTab,
    maxQueued:Number(process.env.COGENTIA_BROWSER_CHAT_QUEUE_LIMIT||32),
    waitMs:Number(process.env.COGENTIA_BROWSER_CHAT_HTTP_WAIT_MS||65000),
    timeoutMs:Number(process.env.COGENTIA_BROWSER_CHAT_TURN_TIMEOUT_MS||60000),
    closeTimeoutMs:Number(process.env.COGENTIA_BROWSER_CHAT_CLOSE_TIMEOUT_MS||10000)});
  queue.start();
  server=createChatgptOpenAiHttpServer({complete:queue.complete,key,
    localStatus:queue.status,maxInflight:Infinity});
  mode='governed_mcp_fifo';
  dispose=async()=>{try{await queue.stop();}finally{await disposeLifecycle?.();}};
}else{
  const {invoke,mode:legacyMode}=await selectActionTransport();
  const store=createChatgptLocalStore(statePath);
  const runTurn=createChatgptBrowserTurnRunner({invoke});
  const complete=createChatgptOpenAiBridge({store,runTurn});
  server=createChatgptOpenAiHttpServer({complete,key,localStatus:id=>store.get(id)});
  mode=legacyMode;
  dispose=()=>store.close();
}
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({
  status:'listening',service:'chatgpt-browser-openai-provider',host:'127.0.0.1',
  port,state:'local_sqlite',transport:mode,
})));
function close(){server.close(async()=>{try{await dispose();process.exit(0);}catch{process.exit(1);}});}
process.on('SIGINT',close);process.on('SIGTERM',close);
