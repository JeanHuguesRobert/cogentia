import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyBetterAuthMcpToken,verifyMcpOAuthToken} from './mcp-oauth-token.js';
import {admitBetterAuthMcpSession,readAdmittedMcpOAuthContext,resolveMcpOAuthRequestContext,mcpIdentityAuthFailure,ADMISSION_SCHEMA,ADMISSION_KEY} from './mcp-oauth-admission.js';
import {createMcpCore} from './cogentia-mcp-core.js';

const issuer='https://id.fixture.test/api/auth',audience='https://mcp.fixture.test/mcp';
const clientA='https://client-a.fixture.test/metadata.json',clientB='https://client-b.fixture.test/metadata.json';
const users=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
const principalIds=['33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
const instanceIds=['55555555-5555-4555-8555-555555555555','66666666-6666-4666-8666-666666666666'];
const sid='88888888-8888-4888-8888-888888888888';
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'ES256',use:'sig'};
const options={issuer,audience,jwksUrl:issuer+'/jwks',fetch:async()=>({ok:true,json:async()=>({keys:[jwk]})})};
const bindings=users.map((subject,i)=>({issuer,subject,principal:'principal:fixture'+i,principal_id:principalIds[i],twin_root_ref:'twin:fixture'+i}));
const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_OAUTH_PROFILE:'better-auth',
 COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'instance_config',COGENTIA_MCP_OAUTH_ISSUER:issuer,
 COGENTIA_MCP_OAUTH_RESOURCE:audience,COGENTIA_MCP_OAUTH_JWKS_URL:options.jwksUrl,
 COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS:JSON.stringify(bindings),SUPABASE_URL:'https://store.fixture.test',
 SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only'};
function jwt(changes={},headerChanges={}){
 const h=Buffer.from(JSON.stringify({alg:'ES256',kid:jwk.kid,typ:'at+jwt',...headerChanges})).toString('base64url');
 const p=Buffer.from(JSON.stringify({iss:issuer,aud:[audience,issuer+'/oauth2/userinfo'],sub:users[0],
  exp:Math.floor(Date.now()/1000)+600,client_id:clientA,azp:clientA,sid,scope:'openid offline_access mcp.read',...changes})).toString('base64url');
 const s=h+'.'+p;
 return s+'.'+sign('sha256',Buffer.from(s),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
const proof=(changes,headerChanges)=>verifyBetterAuthMcpToken(jwt(changes,headerChanges),options);
function fixture(){
 const policies=users.map((_,i)=>({schema:ADMISSION_SCHEMA,principal:bindings[i].principal,twin_root_ref:bindings[i].twin_root_ref,
   client_ids:[clientA,clientB],client_profiles:[clientA,clientB].map((client_id,j)=>({client_id,client_ref:'client:fixture'+j,logical_agent_ref:'agent:fixture'+i+':'+j})),revoked_session_refs:[]}));
 let reads=0;
 const versions=[1,1];
 const fetchFn=async(url,o)=>{
  reads++;assert.equal(url.origin,'https://store.fixture.test');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');
  assert.equal(o.headers.Authorization,'Bearer fixture-server-only');
  if(url.pathname==='/rest/v1/instances'){
   const i=principalIds.findIndex(id=>url.searchParams.get('principal_id')==='eq.'+id);
   return {ok:true,json:async()=>i<0?[]:[{id:instanceIds[i],principal_id:principalIds[i],subject_root_ref:bindings[i].twin_root_ref,subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}]};
  }
  assert.equal(url.pathname,'/rest/v1/instance_config');
  const i=instanceIds.findIndex(id=>url.searchParams.get('instance_id')==='eq.'+id);
  assert.ok(i>=0);assert.equal(url.searchParams.get('key'),'eq.'+ADMISSION_KEY);
  return {ok:true,json:async()=>[{instance_id:instanceIds[i],key:ADMISSION_KEY,value:JSON.stringify(policies[i]),version:versions[i],is_secret:true,is_public:false}]};
 };
 return {policies,versions,fetchFn,reads:()=>reads,admit:(t,e=env)=>admitBetterAuthMcpSession(t,{env:e,fetchFn})};
}
test('Better Auth access-token profile requires real signature, type, scopes, resource, CIMD client and user session',async()=>{
 const p=await proof();
 assert.equal(p.claims.session_id,sid);assert.equal(p.claims.client_id,clientA);
 assert.equal(p.subject,users[0]);assert.equal((await proof({aud:audience})).subject,users[0]);
 for(const changes of [{iss:'https://other.fixture.test/api/auth'},{aud:issuer+'/oauth2/userinfo'},
  {aud:[audience,'https://other.fixture.test/mcp']},{aud:[audience,audience]},
  {scope:'openid'},{scope:'mcp.read'},{sub:clientA},{sid:undefined},{sid:'not-a-uuid'},
  {client_id:'http://client.fixture.test/metadata.json'},{client_id:'https://client.fixture.test/metadata.json#x'},
  {client_id:'https://user:pass@client.fixture.test/metadata.json'},{azp:clientB},{azp:undefined},
  {exp:Math.floor(Date.now()/1000)-1}])await assert.rejects(proof(changes));
 await assert.rejects(proof({}, {typ:'JWT'}),/invalid_token_type/);
 const parts=jwt().split('.');parts[2]='A'.repeat(parts[2].length);
 await assert.rejects(verifyBetterAuthMcpToken(parts.join('.'),options));
 await assert.rejects(verifyBetterAuthMcpToken(jwt(),{...options,jwksUrl:'https://other.fixture.test/jwks'}));
});
test('two issuer-qualified subjects x two CIMD clients: one current policy per Twin and selective client revocation',async()=>{
 const f=fixture(),proofs=[];
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){
   const client_id=[clientA,clientB][j],t=await proof({sub:users[i],client_id,azp:client_id});
   const a=await f.admit(t),c=readAdmittedMcpOAuthContext(a,t);
   assert.equal(a.ok,true);assert.equal(c.principal_ref,bindings[i].principal);
   assert.equal(c.twin_root_ref,bindings[i].twin_root_ref);assert.equal(c.logical_agent_ref,'agent:fixture'+i+':'+j);
   assert.equal(c.mandate_ref,null);assert.equal(c.grants_authority,false);assert.equal(c.installation_ref,null);
   assert.match(c.oauth_session_ref,/^oauth-session:sha256:[0-9a-f]{64}$/);proofs.push({t,a,c});
 }
 assert.equal(new Set(proofs.map(x=>x.c.oauth_session_ref)).size,4);
 assert.equal(readAdmittedMcpOAuthContext(proofs[0].a,proofs[1].t),null);
 assert.equal(readAdmittedMcpOAuthContext({...proofs[0].a},proofs[0].t),null);
 f.policies[0].client_ids=[clientB];f.policies[0].client_profiles=f.policies[0].client_profiles.slice(1);f.versions[0]++;
 assert.equal((await f.admit(proofs[0].t)).reason,'oauth_client_not_admitted');
 for(const {t} of proofs.slice(1))assert.equal((await f.admit(t)).ok,true);
 const refreshed=await proof({exp:Math.floor(Date.now()/1000)+1200});
 assert.equal((await f.admit(refreshed)).reason,'oauth_client_not_admitted');
 f.policies[1].revoked_session_refs.push(proofs[2].c.oauth_session_ref);f.versions[1]++;
 assert.equal((await f.admit(proofs[2].t)).reason,'oauth_session_revoked');
 assert.equal((await f.admit(proofs[3].t)).ok,true);
});
test('no implicit UUID/email binding, no copied proof, no conflicting Twin, no legacy private-read fallback',async()=>{
 const f=fixture(),t=await proof();
 const changed=b=>({...env,COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS:JSON.stringify(b)});
 for(const config of [changed([]),changed([bindings[0],bindings[0]]),
  changed([{...bindings[0],principal_id:undefined}]),changed([{...bindings[0],issuer:'https://other.fixture.test/api/auth'}]),
  changed([{...bindings[0],subject:principalIds[0]}]),{...env,COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'environment'}]){
  assert.equal((await f.admit(t,config)).ok,false);
 }
 assert.equal(f.reads(),0);
 assert.equal((await f.admit({...t})).ok,false);
 assert.equal((await f.admit(await verifyMcpOAuthToken(jwt(),options))).ok,false);
 assert.equal(f.reads(),0);
 assert.equal((await f.admit(t,changed([{...bindings[0],principal_id:principalIds[1]}]))).reason,'oauth_personal_twin_invalid');
 assert.equal((await f.admit(t,changed([{...bindings[0],twin_root_ref:'twin:wrong'}]))).reason,'oauth_personal_twin_invalid');
 assert.equal(resolveMcpOAuthRequestContext({env:{...env,COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'environment'},token:t}),null);
 const core=createMcpCore(env),a=await f.admit(t);
 const tr={headers:{},oauthIdentityToken:t,oauthIdentityAdmission:a};
 const rpc=(method,params={})=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params},tr);
 const list=(await rpc('tools/list')).result;
 assert.equal(list._cogentia.allowMutate,false);
 assert.equal(list.tools.some(t=>t.name==='cogentia_host_process_run'),false);
 assert.deepEqual(list.tools.find(t=>t.name==='cogentia_identity').securitySchemes,[{type:'oauth2',scopes:['openid','mcp.read']}]);
 const id=(await rpc('tools/call',{name:'cogentia_identity',arguments:{}})).result.structuredContent.data;
 assert.equal(id.principal_ref,bindings[0].principal);assert.equal(id.grants_authority,false);
 const denied=await rpc('tools/call',{name:'cogentia_host_process_run',arguments:{command:'false'}});
 assert.equal(denied.result.isError,true);
 const challenge=mcpIdentityAuthFailure({audience,scopes:['openid','mcp.read']});
 assert.equal(challenge.status,401);assert.match(challenge.challenge,/scope="openid mcp.read"/);
});

for(const dual of [false,true]) test(dual?'one HTTP listener keeps Supabase and CIMD resources distinct':'actual isolated HTTP MCP adapter advertises Better Auth and enforces situated admission',async()=>{
 const {spawn}=await import('node:child_process');
 const {createServer}=await import('node:net');
 const {once}=await import('node:events');
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const root=fileURLToPath(new URL('../..',import.meta.url));
 const dir=mkdtempSync(join(tmpdir(),'oauth-http-fixture-'));
 const portServer=createServer();portServer.listen(0,'127.0.0.1');await once(portServer,'listening');
 const port=portServer.address().port;await new Promise(r=>portServer.close(r));
 const f=fixture(),policyFile=join(dir,'policies.json'),preloadFile=join(dir,'preload.mjs');
 const supIssuer=env.SUPABASE_URL+'/auth/v1',supClient='99999999-9999-4999-8999-999999999999';
 const route=dual?'/mcp/cimd':'/mcp',resource=dual?audience+'/cimd':audience;
 if(dual){f.policies[0].client_ids.push(supClient);f.policies[0].client_profiles.push({client_id:supClient,client_ref:'client:legacy',logical_agent_ref:'agent:fixture0:legacy'});}
 const sync=()=>writeFileSync(policyFile,JSON.stringify(f.policies));
 sync();
 writeFileSync(preloadFile,`
import {readFileSync} from 'node:fs';
const ids=${JSON.stringify(principalIds)},instances=${JSON.stringify(instanceIds)},bindings=${JSON.stringify(bindings)};
globalThis.fetch=async (input,opts)=>{
 const u=new URL(String(input));
 if(u.href===${JSON.stringify(options.jwksUrl)}||u.href===${JSON.stringify(supIssuer+'/.well-known/jwks.json')})return Response.json({keys:[${JSON.stringify(jwk)}]});
 if(u.origin!=='https://store.fixture.test'||opts.headers.Authorization!=='Bearer fixture-server-only')throw Error('unexpected fixture fetch');
 if(u.pathname==='/rest/v1/instances'){
  const i=ids.findIndex(x=>u.searchParams.get('principal_id')==='eq.'+x);
  return Response.json(i<0?[]:[{id:instances[i],principal_id:ids[i],subject_root_ref:bindings[i].twin_root_ref,subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}]);
 }
 if(u.pathname==='/rest/v1/instance_config'){
  const i=instances.findIndex(x=>u.searchParams.get('instance_id')==='eq.'+x),policies=JSON.parse(readFileSync(${JSON.stringify(policyFile)},'utf8'));
  return Response.json(i<0?[]:[{instance_id:instances[i],key:'mcp_oauth_admission',value:JSON.stringify(policies[i]),version:1,is_secret:true,is_public:false}]);
 }
 throw Error('unexpected fixture store request');
};
`);
 const child=spawn(process.execPath,['--import',preloadFile,'scripts/cogentia-mcp-http.js'],{cwd:root,
  env:{PATH:process.env.PATH,HOME:dir,LANG:'C.UTF-8',...env,...(dual?{COGENTIA_MCP_OAUTH_PROFILE:'supabase',COGENTIA_MCP_OAUTH_ISSUER:supIssuer,COGENTIA_MCP_OAUTH_JWKS_URL:supIssuer+'/.well-known/jwks.json',COGENTIA_MCP_CIMD_ISSUER:issuer}:{}),PORT:String(port),COGENTIA_MCP_HOST:'127.0.0.1',
   COGENTIA_DAEMON_URL:'http://127.0.0.1:1',COGENTIA_BLACKBOARD_STORE:join(dir,'blackboard.json')},stdio:['ignore','pipe','pipe']});
 let diagnostics='';child.stderr.on('data',b=>{diagnostics=(diagnostics+b).slice(-6000)});child.stdout.resume();
 const exit=once(child,'exit'),base='http://127.0.0.1:'+port;
 const call=(raw,name='cogentia_identity',path=route)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(raw?{authorization:'Bearer '+raw}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}}),signal:AbortSignal.timeout(5000)});
 try{
  let meta;
  for(let i=0;i<80;i++){
   if(child.exitCode!==null)throw Error(diagnostics);
   try{const r=await fetch(base+'/.well-known/oauth-protected-resource'+route,{signal:AbortSignal.timeout(500)});if(r.ok){meta=await r.json();break;}}catch{}
   await new Promise(r=>setTimeout(r,100));
  }
  assert.deepEqual(meta,{resource,authorization_servers:[issuer],scopes_supported:['openid','mcp.read'],bearer_methods_supported:['header']});
  let r=await call();assert.equal(r.status,401);assert.match(r.headers.get('www-authenticate'),/scope="openid mcp.read"/);
  assert.ok(r.headers.get('www-authenticate').includes('/.well-known/oauth-protected-resource'+route));
  const routeJwt=(changes={},headerChanges={})=>jwt({aud:[resource,issuer+'/oauth2/userinfo'],...changes},headerChanges);
  const a=routeJwt(),b=routeJwt({client_id:clientB,azp:clientB});
  const old=jwt({iss:supIssuer,aud:audience,sub:principalIds[0],client_id:supClient,session_id:sid,role:'authenticated',is_anonymous:false,scope:'openid'});
  if(dual){
   const oldMeta=await(await fetch(base+'/.well-known/oauth-protected-resource/mcp')).json();
   assert.deepEqual(oldMeta,{resource:audience,authorization_servers:[supIssuer],scopes_supported:['openid'],bearer_methods_supported:['header']});
   let legacy=await call(old,'cogentia_identity','/mcp');assert.equal(legacy.status,200);assert.equal((await legacy.json()).result.structuredContent.data.principal_ref,bindings[0].principal);
   assert.equal((await call(a,'cogentia_identity','/mcp')).status,401);
   assert.equal((await call(old)).status,401);
   assert.equal((await call(jwt())).status,401);
  }else assert.equal((await fetch(base+'/.well-known/oauth-protected-resource/mcp/cimd')).status,404);
  const catalogue=await(await fetch(base+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/list'})})).json();
  assert.deepEqual(catalogue.result.tools.find(t=>t.name==='cogentia_identity').securitySchemes,[{type:'oauth2',scopes:['openid','mcp.read']}]);
  assert.equal(catalogue.result.tools.some(t=>t.name==='cogentia_host_process_run'),false);
  r=await call(a);assert.equal(r.status,200);assert.equal((await r.json()).result.structuredContent.data.principal_ref,bindings[0].principal);
  r=await call(routeJwt({},{typ:'JWT'}));assert.equal(r.status,401);
  f.policies[0].client_ids=f.policies[0].client_ids.filter(id=>id!==clientA);f.policies[0].client_profiles=f.policies[0].client_profiles.filter(p=>p.client_id!==clientA);sync();
  r=await call(a);assert.equal(r.status,401);
  r=await call(b);assert.equal(r.status,200);assert.equal((await r.json()).result.structuredContent.data.grants_authority,false);
  r=await call(routeJwt({sub:users[1]}));assert.equal(r.status,200);assert.equal((await r.json()).result.structuredContent.data.principal_ref,bindings[1].principal);
  if(dual)assert.equal((await call(old,'cogentia_identity','/mcp')).status,200);
 }finally{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');await exit;rmSync(dir,{recursive:true,force:true});}
});
