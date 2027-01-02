#!/usr/bin/env node
/** Owner-started, loopback-only Core UI pilot. No profile writes or new browser methods. */
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createNavigator,createNavigatorTurnObserver} from '../lib/navigation-assistant/cognitive-navigator.js';
import {createNavigatorConcurrencyObserver} from '../lib/navigation-assistant/conversation-concurrency.js';
import {createTabMemoryStore} from '../lib/navigation-assistant/tab-memory.js';
import {readNavigatorSession,initNavigatorSession} from '../lib/navigation-assistant/navigator-session.js';
import {createWorkGraphClient} from '../lib/work-graph-client.js';
import {createAttentionReader} from '../lib/work-attention.js';
const ui=new URL('./cognitive-navigator-ui.html',import.meta.url);
export function createNavigatorServer({navigator,token=randomBytes(32).toString('hex'),release='development',generation=randomBytes(16).toString('hex'),turnObserver=null,concurrencyObserver=null,panelOrigins=[],workGraph=null,attentionReader=null}={}){
 if(!navigator||!/^[a-f0-9]{64}$/.test(token))throw Error('invalid_local_session');
 if(!/^[a-f0-9]{32}$/.test(generation)||!(/^(development|[a-f0-9]{40})$/).test(release))throw Error('invalid_release');
 if(!Array.isArray(panelOrigins)||panelOrigins.some(x=>!/^chrome-extension:\/\/[a-p]{32}$/.test(x)))throw Error('invalid_panel_origin');
 const html=readFileSync(ui,'utf8').replace('content="__NAVIGATOR_GENERATION__"', 'content="'+generation+'"');
 const server=createServer(async(req,res)=>{
  const host=`127.0.0.1:${server.address().port}`,origin=`http://${host}`;
  const headers={'cache-control':'no-store','x-navigator-generation':generation,'x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const reply=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{...headers,'content-type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
  const panelPage=req.method==='GET'&&req.url==='/panel';
  if(req.headers.host!==host||(!panelPage&&req.headers['sec-fetch-site']==='cross-site'))return reply(403,{error:'local_origin_required'});
  if(panelPage){
   if(!panelOrigins.length)return reply(404,{error:'panel_not_available'});
   headers['content-security-policy']=headers['content-security-policy'].replace("frame-ancestors 'none'",'frame-ancestors '+panelOrigins.join(' '));
   return reply(200,html.replace('<html lang="fr">','<html lang="fr" data-surface="panel">'),'text/html; charset=utf-8');
  }
  try{
   if(req.method==='GET'&&req.url==='/')return reply(200,html,'text/html; charset=utf-8');
   const auth=Buffer.from(req.headers.authorization||'');const expected=Buffer.from('Bearer '+token);
   if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return reply(401,{error:'session_required'});
   const viewId=req.headers['x-navigator-view'];
   if(viewId!==undefined&&(typeof viewId!=='string'||!/^[a-f0-9-]{36}$/.test(viewId)))return reply(400,{error:'invalid_view'});
   if(req.method==='GET'&&req.url==='/api/version')return reply(200,{release,generation,scope:navigator.scope??null,...(turnObserver?{turn_observation:turnObserver.status()}:{}),...(concurrencyObserver?{concurrency_observation:concurrencyObserver.status()}:{})});
   if(req.method==='GET'&&req.url.startsWith('/api/tabs?')){
    const u=new URL(req.url,origin);return reply(200,await navigator.observe({mode:u.searchParams.get('mode')||'browsers',query:u.searchParams.get('q')||''},viewId));
   }
   if(req.url==='/api/work-graph'&&workGraph){
    if(req.method==='GET'){
     try{
      let graph=await workGraph.read();
      if(navigator.projectWorkGraph)try{graph=await navigator.projectWorkGraph(graph);}catch{graph.conversation_coverage={available:false};}
      if(attentionReader)try{graph.attention=await attentionReader(graph);}catch{graph.attention_error='attention_unavailable';}
      return reply(200,graph);
     }catch{return reply(503,{error:'work_graph_unavailable'});}
    }
    if(req.method==='POST'){
     if(req.headers['x-navigator-generation']!==generation)return reply(409,{error:'stale_generation'});
     if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{error:'local_gesture_required'});
     let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return reply(413,{error:'request_too_large'});}
     let data;try{data=JSON.parse(body);}catch{return reply(400,{error:'invalid_declaration'});}
     try{return reply(200,await workGraph.write(data));}
     catch{return reply(409,{error:'work_graph_write_unconfirmed'});}
    }
   }
   if(req.method==='POST'&&['/api/activate','/api/conversation-download','/api/discard','/api/tab-create','/api/tab-close','/api/tab-organize'].includes(req.url)){
    if(req.headers['x-navigator-generation']!==generation)return reply(409,{error:'stale_generation'});
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{error:'local_gesture_required'});
    let body='';for await(const chunk of req){body+=chunk;if(body.length>(req.url==='/api/tab-create'?8192:1024))return reply(413,{error:'request_too_large'});}
    const data=JSON.parse(body),keys=req.url==='/api/tab-create'?['active,browser_id,revision,url']:req.url==='/api/tab-close'?['browser_id,revision,tabId']:req.url==='/api/tab-organize'?['action,browser_id,revision,tabId']:['revision,tabId','browser_id,revision,tabId'];
    if(!data||!keys.includes(Object.keys(data).sort().join(',')))return reply(400,{error:'invalid_selection'});
    const action={'/api/activate':'activate','/api/discard':'discard','/api/conversation-download':'downloadConversation','/api/tab-create':'createTab','/api/tab-close':'closeTab','/api/tab-organize':'organizeTab'}[req.url];
    return reply(200,await navigator[action](data,viewId));
   }
   return reply(404,{error:'not_found'});
  }catch(e){return reply(409,{error:['stale_selection','tab_changed','activation_unconfirmed','browser_unavailable','invalid_projection','invalid_inventory','conversation_not_quiescent','discard_unconfirmed','invalid_conversation_target','invalid_web_tab','creation_unconfirmed','native_close_not_qualified','tab_close_target_changed','tab_close_unconfirmed','organization_unavailable','organization_unconfirmed','tab_move_boundary'].includes(e.message)?e.message:'operation_unconfirmed'});}
 });
 return {server,token,generation,release};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [arg='all',portArg]=process.argv.slice(2);
 if(arg==='--init-session'){
  if(process.argv.length!==4||!/^\d+$/.test(portArg||''))throw Error('usage: --init-session PORT');
  const c=initNavigatorSession(Number(portArg));console.log(JSON.stringify({ok:true,port:c.port}));
 }else if(arg==='--session-code'){
  if(process.argv.length!==3||!process.stdout.isTTY)throw Error('session_code_requires_local_terminal');
  console.log(readNavigatorSession().token);
 }else{
  if(process.argv.length>3)throw Error('usage: cognitive-navigator.mjs [all|BROWSER_INSTANCE|--managed]');
  const managed=arg==='--managed',browserId=managed?'all':arg,config=managed?readNavigatorSession():null;
  const memory=createTabMemoryStore(),connect=()=>createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:4000});
  const navigator=createNavigator({browserId,memory,connect});
  const turnObserver=managed?createNavigatorTurnObserver({memory,connect,
    restMs:Number(process.env.NAVIGATOR_TURN_REST_MS??60000),
    waitMs:Number(process.env.NAVIGATOR_TURN_WATCH_MS??10000),
    pollMs:Number(process.env.NAVIGATOR_TURN_POLL_MS??10000)}):null;
  const concurrencyObserver=managed?createNavigatorConcurrencyObserver({connect,memory}):null;
  const release=managed?execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('../../',import.meta.url),encoding:'utf8'}).trim():'development';
  const {server,token,generation}=createNavigatorServer({navigator,release,turnObserver,concurrencyObserver,workGraph:managed?createWorkGraphClient():null,attentionReader:managed?createAttentionReader():null,...(config?{token:config.token,panelOrigins:config.panel_origins||[]}:{} )});
  if(turnObserver){server.once('listening',()=>turnObserver.start());server.once('close',()=>turnObserver.stop());}
  if(concurrencyObserver){server.once('listening',()=>concurrencyObserver.start());server.once('close',()=>concurrencyObserver.stop());}
  server.listen(config?.port??0,'127.0.0.1',()=>console.log(managed?JSON.stringify({service:'cognitive-navigator',port:config.port,scope:browserId,release,generation}):`Navigator ${browserId}: http://127.0.0.1:${server.address().port}/\nCode de session (à saisir dans la page) : ${token}\nCtrl-C : fermer cette session.`));
 }
}
