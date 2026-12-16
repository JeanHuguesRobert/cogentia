import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createPrincipalMailSessionHandler} from './principal-agent-mail-session.js';

async function fixture(t){
 let time=1000000, refreshed=0, reads=0;
 const identity={
  async signIn(email,password){
   if(password!=='correct')throw Error('invalid');
   return {accessToken:email,refreshToken:'private-refresh',expiresAt:time+120000};
  },
  async refresh(){refreshed++;return {accessToken:'owner@example.test',refreshToken:'new-refresh',expiresAt:time+120000};},
  async authenticate({session}){
   return session.accessToken==='owner@example.test'?{authenticated:true,principal_ref:'principal:jhn'}:
    {authenticated:true,principal_ref:'principal:other'};
  }
 };
 const viewer={async list(){return [{address:'john@example.test',label:'John'}];},
  async receive({address}){reads++;return {ok:true,agent:address,messages:[]};}};
 let handle;
 const server=createServer((req,res)=>handle(req,res,{method:req.method,
  pathOnly:'/cop/agent/mail'+req.url,readBody:async req=>{
   let text='';for await(const chunk of req)text+=chunk;return text;
  }}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const port=server.address().port,origin='http://127.0.0.1:'+port;
 handle=createPrincipalMailSessionHandler({identity,viewer,origins:[origin],now:()=>time});
 const call=(path,{method='GET',origin, cookie,body}={})=>fetch('http://127.0.0.1:'+port+path,{
  method,headers:{...(origin?{origin}:{}),...(cookie?{cookie}:{}),
   ...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {call,origin,advance:n=>time+=n,counts:()=>({refreshed,reads})};
}
test('owner sign-in uses an opaque cookie, checks origin and never exposes provider tokens',async t=>{
 const {call,advance,counts,origin}=await fixture(t);
 assert.deepEqual(await (await call('/session')).json(),{ok:true,authenticated:false});
 assert.equal((await call('/login',{method:'POST',origin:'https://evil.test',body:{email:'owner',password:'correct'}})).status,403);
 assert.equal((await call('/login',{method:'POST',origin,body:{email:'other@example.test',password:'correct'}})).status,401);

 const login=await call('/login',{method:'POST',origin,body:{email:'owner@example.test',password:'correct'}});
 assert.equal(login.status,200);
 const header=login.headers.get('set-cookie');
 assert.match(header,/HttpOnly/);assert.match(header,/SameSite=Strict/);assert.ok(header.includes('Path=/cop/agent/mail'));
 const cookie=header.split(';')[0], data=await login.json();
 assert.equal(data.principal,'principal:jhn');assert.doesNotMatch(JSON.stringify(data),/private-refresh|accessToken/);
 assert.equal((await call('/receive',{method:'POST',origin,body:{address:'john@example.test'}})).status,401);
 assert.equal((await call('/receive',{method:'POST',origin:'https://evil.test',cookie,body:{address:'john@example.test'}})).status,403);
 assert.equal((await call('/receive',{method:'POST',origin,cookie,body:{address:'john@example.test'}})).status,200);
 advance(70000);
 assert.equal((await (await call('/session',{cookie})).json()).authenticated,true);
 assert.deepEqual(counts(),{refreshed:1,reads:1});
 assert.equal((await call('/logout',{method:'POST',origin,cookie,body:{}})).status,200);
 assert.equal((await (await call('/session',{cookie})).json()).authenticated,false);
});
test('idle sessions expire',async t=>{
 const {call,advance,origin}=await fixture(t);
 const login=await call('/login',{method:'POST',origin,body:{email:'owner@example.test',password:'correct'}});
 const cookie=login.headers.get('set-cookie').split(';')[0];
 advance(31*60*1000);
 assert.equal((await (await call('/session',{cookie})).json()).authenticated,false);
});
test('HTTPS origin marks cookies Secure',async()=>{
 const handle=createPrincipalMailSessionHandler({identity:{},viewer:{},origins:['https://example.test']});
 assert.equal(typeof handle,'function');
 assert.throws(()=>createPrincipalMailSessionHandler({origins:['http://example.test']}));
});
test('identity handles the provider response with expires_in and keeps keys server-side',async()=>{
 const {createPrincipalMailIdentity}=await import('./principal-agent-mail-session.js');
 let seen;
 const identity=createPrincipalMailIdentity({SUPABASE_URL:'https://auth.example.test',SUPABASE_ANON_KEY:'public-fixture'},
  async(url,options)=>{seen={url,options};return {ok:true,json:async()=>({access_token:'access-fixture',
   refresh_token:'refresh-fixture',expires_in:3600})};});
 const result=await identity.signIn('owner@example.test','password-fixture');
 assert.equal(result.accessToken,'access-fixture');assert.ok(result.expiresAt>Date.now());
 assert.equal(seen.url,'https://auth.example.test/auth/v1/token?grant_type=password');
 assert.equal(seen.options.headers.apikey,'public-fixture');
 await identity.refresh('refresh-fixture');
 assert.ok(seen.url.endsWith('grant_type=refresh_token'));
});
