#!/usr/bin/env node
/** Owner-started, loopback-only Core UI pilot. No profile writes or new browser methods. */
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';
import {createNavigator} from '../lib/navigation-assistant/cognitive-navigator.js';
import {createTabMemoryStore} from '../lib/navigation-assistant/tab-memory.js';
const ui=new URL('./cognitive-navigator-ui.html',import.meta.url);
export function createNavigatorServer({navigator,token=randomBytes(32).toString('hex')}={}){
 if(!navigator||!/^[a-f0-9]{64}$/.test(token))throw Error('invalid_local_session');
 const server=createServer(async(req,res)=>{
  const host=`127.0.0.1:${server.address().port}`,origin=`http://${host}`;
  const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
  const reply=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{...headers,'content-type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
  if(req.headers.host!==host||req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'local_origin_required'});
  try{
   if(req.method==='GET'&&req.url==='/')return reply(200,await readFile(ui,'utf8'),'text/html; charset=utf-8');
   const auth=Buffer.from(req.headers.authorization||'');const expected=Buffer.from('Bearer '+token);
   if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return reply(401,{error:'session_required'});
   if(req.method==='GET'&&req.url.startsWith('/api/tabs?')){
    const u=new URL(req.url,origin);return reply(200,await navigator.observe({mode:u.searchParams.get('mode')||'browsers',query:u.searchParams.get('q')||''}));
   }
   if(req.method==='POST'&&req.url==='/api/activate'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{error:'local_gesture_required'});
    let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)return reply(413,{error:'request_too_large'});}
    const data=JSON.parse(body);if(!data||!['revision,tabId','browser_id,revision,tabId'].includes(Object.keys(data).sort().join(',')))return reply(400,{error:'invalid_selection'});
    return reply(200,await navigator.activate(data));
   }
   return reply(404,{error:'not_found'});
  }catch(e){return reply(409,{error:['stale_selection','tab_changed','activation_unconfirmed','browser_unavailable','invalid_projection','invalid_inventory'].includes(e.message)?e.message:'operation_unconfirmed'});}
 });
 return {server,token};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [browserId='all']=process.argv.slice(2);if(process.argv.length>3)throw Error('usage: node scripts/ops/cognitive-navigator.mjs [all|BROWSER_INSTANCE]');
 const navigator=createNavigator({browserId,memory:createTabMemoryStore(),connect:()=>createGatewaySession('ws://127.0.0.1:8776/assistant',{timeoutMs:4000})});
 const {server,token}=createNavigatorServer({navigator});
 server.listen(0,'127.0.0.1',()=>console.log(`Navigator ${browserId}: http://127.0.0.1:${server.address().port}/\nCode de session (à saisir dans la page) : ${token}\nCtrl-C : fermer cette session.`));
}
