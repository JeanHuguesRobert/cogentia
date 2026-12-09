import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createMcpCore} from './cogentia-mcp-core.js';
import {resolveOAuthIdentity,resolveVerifiedOAuthContext} from './mcp-oauth-identity.js';
import {verifySupabaseWorkDeliveryToken} from './work-delivery-access.js';

const issuer='https://project.fixture.test/auth/v1';
const audience='https://mcp.fixture.test/mcp';
const subject='11111111-1111-4111-8111-111111111111';
const clientA='22222222-2222-4222-8222-222222222222';
const clientB='33333333-3333-4333-8333-333333333333';
const clientC='66666666-6666-4666-8666-666666666666';
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'ES256',use:'sig'};
const profiles=[
 {client_id:clientA,client_ref:'client:claude',logical_agent_ref:'agent:jhn:claude'},
 {client_id:clientB,client_ref:'client:chatgpt',logical_agent_ref:'agent:jhn:chatgpt'},
 {client_id:clientC,client_ref:'client:mistral',logical_agent_ref:'agent:jhn:mistral'}
];
const bindings=[{issuer,subject,principal:'principal:jhn',twin_root_ref:'twin:jhn',
 client_ids:[clientA,clientB,clientC],client_profiles:profiles}];
const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_OAUTH_PROFILE:'supabase',
 COGENTIA_MCP_OAUTH_ISSUER:issuer,COGENTIA_MCP_OAUTH_RESOURCE:audience,
 COGENTIA_MCP_OAUTH_JWKS_URL:issuer+'/.well-known/jwks.json',
 COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS:JSON.stringify(bindings)};
const options={issuer,audience,jwksUrl:env.COGENTIA_MCP_OAUTH_JWKS_URL,
 fetch:async()=>({ok:true,json:async()=>({keys:[jwk]})})};
const core=createMcpCore(env);
async function proof(changes={}){
 const h=Buffer.from(JSON.stringify({alg:'ES256',kid:jwk.kid})).toString('base64url');
 const p=Buffer.from(JSON.stringify({iss:issuer,aud:audience,sub:subject,
  exp:Math.floor(Date.now()/1000)+600,client_id:clientA,role:'authenticated',
  is_anonymous:false,scope:'openid',...changes})).toString('base64url');
 const s=h+'.'+p;
 return verifySupabaseWorkDeliveryToken(s+'.'+sign('sha256',Buffer.from(s),
  {key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url'),options);
}
const rpc=(method,params={},transport={})=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params},transport);
const identity=async transport=>(await rpc('tools/call',{name:'cogentia_identity',arguments:{}},transport)).result.structuredContent.data;
test('three explicitly bound signed clients resolve one Twin with distinct agent references and no mandate',async()=>{
 for(const profile of profiles){
   const {client_id,client_ref,logical_agent_ref}=profile;
   const a=await proof({client_id});
   const c=await identity({oauthIdentityToken:a,headers:{}});
   assert.deepEqual(c,{authenticated:true,principal_ref:'principal:jhn',authentication:'oauth',
    oauth_client_id:client_id,client_ref,logical_agent_ref,twin_root_ref:'twin:jhn',
    oauth_session_ref:null,installation_ref:null,mandate_ref:null,grants_authority:false});
   const list=(await rpc('tools/list',{}, {oauthIdentityToken:a,headers:{}})).result;
   assert.equal(list._cogentia.allowMutate,false);
   assert.equal(list.tools.some(t=>t.name==='cogentia_host_process_run'),false);
   assert.equal(list.tools.some(t=>t.name==='cogentia_memory_capture'),false);
   assert.deepEqual(list.tools.find(t=>t.name==='cogentia_identity').securitySchemes,
     [{type:'oauth2',scopes:['openid']}]);
   const denied=await rpc('tools/call',{name:'cogentia_host_process_run',arguments:{command:'false'}},{oauthIdentityToken:a,headers:{}});
   assert.equal(denied.result.isError,true);
 }
});
test('anonymous, spoofed headers, copied evidence, unknown clients and subjects remain unbound',async()=>{
 const a=await proof();
 for(const tr of [{},{headers:{'x-cogentia-principal':'principal:jhn'}},
  {oauthIdentityToken:{...a}}, {oauthIdentityToken:await proof({client_id:'44444444-4444-4444-8444-444444444444'})},
  {oauthIdentityToken:await proof({sub:'55555555-5555-4555-8555-555555555555'})}]){
   assert.equal((await identity(tr)).authenticated,false);
 }
 assert.equal(resolveVerifiedOAuthContext(a,JSON.stringify([...bindings,...bindings])),null);
 assert.equal(resolveVerifiedOAuthContext(a,JSON.stringify(bindings),Date.now()+700000),null);
 await assert.rejects(proof({aud:'authenticated'}));
 await assert.rejects(proof({client_id:undefined}));
});
test('OIDC identity is not legacy private-read even if a custom scope appears',async()=>{
 const a=await proof({scope:'openid cogentia.private.read cogentia.mutate'});
 const list=(await rpc('tools/list',{}, {oauthIdentityToken:a,headers:{}})).result;
 assert.equal(list._cogentia.auth,'none');
 assert.equal(list._cogentia.allowMutate,false);
 assert.equal(list.tools.some(t=>t.name==='cogentia_memory_capture'),false);
});

test('legacy allowlist identifies only the OAuth registration, not an installation or agent',async()=>{
 const a=await proof();
 assert.deepEqual(resolveVerifiedOAuthContext(a,JSON.stringify([{issuer,subject,
  principal:'principal:jhn',client_ids:[clientA]}])),{
  authenticated:true,principal_ref:'principal:jhn',authentication:'oauth',
  oauth_client_id:clientA,oauth_session_ref:null,installation_ref:null,mandate_ref:null,grants_authority:false});
});
test('configured profiles fail closed on ambiguity, absence, invalid references, and removal',async()=>{
 const a=await proof();
 const b=bindings[0];
 for(const invalid of [{...b,client_profiles:[profiles[0],profiles[0]]},
  {...b,client_profiles:[profiles[1]]},{...b,client_profiles:null},
  {...b,twin_root_ref:'principal:jhn'},{...b,client_ids:[clientB,clientC]},
  {...b,client_profiles:[{...profiles[0],logical_agent_ref:'principal:jhn'}]}]){
  assert.equal(resolveVerifiedOAuthContext(a,JSON.stringify([invalid])),null);
 }
 const other=await proof({client_id:clientB});
 assert.equal(resolveVerifiedOAuthContext(other,JSON.stringify([{...b,client_ids:[clientB,clientC]}])).logical_agent_ref,'agent:jhn:chatgpt');
});
test('signed subject selects its own Twin, not the agent metadata or a shared client registration',async()=>{
 const otherSubject='77777777-7777-4777-8777-777777777777';
 const otherBinding={issuer,subject:otherSubject,principal:'principal:other',twin_root_ref:'twin:other',
  client_ids:[clientA],client_profiles:[{client_id:clientA,client_ref:'client:claude',logical_agent_ref:'agent:other:claude'}]};
 const a=await proof({sub:otherSubject});
 const c=resolveVerifiedOAuthContext(a,JSON.stringify([...bindings,otherBinding]));
 assert.equal(c.principal_ref,'principal:other');
 assert.equal(c.twin_root_ref,'twin:other');
 assert.equal(c.logical_agent_ref,'agent:other:claude');
 assert.equal(c.grants_authority,false);
 const same=await proof({session_id:'unverified-installation-label'});
 assert.equal(resolveVerifiedOAuthContext(same,JSON.stringify(bindings)).installation_ref,null);
});

test('shared resolver requires verifier provenance, current expiry and declared client admission',async()=>{
 const a=await proof(), json=JSON.stringify(bindings);
 assert.equal(resolveOAuthIdentity(a,json).principal,'principal:jhn');
 assert.equal(resolveOAuthIdentity({...a},json),null);
 assert.equal(resolveOAuthIdentity({verified:true,issuer,subject},json),null);
 assert.equal(resolveOAuthIdentity(a,json,Date.now()+700000),null);
 assert.equal(resolveOAuthIdentity(a,JSON.stringify([{...bindings[0],client_ids:[]}])) ,null);
 assert.equal(resolveOAuthIdentity(a,JSON.stringify([{...bindings[0],client_ids:null}])) ,null);
 const legacy=JSON.stringify([{issuer,subject,principal:'principal:other'}]);
 assert.equal(resolveOAuthIdentity(a,legacy).principal,'principal:other');
 assert.equal(resolveVerifiedOAuthContext(a,legacy),null);
});

test('signed session evidence correlates refresh without equating a session with an installation',async()=>{
 const session_id='88888888-8888-4888-8888-888888888888';
 const json=JSON.stringify(bindings);
 const a=await proof({session_id}), b=await proof({session_id,exp:Math.floor(Date.now()/1000)+1200});
 const first=resolveVerifiedOAuthContext(a,json), refreshed=resolveVerifiedOAuthContext(b,json);
 assert.match(first.oauth_session_ref,/^oauth-session:sha256:[a-f0-9]{64}$/);
 assert.equal(first.oauth_session_ref,refreshed.oauth_session_ref);
 assert.equal(first.installation_ref,null);
 assert.equal(first.grants_authority,false);
 assert.equal(JSON.stringify(first).includes(session_id),false);
 for(const other of [{session_id:'99999999-9999-4999-8999-999999999999'},{session_id,client_id:clientB}]){
   assert.notEqual(resolveVerifiedOAuthContext(await proof(other),json).oauth_session_ref,first.oauth_session_ref);
 }
 for(const invalid of [undefined,'not-a-uuid','a'.repeat(257)])
   assert.equal(resolveVerifiedOAuthContext(await proof({session_id:invalid}),json).oauth_session_ref,null);
 assert.equal(resolveVerifiedOAuthContext({...a},json),null);
});

test('current per-instance admission revokes exactly one signed session without restart',async()=>{
 const {admitSupabaseMcpSession,readAdmittedMcpOAuthContext,ADMISSION_SCHEMA,ADMISSION_KEY}=await import('./mcp-oauth-admission.js');
 const instanceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const sessionA='88888888-8888-4888-8888-888888888888';
 const sessionB='99999999-9999-4999-8999-999999999999';
 const a=await proof({session_id:sessionA}),b=await proof({session_id:sessionB}),c=await proof({session_id:sessionA,client_id:clientB});
 const refreshed=await proof({session_id:sessionA,exp:Math.floor(Date.now()/1000)+1200});
 const policy={schema:ADMISSION_SCHEMA,principal:'principal:jhn',twin_root_ref:'twin:jhn',
  client_ids:[clientA,clientB],client_profiles:profiles.slice(0,2),revoked_session_refs:[]};
 const config={...env,SUPABASE_URL:'https://project.fixture.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only',
  COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'instance_config'};
 let row={instance_id:instanceId,key:ADMISSION_KEY,value:JSON.stringify(policy),version:1,is_secret:true,is_public:false};
 let instances=[{id:instanceId,principal_id:subject,subject_root_ref:'twin:jhn',
  subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}];
 let unavailable=false,calls=0;
 const fetchFn=async(url,options)=>{
   calls++;
   assert.equal(url.origin,'https://project.fixture.test');
   assert.equal(options.redirect,'error');
   assert.equal(options.cache,'no-store');
   assert.equal(options.headers.Authorization,'Bearer fixture-server-only');
   if(unavailable)return {ok:false,status:503};
   if(url.pathname==='/rest/v1/instances'){
     assert.equal(url.searchParams.get('principal_id'),'eq.'+subject);
     return {ok:true,json:async()=>instances};
   }
   assert.equal(url.pathname,'/rest/v1/instance_config');
   assert.equal(url.searchParams.get('instance_id'),'eq.'+instanceId);
   assert.equal(url.searchParams.get('key'),'eq.'+ADMISSION_KEY);
   return {ok:true,json:async()=>row?[row]:[]};
 };
 const admit=t=>admitSupabaseMcpSession(t,{env:config,fetchFn});
 const dyn=createMcpCore(config);
 const identify=async(t,e)=>(await dyn.handleJsonRpc({jsonrpc:'2.0',id:10,method:'tools/call',
   params:{name:'cogentia_identity',arguments:{}}},{headers:{},oauthIdentityToken:t,oauthIdentityAdmission:e})).result.structuredContent.data;
 const aa=await admit(a),bb=await admit(b);
 const ca=await identify(a,aa),cb=await identify(b,bb);
 assert.equal(ca.authenticated,true);
 assert.equal(ca.oauth_admission,'instance_config');
 assert.equal(ca.oauth_admission_version,1);
 assert.notEqual(ca.oauth_session_ref,cb.oauth_session_ref);
 assert.equal((await identify(a,undefined)).authenticated,false);
 assert.equal((await identify(a,{...aa})).authenticated,false);
 assert.equal((await identify(b,aa)).authenticated,false);
 assert.equal(readAdmittedMcpOAuthContext(aa,a,Date.now()+700000),null);
 // Persisted operator policy v2; no process restart or new bearer required.
 policy.revoked_session_refs.push(ca.oauth_session_ref);
 row={...row,value:JSON.stringify(policy),version:2};
 for(const t of [a,refreshed]){
   const denied=await admit(t);
   assert.equal(denied.reason,'oauth_session_revoked');
   assert.equal((await identify(t,denied)).authenticated,false);
 }
 assert.equal((await identify(b,await admit(b))).oauth_admission_version,2);
 assert.equal((await identify(c,await admit(c))).authenticated,true);
 policy.client_ids=[clientA];policy.client_profiles=profiles.slice(0,1);
 row={...row,value:JSON.stringify(policy),version:3};
 assert.equal((await admit(c)).reason,'oauth_client_not_admitted');
 assert.equal((await identify(b,await admit(b))).authenticated,true);
 const validRow=row;
 for(const invalid of [{...row,is_secret:false},{...row,is_public:true},{...row,version:null},
   {...row,value:'{}'},{...row,instance_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},null]){
   row=invalid;assert.equal((await admit(b)).ok,false);
 }
 row=validRow;unavailable=true;
 assert.equal((await admit(b)).reason,'oauth_admission_unavailable');
 unavailable=false;instances=[...instances,...instances];
 assert.equal((await admit(b)).reason,'oauth_personal_twin_not_unique');
 instances=[{...instances[0],principal_id:'77777777-7777-4777-8777-777777777777'}];
 assert.equal((await admit(b)).reason,'oauth_personal_twin_invalid');
 const before=calls;
 assert.equal((await admit({...b})).ok,false);
 assert.equal((await admit(await proof({session_id:undefined}))).ok,false);
 assert.equal(calls,before);
 assert.equal((await admitSupabaseMcpSession(b,{env:{...config,SUPABASE_URL:'https://other.example'},fetchFn})).ok,false);
 assert.equal(calls,before);
});
