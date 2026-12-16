/** Browser sessions for the Principal's read-only Twin mailbox view.
 * Provider tokens stay on the server. Every request rechecks the live Principal binding.
 */
import {randomBytes} from 'node:crypto';
import {createJhnAuthSessionVerifier} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-session-verifier.js';
import {createVaultPrincipalPreflight} from '../../../inseme/apps/platform/scripts/lib/vault-principal-preflight.js';

const COOKIE='cogentia_jhn_mail', BASE='/cop/agent/mail';
const IDLE=30*60*1000, MAX_AGE=8*60*60*1000;
const defaults=['https://cogentia.fractavolta.com','https://cop.fractavolta.com',
 'http://localhost:8791','http://127.0.0.1:8791'];
const fail=code=>{throw Object.assign(Error(code),{error_class:code});};
export function createPrincipalMailIdentity(env=process.env,request=fetch){
 let preflight;
 function config(){
  const url=new URL(env.SUPABASE_URL||'');
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||
     typeof env.SUPABASE_ANON_KEY!=='string'||!env.SUPABASE_ANON_KEY)fail('identity_unavailable');
  return {url:url.href.replace(/\/$/,''),key:env.SUPABASE_ANON_KEY};
 }
 async function authenticate({session}){
  if(!preflight){
   const {createSupabaseClient}=await import('../../../inseme/apps/platform/scripts/lib/config.js');
   const client=createSupabaseClient();
   preflight=createVaultPrincipalPreflight({client,authenticateHuman:createJhnAuthSessionVerifier({authClient:client})});
  }
  return preflight.inspect({session});
 }
 async function token(grant,body){
  const {url,key}=config();
  const response=await request(url+'/auth/v1/token?grant_type='+grant,{method:'POST',
   headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify(body),
   redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)fail('sign_in_failed');
  const data=await response.json();
  const expiresAt=Number.isFinite(data.expires_at)?data.expires_at*1000:Date.now()+data.expires_in*1000;
  if(typeof data.access_token!=='string'||!data.access_token||typeof data.refresh_token!=='string'||
     !data.refresh_token||!Number.isFinite(expiresAt)||expiresAt<=Date.now())fail('sign_in_failed');
  return {accessToken:data.access_token,refreshToken:data.refresh_token,expiresAt};
 }
 return {authenticate,signIn:(email,password)=>token('password',{email,password}),
  refresh:refreshToken=>token('refresh_token',{refresh_token:refreshToken})};
}

export function createPrincipalMailSessionHandler({identity,viewer,origins=defaults,now=()=>Date.now()}={}){
 const allowed=new Map();
 for(const origin of origins){
  const u=new URL(origin);
  if(u.origin!==origin||!(u.protocol==='https:'||
    (u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))fail('invalid_mail_ui_origin');
  allowed.set(u.host.toLowerCase(),origin);
 }
 const sessions=new Map(), attempts=[];
 const reply=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  res.end(JSON.stringify(data));};
 function cookieId(req){
  const cookies=String(req.headers.cookie||'').split(';').map(x=>x.trim());
  const matches=cookies.filter(x=>x.startsWith(COOKIE+'='));
  if(matches.length!==1)return null;
  const id=matches[0].slice(COOKIE.length+1);
  return /^[A-Za-z0-9_-]{43}$/.test(id)?id:null;
 }
 function setCookie(res,id,origin){
  const secure=origin.startsWith('https:')?'; Secure':'';
  res.setHeader('Set-Cookie',COOKIE+'='+id+'; Path='+BASE+'; HttpOnly; SameSite=Strict'+secure+
   (id?'':'; Max-Age=0'));
 }
 function prune(){
  const t=now();
  for(const [id,s] of sessions)if(t-s.last>IDLE||t-s.created>MAX_AGE)sessions.delete(id);
  while(attempts.length&&t-attempts[0]>300000)attempts.shift();
 }
 async function current(req){
  prune();
  const id=cookieId(req), s=sessions.get(id);
  if(!s)return null;
  try{
   if(s.tokens.expiresAt<=now()+60000){
    s.refreshing??=identity.refresh(s.tokens.refreshToken).then(tokens=>{s.tokens=tokens;})
     .finally(()=>{s.refreshing=null;});
    await s.refreshing;
   }
   const proof=await identity.authenticate({session:s.tokens});
   if(proof?.authenticated!==true||proof.principal_ref!=='principal:jhn')throw Error('denied');
   s.last=now();return {id,session:s.tokens};
  }catch{sessions.delete(id);return null;}
 }
 return async function handle(req,res,{method,pathOnly,readBody}){
  const route=pathOnly.slice(BASE.length);
  const methods={'/session':'GET','/login':'POST','/logout':'POST','/receive':'POST'};
  if(!Object.hasOwn(methods,route))return reply(res,404,{ok:false,error:'not_found'});
  if(method!==methods[route])return reply(res,405,{ok:false,error:'method_not_allowed'});
  const origin=allowed.get(String(req.headers.host||'').toLowerCase());
  if(!origin||(req.headers.origin&&req.headers.origin!==origin)||
     req.headers['sec-fetch-site']==='cross-site'||
     (method==='POST'&&req.headers.origin!==origin))
   return reply(res,403,{ok:false,error:'origin_denied'});
  try{
   if(route==='/login'){
    prune();
    if(attempts.length>=20)return reply(res,429,{ok:false,error:'try_later'});
    attempts.push(now());
    let data;
    try{data=JSON.parse(await readBody(req,8192));}catch{return reply(res,400,{ok:false,error:'invalid_request'});}
    if(typeof data?.email!=='string'||data.email.length>254||!/^[^\s@]+@[^\s@]+$/.test(data.email)||
       typeof data.password!=='string'||!data.password||data.password.length>1024)
     return reply(res,400,{ok:false,error:'invalid_request'});
    let tokens;
    try{
     tokens=await identity.signIn(data.email,data.password);
     const proof=await identity.authenticate({session:tokens});
     if(proof?.authenticated!==true||proof.principal_ref!=='principal:jhn')throw Error('denied');
    }catch{return reply(res,401,{ok:false,error:'sign_in_failed'});}
    const previous=cookieId(req);if(previous)sessions.delete(previous);
    if(sessions.size>=256)return reply(res,503,{ok:false,error:'session_capacity'});
    const id=randomBytes(32).toString('base64url'), t=now();
    sessions.set(id,{tokens,created:t,last:t,refreshing:null});
    let boxes;
    try{boxes=await viewer.list({session:tokens});}
    catch{sessions.delete(id);return reply(res,503,{ok:false,error:'mail_unavailable'});}
    setCookie(res,id,origin);
    return reply(res,200,{ok:true,authenticated:true,principal:'principal:jhn',boxes});
   }
   if(route==='/logout'){
    const id=cookieId(req);if(id)sessions.delete(id);
    setCookie(res,'',origin);return reply(res,200,{ok:true});
   }
   const active=await current(req);
   if(!active){
    if(cookieId(req))setCookie(res,'',origin);
    return route==='/session'?reply(res,200,{ok:true,authenticated:false}):
     reply(res,401,{ok:false,error:'sign_in_required'});
   }
   if(route==='/session')return reply(res,200,{ok:true,authenticated:true,principal:'principal:jhn',
    boxes:await viewer.list({session:active.session})});
   let data;
   try{data=JSON.parse(await readBody(req,4096));}catch{return reply(res,400,{ok:false,error:'invalid_request'});}
   if(!data||typeof data.address!=='string')return reply(res,400,{ok:false,error:'invalid_request'});
   const result=await viewer.receive({session:active.session,address:data.address,limit:20});
   return reply(res,200,result);
  }catch{return reply(res,503,{ok:false,error:'mail_unavailable'});}
 };
}
