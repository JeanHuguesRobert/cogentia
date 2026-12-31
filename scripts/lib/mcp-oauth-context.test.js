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
 const {admitSupabaseMcpSession,readAdmittedMcpOAuthContext,readMcpEventSubscriptionEvidence,revalidateMcpEventSubscription,ADMISSION_SCHEMA,ADMISSION_KEY}=await import('./mcp-oauth-admission.js');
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
 const ea=readMcpEventSubscriptionEvidence(aa,a),eb=readMcpEventSubscriptionEvidence(bb,b);
 assert.ok(ea&&eb);
 const revalidate=e=>revalidateMcpEventSubscription(e,{env:config,fetchFn});
 assert.equal(await revalidate(ea),true);
 assert.equal(await revalidate({...ea,principal_ref:"principal:other"}),false);
 assert.equal(readMcpEventSubscriptionEvidence({...aa},a),null);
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
 assert.equal(await revalidate(ea),false);
 assert.equal(await revalidate(eb),true);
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
 assert.equal(await revalidate(eb),false);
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

test('native OAuth returns only its commissioned COP result with authenticated transport evidence',async()=>{
 const {admitSupabaseMcpSession,readAdmittedMcpOAuthContext,ADMISSION_SCHEMA,ADMISSION_KEY}=await import('./mcp-oauth-admission.js');
 const {createCanonicalOAuthMcpResultHost}=await import('./cogentia-mcp-oauth-result-host.js');
 const {createSqliteCopEventStore}=await import('../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js');
 const {recordMandateControl}=await import('../../../inseme/packages/cop-core/src/governed-act.js');
 const {createEventSourcedExecutionBudgetLedger}=await import('../../../inseme/packages/cop-core/src/execution-budget.js');
 const {EventStorePacketClaimCoordinator}=await import('../../../inseme/packages/cop-kernel/src/packetCoordination.js');
 const {hashPayload}=await import('../../../inseme/packages/cop-core/src/cop-event-envelope.js');
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const folder=mkdtempSync(join(tmpdir(),'oauth-review-receipt-'));
 const file=join(folder,'cop.sqlite');
 let store=createSqliteCopEventStore(file);
 try{
 const config={...env,SUPABASE_URL:'https://project.fixture.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only',
  COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'instance_config'};
 const instanceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const session_id='88888888-8888-4888-8888-888888888888';
 const a=await proof({session_id}),b=await proof({session_id,client_id:clientB}),
  other=await proof({session_id:'99999999-9999-4999-8999-999999999999'}),
  m=await proof({session_id,client_id:clientC});
 const policy={schema:ADMISSION_SCHEMA,principal:'principal:jhn',twin_root_ref:'twin:jhn',
  client_ids:[clientA,clientB,clientC],client_profiles:profiles,revoked_session_refs:[]};
 const fetchFn=async url=>({ok:true,json:async()=>url.pathname.endsWith('/instances')?
  [{id:instanceId,principal_id:subject,subject_root_ref:'twin:jhn',subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}]:
  [{instance_id:instanceId,key:ADMISSION_KEY,value:JSON.stringify(policy),version:1,is_secret:true,is_public:false}]});
 const admission=t=>admitSupabaseMcpSession(t,{env:config,fetchFn});
 const aa=await admission(a),bb=await admission(b),oo=await admission(other),mm=await admission(m);
 const identity=readAdmittedMcpOAuthContext(aa,a);
 const actor=identity.logical_agent_ref,principal=identity.principal_ref;
 const capability='cogentia.continuation.result.submit';
 const parentRef='mandate:jhn:john-root',mandateRef='mandate:jhn:reviewer-fixture',budgetId='budget:fixture:reviewer';
 const limits={max_steps:2};
 const now=Date.now();
 const {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint}=await import('./john-root-mandate.js');
 const {issueVerifiedJohnRoot}=await import('./john-root-issuance.js');
 const {createOfflineJohnIssuerVerifier}=await import('./john-offline-issuer-verifier.js');
 const {prepareJohnChildMandate,prepareJohnIssuerBinding,createJohnChildIssuer,createJohnDelegatedIssuerVerifier,ISSUER_BINDING_PROOF}=await import('./john-child-mandate.js');
 const signer=generateKeyPairSync('ed25519'),pem=signer.publicKey.export({type:'spki',format:'pem'});
 const root={kind:ROOT_MANDATE_KIND,mandate_id:parentRef,version:'v1',principal_ref:principal,logical_agent_ref:'agent:jhn',
  valid_from:new Date(now-60000).toISOString(),valid_until:new Date(now+3600000).toISOString(),
  scope:{allowed_actions:[capability],forbidden_actions:[...RESERVED_ACTIONS]},max_delegation_depth:1,budget_limits:{max_steps:3}};
 const signProposal=p=>sign(null,canonicalProposalBytes(p),signer.privateKey).toString('base64');
 assert.equal(issueVerifiedJohnRoot({store,proposal:root,trustedPublicKeyPem:pem,now:new Date(now),
  approval:{kind:'cogentia.principal-signature/v1',principal_ref:principal,payload_hash:proposalHash(root),
   key_fingerprint:publicKeyFingerprint(pem),signature_base64:signProposal(root)}}).ok,true);
 const rootVerifier=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem});
 const johnKey=generateKeyPairSync('ed25519');
 const binding=prepareJohnIssuerBinding({store,verifyIssuer:rootVerifier,
  public_key_pem:johnKey.publicKey.export({type:'spki',format:'pem'}),
  valid_from:root.valid_from,valid_until:root.valid_until});
 assert.equal(binding.ok,true,JSON.stringify(binding));
 const issue=createJohnChildIssuer({store,verifyIssuer:rootVerifier,trustedPublicKeyPem:pem,
  binding:binding.binding,bindingProof:{kind:ISSUER_BINDING_PROOF,proposal_hash:binding.proposal_hash,
  issuer_fingerprint:publicKeyFingerprint(pem),signature_scheme:'ed25519',signature_base64:signProposal(binding.binding)},
  signChild:async bytes=>sign(null,bytes,johnKey.privateKey)});

 const child=prepareJohnChildMandate({store,verifyIssuer:rootVerifier,mandate_id:mandateRef,logical_agent_ref:actor,
  capabilities:[capability],max_steps:2,valid_from:root.valid_from,valid_until:root.valid_until,enrollment:{profile_ref:'profile:conversational-agent'}});
 assert.equal(child.ok,true,JSON.stringify(child));
 assert.equal((await issue(child.proposal)).ok,true);
 const mistralIdentity=readAdmittedMcpOAuthContext(mm,m);
 const mistralMandate='mandate:jhn:mistral-reviewer-fixture',mistralBudget='budget:fixture:mistral';
 const mchild=prepareJohnChildMandate({store,verifyIssuer:rootVerifier,mandate_id:mistralMandate,
  logical_agent_ref:mistralIdentity.logical_agent_ref,capabilities:[capability],max_steps:1,
  valid_from:root.valid_from,valid_until:root.valid_until,enrollment:{profile_ref:'profile:conversational-agent'}});
 assert.equal(mchild.ok,true,JSON.stringify(mchild));
 assert.equal((await issue(mchild.proposal)).ok,true);
 const delegatedVerifier=createJohnDelegatedIssuerVerifier({verifyIssuer:rootVerifier,trustedPublicKeyPem:pem});
 let permit=true,issuerOK=true,reads=0,denyAtRead=Infinity;
 const verifyIssuer=args=>issuerOK?delegatedVerifier(args):{verified:false};
 const {reserveEventSourcedDelegatedBudget}=await import('../../../inseme/packages/cop-core/src/delegated-budget.js');
 const parentLedger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+parentRef,require_authority_grant:true});
 const allocated=reserveEventSourcedDelegatedBudget({store,parent_ledger:parentLedger,child_budget_id:budgetId,
  child_mandate_ref:mandateRef,principal_ref:principal,allocation:limits,idempotency_key:'review-fixture'});
 assert.equal(allocated.ok,true,JSON.stringify(allocated));
 const ledger=allocated.child_ledger;
 const coordinator=new EventStorePacketClaimCoordinator({store});
 const {createOAuthCpsAssignmentPreparer,oauthCpsAssignmentId,oauthCpsReservationKey}=await import('./oauth-cps-assignment.js');
 const prepare=createOAuthCpsAssignmentPreparer({store,verifyIssuer,
  channelPermission:({provider,channel})=>permit&&['claude','mistral'].includes(provider)&&channel==='mcp',
  freshAdmission:admission});
 const {createOAuthCpsOfferHost}=await import('./oauth-cps-offer.js');
 const {prepareOAuthCpsWake}=await import('./oauth-cps-wake.js');
 const offers=createOAuthCpsOfferHost({store,verifyIssuer,
  channelPermission:({provider,channel})=>permit&&['claude','mistral'].includes(provider)&&channel==='mcp',
  freshAdmission:admission});
 const pickupCore=createMcpCore(config,{mcpOAuthContinuationResultHost:()=>null,mcpOAuthCpsOfferPickup:offers.pickup});
 const pickup=async(id,token,admitted,accept_assignment=true)=>(await pickupCore.handleJsonRpc({
  jsonrpc:'2.0',id:11,method:'tools/call',params:{name:'cogentia_continuation_inspect',arguments:{id,accept_assignment}}
 },{headers:{},oauthIdentityToken:token,oauthIdentityAdmission:admitted})).result.structuredContent.data;
 const offerFor=(request,reviewer,nonce,expiry=new Date(Date.now()+30000).toISOString())=>
  offers.register({request,reviewer,wake_nonce:nonce,expires_at:expiry});
 const {randomBytes}=await import('node:crypto');
 const history=id=>store.listTopic('continuation:'+id).filter(e=>e.payload?.profile!=='cogentia.oauth-cps-offer/v1');
 async function commission(label){
  const assignment_ref='review:'+label;
  const id=oauthCpsAssignmentId({provider:'claude',assignment_ref});
  const reserved=ledger.reserve({idempotency_key:oauthCpsReservationKey(id),
   expected_version:ledger.snapshot().version,demand:{max_steps:1}});
  assert.equal(reserved.ok,true,JSON.stringify(reserved));
  const packet='packet:'+id,claim=await coordinator.tryClaim({packetRef:packet,handlerRef:actor,ttlMs:60000});
  assert.equal(claim.ok,true);
  const request={provider:'claude',assignment_ref,scope_sha256:hashPayload({revision:'fixture'}).slice(7),
   question:'Review the immutable fixture revision',mandate_ref:mandateRef,version_pin:'v1',
   budget_id:budgetId,budget_reservation_id:reserved.reservation.reservation_id};
  const run=(r=request,token=a,admitted=aa)=>prepare({token,admission:admitted,env:config,request:r});
  assert.equal((await run(request,a,{...aa})).error,'oauth_assignment_identity_required');
  assert.equal((await run(request,b,bb)).error,'oauth_assignment_provider_mismatch');
  assert.equal((await run({...request,budget_reservation_id:'reservation:missing'})).error,'oauth_assignment_reservation_not_bound');
  permit=false;assert.equal((await run()).error,'oauth_assignment_authority_unavailable');permit=true;
  issuerOK=false;assert.equal((await run()).error,'oauth_assignment_authority_unavailable');issuerOK=true;
  policy.revoked_session_refs=[identity.oauth_session_ref];
  assert.equal((await run()).error,'oauth_assignment_admission_changed');policy.revoked_session_refs=[];
  assert.equal(history(id).length,0);
  const nonce=randomBytes(32).toString('hex'),expiry=new Date(Date.now()+30000).toISOString();
  assert.equal(offerFor(request,identity,nonce,new Date(Date.now()-1000).toISOString()).ok,false);
  permit=false;assert.equal(offerFor(request,identity,nonce,expiry).ok,false);permit=true;
  const offered=offerFor(request,identity,nonce,expiry);
  assert.equal(offered.ok,true,JSON.stringify(offered));
  assert.equal(offered.status,'offered_not_dispatched');
  const wake=prepareOAuthCpsWake(offered);
  assert.equal(wake.ok,true);
  assert.equal(wake.entry_url,'https://claude.ai/');
  assert.equal(wake.execution,false);
  assert.equal(wake.prompt.includes(request.question),false);
  assert.equal(wake.prompt.includes(request.mandate_ref),false);
  assert.deepEqual(JSON.parse(wake.prompt.split('\n').find(line=>line.startsWith('{'))),
   {id:offered.offer_ref,accept_assignment:true});
  assert.equal(prepareOAuthCpsWake({...offered,duplicate:true}).ok,false);
  assert.equal(prepareOAuthCpsWake({...offered,provider:'unknown'}).ok,false);
  assert.equal(prepareOAuthCpsWake({...offered,continuation_id:'ctn_wrong'}).ok,false);
  assert.equal(offerFor(request,identity,nonce,expiry).duplicate,true);
  assert.equal(offerFor({...request,question:'changed'},identity,nonce,expiry).ok,false);
  assert.equal(history(id).length,0);
  assert.equal(JSON.stringify(store.listTopic('continuation:'+id)).includes(nonce),false);
  for(const [target,token,admitted,accept] of [[offered.offer_ref,undefined,undefined,true],
    [offered.offer_ref,b,bb,true],[offered.offer_ref,m,mm,true],
    [offered.offer_ref,a,{...aa},true],[offered.offer_ref,a,aa,false],
    [offered.offer_ref.slice(0,-64)+'0'.repeat(64),a,aa,true]]){
   const denied=await pickup(target,token,admitted,accept);
   assert.equal(denied.ok,false,JSON.stringify(denied));
   assert.equal(denied.question,undefined);assert.equal(denied.submission,undefined);
  }
  policy.revoked_session_refs=[identity.oauth_session_ref];
  assert.equal((await pickup(offered.offer_ref,a,aa)).ok,false);
  policy.revoked_session_refs=[];
  assert.equal(history(id).length,0);
  const result=await pickup(offered.offer_ref,a,aa);
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.question,request.question);assert.equal(result.scope_sha256,request.scope_sha256);
  const samePickup=await pickup(offered.offer_ref,a,aa);
  assert.equal(samePickup.duplicate,true);
  assert.deepEqual(samePickup.submission,result.submission);
  assert.equal((await pickup(offered.offer_ref,other,oo)).ok,false);
  assert.equal(result.status,'assigned_not_dispatched');
  assert.equal(result.duplicate,false);
  const replay=await run();
  assert.equal(replay.duplicate,true);
  assert.equal(replay.status,'assignment_already_declared');
  assert.deepEqual(replay.submission,result.submission);
  assert.equal((await run({...request,question:'Different task'})).error,'oauth_assignment_declaration_conflict');
  assert.equal((await run({...request,scope_sha256:'a'.repeat(64)})).error,'oauth_assignment_declaration_conflict');
  assert.equal((await run(request,other,oo)).error,'oauth_assignment_declaration_conflict');
  assert.equal(history(id).length,1);
  return {...result.submission,step_result:{...result.submission.step_result,result:{answer:'Independent observation'}}};
 }
 const sub=await commission('ctn_review_fixture');
 const mAllocated=reserveEventSourcedDelegatedBudget({store,parent_ledger:parentLedger,
  child_budget_id:mistralBudget,child_mandate_ref:mistralMandate,principal_ref:principal,
  allocation:{max_steps:1},idempotency_key:'review-mistral-fixture'});
 assert.equal(mAllocated.ok,true);
 const mRequest={provider:'mistral',assignment_ref:'review:ctn_review_fixture',
  scope_sha256:hashPayload({revision:'fixture'}).slice(7),question:'Review the immutable fixture revision',
  mandate_ref:mistralMandate,version_pin:'v1',budget_id:mistralBudget};
 const mid=oauthCpsAssignmentId(mRequest);
 assert.notEqual(mid,sub.continuation_id);
 const mr=mAllocated.child_ledger.reserve({idempotency_key:oauthCpsReservationKey(mid),
  expected_version:mAllocated.child_ledger.snapshot().version,demand:{max_steps:1}});
 assert.equal(mr.ok,true);
 mRequest.budget_reservation_id=mr.reservation.reservation_id;
 const mPrepare=(request=mRequest,token=m,admitted=mm)=>prepare({token,admission:admitted,env:config,request});
 assert.equal((await mPrepare()).error,'oauth_assignment_claim_unavailable');
 assert.equal((await coordinator.tryClaim({packetRef:'packet:'+mid,handlerRef:mistralIdentity.logical_agent_ref,ttlMs:60000})).ok,true);
 assert.equal((await mPrepare({...mRequest,mandate_ref:mandateRef})).error,'oauth_assignment_authority_unavailable');
 const mOffer=offerFor(mRequest,mistralIdentity,randomBytes(32).toString('hex'));
 assert.equal(mOffer.ok,true,JSON.stringify(mOffer));
 const mWake=prepareOAuthCpsWake(mOffer);
 assert.equal(mWake.ok,true);
 assert.equal(mWake.entry_url,'https://chat.mistral.ai/');
 assert.equal(mWake.execution,false);
 assert.equal(mWake.prompt.includes(mRequest.question),false);
 assert.equal((await pickup(mOffer.offer_ref,a,aa)).ok,false);
 const mAssigned=await pickup(mOffer.offer_ref,m,mm);
 assert.equal(mAssigned.ok,true,JSON.stringify(mAssigned));
 const mSub={...mAssigned.submission,step_result:{...mAssigned.submission.step_result,result:{answer:'Independent Mistral fixture observation'}}};
 const storedM=history(mid)[0].payload.continuation;
 const storedC=history(sub.continuation_id)[0].payload.continuation;
 assert.equal(storedM.state.oauth_result_assignment.scope_sha256,storedC.state.oauth_result_assignment.scope_sha256);
 assert.equal(storedM.state.question,storedC.state.question);
 assert.notEqual(storedM.state.oauth_result_assignment.logical_agent_ref,storedC.state.oauth_result_assignment.logical_agent_ref);

 const factory=()=>createCanonicalOAuthMcpResultHost({store,verifyIssuer,
  channelPermission:({provider,channel})=>permit&&['claude','mistral'].includes(provider)&&channel==='mcp',
  freshAdmission:async t=>{
   if(++reads===denyAtRead){policy.revoked_session_refs=[identity.oauth_session_ref];}
   return admission(t);
  }});
 let dyn=createMcpCore(config,{mcpOAuthContinuationResultHost:factory()});
 const tool='cogentia_continuation_result_submit';
 const rpc=(method,params,token=a,admitted=aa)=>dyn.handleJsonRpc({jsonrpc:'2.0',id:10,method,params},
  {headers:{},oauthIdentityToken:token,oauthIdentityAdmission:admitted});
 const submit=async(s=sub,token=a,admitted=aa)=>{
  const result=(await rpc('tools/call',{name:tool,arguments:s},token,admitted)).result;
  return result.structuredContent.data;
 };
 const list=(await rpc('tools/list',{})).result;
 assert.equal(list._cogentia.allowMutate,false);
 assert.deepEqual(list.tools.find(t=>t.name===tool).securitySchemes,[{type:'oauth2',scopes:['openid']}]);
 const optionalCore=createMcpCore(config,{mcpOAuthContinuationResultHost:factory(),mcpOAuthCpsOfferPickup:()=>{throw Error('catalogue must not accept an offer');}});
 const optionalList=(await optionalCore.handleJsonRpc({jsonrpc:'2.0',id:10,method:'tools/list',params:{}},{headers:{}})).result.tools;
 const inspect=optionalList.find(t=>t.name==='cogentia_continuation_inspect');
 assert.deepEqual(inspect.securitySchemes,[{type:'noauth'},{type:'oauth2',scopes:['openid']}]);
 assert.deepEqual(inspect._meta.securitySchemes,inspect.securitySchemes);
 for(const name of ['cogentia_host_process_run','cogentia_memory_capture','cogentia_continuation_resolve'])
  assert.equal(list.tools.some(t=>t.name===name),false);
 await assert.rejects(dyn.callTool('cogentia_host_process_run',{}, {oauthIdentityToken:a,oauthIdentityAdmission:aa}),/tier_forbidden/);
 await assert.rejects(dyn.callTool(tool,sub,{oauthIdentityToken:a,oauthIdentityAdmission:{...aa}}),/tier_forbidden/);
 assert.equal((await submit(sub,b,bb)).reason,'unauthenticated_actor');
 assert.equal((await submit(sub,m,mm)).reason,'unauthenticated_actor');
 assert.equal((await submit(mSub,a,aa)).reason,'unauthenticated_actor');
 const mReceipt=await submit(mSub,m,mm);
 assert.equal(mReceipt.ok,true,JSON.stringify(mReceipt));
 assert.equal(history(mid)[1].actor_ref,mistralIdentity.logical_agent_ref);
 assert.equal((await mPrepare()).error,'oauth_assignment_already_has_result_or_terminal_event');
 assert.equal((await pickup(mOffer.offer_ref,m,mm)).ok,false);

 assert.equal((await submit(sub,other,oo)).reason,'unauthenticated_actor');
 for(const bad of [{...sub,idempotency_key:'other-key'},{...sub,continuation_version:'2'},
    {...sub,execution_binding_ref:'other'},{...sub,step_result:{...sub.step_result,challenge:'other'}}])
  assert.equal((await submit(bad)).reason,'unauthenticated_actor');
 permit=false;assert.equal((await submit()).reason,'channel_not_permitted');permit=true;
 issuerOK=false;assert.equal((await submit()).reason,'mandate_not_valid');issuerOK=true;
 assert.equal(history(sub.continuation_id).length,1);
 // Remote admission changes between preflight and append. No write.
 denyAtRead=reads+2;
 assert.equal((await submit()).reason,'result_authority_changed');
 assert.equal(history(sub.continuation_id).length,1);
 policy.revoked_session_refs=[];denyAtRead=Infinity; // fixture reset only
 const first=await submit();
 assert.equal(first.ok,true,JSON.stringify(first));
 assert.equal(first.candidate_status,'observed');
 assert.equal(first.continuation_status,'not_yet_resolved');
 const observed=history(sub.continuation_id)[1];
 assert.equal(observed.actor_ref,actor);
 assert.equal(observed.mandate_ref,mandateRef);
 assert.equal(observed.payload.authenticated_transport.oauth_session_ref,identity.oauth_session_ref);
 assert.equal(observed.payload.authenticated_transport.oauth_admission_version,1);
 assert.equal(observed.payload.authenticated_transport.assignment_ref,'review:ctn_review_fixture');
 assert.equal(JSON.stringify(observed).includes(session_id),false);
 assert.equal(JSON.stringify(observed).includes('fixture-server-only'),false);
 assert.equal(observed.meta.producer_verification,'not_inferred');
 // A second assigned attempt loses its parent authorization just before
 // the receipt transaction starts; the in-transaction guard must refuse.
 const second=await commission('ctn_review_race');
 const tx=store.transaction.bind(store);
 let revokeBeforeAppend=true;
 store.transaction=fn=>{
  if(revokeBeforeAppend){revokeBeforeAppend=false;
   assert.equal(recordMandateControl(store,{principal_ref:principal,mandate_ref:parentRef,action:'revoke'}).ok,true);}
  return tx(fn);
 };
 assert.equal((await submit(second)).reason,'result_authority_changed');
 assert.equal(history(second.continuation_id).length,1);
 store.transaction=tx;
 // Durable replay survives process/store reopen and mandate expiry, but
 // never identity or session revocation and never an edited result.
 store.close();store=createSqliteCopEventStore(file);
 dyn=createMcpCore(config,{mcpOAuthContinuationResultHost:factory()});
 const replay=await submit();
 assert.equal(replay.duplicate,true);
 assert.equal(replay.receipt_ref,first.receipt_ref);
 assert.equal((await submit({...sub,step_result:{...sub.step_result,result:{answer:'Different'}}})).reason,'idempotency_conflict');
 policy.revoked_session_refs=[identity.oauth_session_ref];
 assert.equal((await submit()).reason,'unauthenticated_actor');
 assert.equal(history(sub.continuation_id).length,2);
 }finally{store.close();rmSync(folder,{recursive:true,force:true});}
});

test('MCP Events Core is opt-in and requires real current OAuth admission',async()=>{
 const {admitSupabaseMcpSession,ADMISSION_SCHEMA,ADMISSION_KEY}=await import('./mcp-oauth-admission.js');
 const config={...env,SUPABASE_URL:'https://project.fixture.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only',COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'instance_config'};
 const token=await proof({client_id:clientB,session_id:'88888888-8888-4888-8888-888888888888'});
 const instanceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const policy={schema:ADMISSION_SCHEMA,principal:'principal:jhn',twin_root_ref:'twin:jhn',client_ids:[clientA,clientB,clientC],client_profiles:profiles,revoked_session_refs:[]};
 const fetchFn=async url=>({ok:true,json:async()=>url.pathname.endsWith('/instances')?
  [{id:instanceId,principal_id:subject,subject_root_ref:'twin:jhn',subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}]:
  [{instance_id:instanceId,key:ADMISSION_KEY,value:JSON.stringify(policy),version:1,is_secret:true,is_public:false}]});
 const admitted=await admitSupabaseMcpSession(token,{env:config,fetchFn});assert.equal(admitted.ok,true);
 const request=(c,method,params={},transport={})=>c.handleJsonRpc({jsonrpc:'2.0',id:1,method,params},transport);
 const disabled=createMcpCore(config);assert.equal((await request(disabled,'initialize')).result.capabilities.events,undefined);
 assert.equal((await request(disabled,'events/list')).error.code,-32601);
 let calls=0;
 const adapter={ready:true,openAiDraft:true,handle:async({identity})=>{calls++;assert.equal(identity.client_ref,'client:chatgpt');return {result:{events:[]}}}};
 const c=createMcpCore(config,{mcpEventsAdapter:adapter});
 assert.deepEqual((await request(c,'initialize')).result.capabilities.events,{});
 assert.deepEqual((await request(c,'server/discover')).result.capabilities.extensions['io.modelcontextprotocol/events'],{});
 assert.equal((await request(c,'events/list',{_meta:{principal_ref:'principal:jhn'}})).error.code,-32001);
 assert.equal((await request(c,'events/list',{}, {oauthIdentityToken:token,oauthIdentityAdmission:{...admitted}})).error.code,-32001);
 const t={oauthIdentityToken:token,oauthIdentityAdmission:admitted};
 assert.deepEqual((await request(c,'events/list',{},t)).result.events,[]);
 const modern={_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/events':{}}}}};
 assert.equal((await request(c,'events/list',modern,t)).result.resultType,'complete');
 assert.equal(calls,2);
});

test('P0 SDK webhook probe through existing Core: signed OAuth, both dialects, retry, durable subscription and revocation',
 {skip:!process.env.COGENTIA_MCP_EVENTS_SDK_ROOT},async()=>{
 const {createRequire}=await import('node:module');
 const {join}=await import('node:path');
 const require=createRequire(join(process.env.COGENTIA_MCP_EVENTS_SDK_ROOT,'package.json'));
 const {McpServer,createMcpHandler}=require('@modelcontextprotocol/server');
 const {EventsExtension}=require('@modelcontextprotocol/server/ext/events');
 const {generateWebhookSecret,verifyWebhookRequest}=require('@modelcontextprotocol/client/ext/events');
 const {Webhook}=require('standardwebhooks');const z=require('zod/v4');
 const {createMcpEventsProbe,PROBE_EVENT}=await import('./mcp-events-probe.mjs');
 const {admitSupabaseMcpSession,readAdmittedMcpOAuthContext,ADMISSION_SCHEMA,ADMISSION_KEY}=await import('./mcp-oauth-admission.js');
 const {DatabaseSync}=await import('node:sqlite');const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');
 const dir=mkdtempSync(join(tmpdir(),'mcp-events-probe-store-'));let db=new DatabaseSync(join(dir,'subscriptions.sqlite'));
 db.exec('CREATE TABLE subscriptions(id TEXT PRIMARY KEY, name TEXT NOT NULL, record TEXT NOT NULL)');
 const store={get:async id=>{const row=db.prepare('SELECT record FROM subscriptions WHERE id=?').get(id);return row?JSON.parse(row.record):undefined},
 put:async r=>{db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)').run(r.id,r.name,JSON.stringify(r))},
 delete:async id=>db.prepare('DELETE FROM subscriptions WHERE id=?').run(id).changes>0,
 async *listByName(name){for(const row of db.prepare('SELECT record FROM subscriptions WHERE name=?').all(name))yield JSON.parse(row.record)}};
 const config={...env,SUPABASE_URL:'https://project.fixture.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only',COGENTIA_MCP_OAUTH_ADMISSION_SOURCE:'instance_config'};
 const instanceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';const policy={schema:ADMISSION_SCHEMA,principal:'principal:jhn',twin_root_ref:'twin:jhn',client_ids:[clientA,clientB,clientC],client_profiles:profiles,revoked_session_refs:[]};
 const fetchFn=async url=>({ok:true,json:async()=>url.pathname.endsWith('/instances')?
  [{id:instanceId,principal_id:subject,subject_root_ref:'twin:jhn',subject_kind:'living_person',deployment_kind:'personal',status:'autonomous'}]:
  [{instance_id:instanceId,key:ADMISSION_KEY,value:JSON.stringify(policy),version:1,is_secret:true,is_public:false}]});
 const tokenB=await proof({client_id:clientB,session_id:'88888888-8888-4888-8888-888888888888'});
 const tokenA=await proof({client_id:clientA,session_id:'99999999-9999-4999-8999-999999999999'});
 const admissionB=await admitSupabaseMcpSession(tokenB,{env:config,fetchFn}),admissionA=await admitSupabaseMcpSession(tokenA,{env:config,fetchFn});
 const identityB=readAdmittedMcpOAuthContext(admissionB,tokenB),identityA=readAdmittedMcpOAuthContext(admissionA,tokenA);
 const tB={oauthIdentityToken:tokenB,oauthIdentityAdmission:admissionB},tA={oauthIdentityToken:tokenA,oauthIdentityAdmission:admissionA};
 const secrets=new Map(),received=[];let verification=0,transient=true,revoked=false;
 const secretB=generateWebhookSecret(),secretA=generateWebhookSecret();
 const params=(suffix,secret)=>({name:PROBE_EVENT,arguments:{},delivery:{mode:'webhook',url:'https://receiver.example.com/'+suffix,secret}});
 const pB=params('chatgpt',secretB),pA=params('claude',secretA);
 const send=async r=>{const secret=r.url===pB.delivery.url?secretB:secretA;const v=await verifyWebhookRequest(new Request(r.url,{method:'POST',headers:r.headers,body:r.body}),{pending:()=>[secret],forSubscription:id=>secrets.get(id)});
  if(v.kind==='verification'){verification++;return {status:v.response.status,body:await v.response.text()};}
  if(v.kind==='rejected')return {status:v.response.status,body:await v.response.text()};
  received.push({url:r.url,webhookId:v.webhookId,body:JSON.parse(r.body)});
  if(r.url===pB.delivery.url&&transient){transient=false;return {status:503,body:''};}return {status:200,body:''};};
 const create=()=>createMcpEventsProbe({sdk:{McpServer,createMcpHandler,EventsExtension,Webhook,z},webhookStore:store,webhookSender:send,ownerActive:async owner=>!revoked||!owner.includes(clientB)});
 let adapter=create(),c=createMcpCore(config,{mcpEventsAdapter:adapter});
 const modern={_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/events':{}}}}};
 const req=(method,params={},transport=tB)=>c.handleJsonRpc({jsonrpc:'2.0',id:1,method,params},transport);
 try{
  const list=await req('events/list');assert.deepEqual(list.result.events[0].delivery,['webhook']);
  const subB=await req('events/subscribe',pB);assert.ok(subB.result?.id,JSON.stringify(subB.error));secrets.set(subB.result.id,[secretB]);
  const subA=await req('events/subscribe',{...pA,...modern},tA);assert.ok(subA.result?.id,JSON.stringify(subA.error));secrets.set(subA.result.id,[secretA]);assert.notEqual(subA.result.id,subB.result.id);assert.equal(verification,2);
  const refresh=await req('events/subscribe',pB);assert.equal(refresh.result.id,subB.result.id);
  assert.equal((await store.get(subB.result.id)).secret,secretB);
  await adapter.close();db.close();db=new DatabaseSync(join(dir,'subscriptions.sqlite'));adapter=create();c=createMcpCore(config,{mcpEventsAdapter:adapter});
  const e=await adapter.emit({identity:identityB,probeId:'probe-chatgpt'});
  assert.equal(received.length,2);assert.ok(received.every(x=>x.url===pB.delivery.url&&x.body.probe_id===undefined&&x.body.data.probe_id==='probe-chatgpt'&&x.webhookId===e.eventId&&x.body.eventId===e.eventId));
  const standard=await adapter.emit({identity:identityA,probeId:'probe-standard'});
  assert.equal(received.length,3);assert.equal(received[2].body.eventId,standard.eventId);assert.notEqual(received[2].webhookId,standard.eventId);
  // Another client cannot unsubscribe B's subscription.
  await req('events/unsubscribe',{name:PROBE_EVENT,arguments:{},delivery:{url:pB.delivery.url},...modern},tA);assert.ok(await store.get(subB.result.id));
  const stop=await req('events/unsubscribe',{name:PROBE_EVENT,arguments:{},delivery:{mode:'webhook',url:pB.delivery.url}});assert.ok(stop.result,JSON.stringify(stop.error));assert.equal(await store.get(subB.result.id),undefined);
  await adapter.emit({identity:identityB});assert.equal(received.length,3);
  await req('events/subscribe',pB);revoked=true;assert.equal((await req('events/list')).error.code,-32001);await assert.rejects(adapter.emit({identity:identityB}),/not_admitted/);
 }finally{await adapter.close();db.close();rmSync(dir,{recursive:true,force:true});}
});

// The OpenAI tool-level OAuth compatibility mirror must preserve the same
// policy as the canonical descriptor, without advertising new capabilities.
test('OAuth discovery mirrors securitySchemes without changing admission',async()=>{
 const list=(await rpc('tools/list',{}, {headers:{}})).result;
 const tool=list.tools.find(t=>t.name==='cogentia_identity');
 assert.deepEqual(tool.securitySchemes,[{type:'oauth2',scopes:['openid']}]);
 assert.deepEqual(tool._meta.securitySchemes,tool.securitySchemes);
 for(const t of list.tools.filter(t=>t.name!=='cogentia_identity')){assert.deepEqual(t.securitySchemes,[{type:'noauth'}],t.name);assert.deepEqual(t._meta.securitySchemes,t.securitySchemes);}
 assert.equal(list.tools.some(t=>t.name==='cogentia_host_process_run'),false);
 assert.equal((await identity({headers:{}})).grants_authority,false);
 const legacy=createMcpCore({...env,COGENTIA_MCP_OAUTH_PROFILE:'legacy'});
 const legacyList=(await legacy.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/list',params:{}},{headers:{}})).result;
 for(const t of legacyList.tools.filter(t=>t.securitySchemes)) assert.deepEqual(t._meta.securitySchemes,t.securitySchemes);
});


test('identity HTTP challenge preserves refusal and adds tool-level OAuth linking metadata',async()=>{
 const {mcpIdentityAuthFailure}=await import('./mcp-oauth-admission.js');
 const message={jsonrpc:'2.0',id:17,method:'tools/call',params:{name:'cogentia_identity',arguments:{}}};
 const input={audience,message};
 const f=mcpIdentityAuthFailure(input);
 assert.equal(f.status,401);
 assert.equal(f.challenge,`Bearer resource_metadata="https://mcp.fixture.test/.well-known/oauth-protected-resource/mcp", scope="openid"`);
 assert.equal(f.body.jsonrpc,'2.0');assert.equal(f.body.id,17);assert.equal(f.body.result.isError,true);
 assert.deepEqual(f.body.result._meta['mcp/www_authenticate'],[`${f.challenge}, error="invalid_token", error_description="OAuth authentication required"`]);
 assert.equal('structuredContent' in f.body.result,false);
 assert.deepEqual(mcpIdentityAuthFailure({audience}).body,{error:'principal_authentication_required'});
 assert.equal(mcpIdentityAuthFailure({...input,identity:{authenticated:true}}),null);
 for(const [reason,status] of [['oauth_session_revoked',403],['oauth_admission_unavailable',503]]){
   assert.deepEqual(mcpIdentityAuthFailure({...input,reason}),{status,body:{error:reason}});
 }
});


test('functional catalogue uses existing attestation and never changes dispatch admission',async()=>{
 const {REGISTRY_TOOLS}=await import('./cogentia-mcp-registry-tools.js');
 const {toolCatalogueRole}=await import('./cogentia-mcp-surface.js');
 const {PROTOCOL_VERSION_MODERN,MCP_META}=await import('./cogentia-mcp-core.js');
 let reads=0;
 const fixture=createMcpCore({...env,COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-role'},
  {registryTools:REGISTRY_TOOLS,callRegistryTool:()=>{reads++;return {ok:true,fixture:true};}});
 const req=(method,params={},headers={})=>fixture.handleJsonRpc({jsonrpc:'2.0',id:325,method,
  params:{...params,_meta:{[MCP_META.protocolVersion]:PROTOCOL_VERSION_MODERN,[MCP_META.clientCapabilities]:{}}}},{headers});
 const ordinary=(await req('tools/list')).result;
 const claimed=(await req('tools/list',{}, {'x-cogentia-actor':'agent:jhn','x-cogentia-principal':'principal:jhn'})).result;
 const operator=(await req('tools/list',{}, {authorization:'Bearer fixture-role'})).result;
 assert.equal(ordinary._cogentia.catalogue_role,'usage');assert.equal(ordinary.cacheScope,'public');
 assert.equal(claimed._cogentia.catalogue_role,'usage');
 assert.deepEqual(claimed.tools,ordinary.tools);
 assert.equal(operator._cogentia.catalogue_role,'operator');assert.equal(operator.cacheScope,'private');
 assert.ok(ordinary.tools.every(t=>toolCatalogueRole(t)==='usage'));
 assert.ok(ordinary.tools.every(t=>operator.tools.some(o=>o.name===t.name)));
 for(const name of ['cogentia_identity','cogentia_search','cogentia_get_lines','cogentia_calculette_bootstrap','cogentia_mcp_apps_demo','cogentia_index_search','cogentia_docs_summary'])assert.ok(ordinary.tools.some(t=>t.name===name),name);
 for(const name of ['cogentia_docs_gaps','cogentia_registries_check','cogentia_host_process_run','cogentia_scheduler_run']){
  assert.ok(!ordinary.tools.some(t=>t.name===name),name);
  assert.ok(operator.tools.some(t=>t.name===name&&toolCatalogueRole(t)==='operator'),name);
 }
 assert.deepEqual(ordinary.tools.find(t=>t.name==='cogentia_identity').securitySchemes,[{type:'oauth2',scopes:['openid']}]);
 // The read-only diagnostic remains callable on the old direct API; projection
 // is not a new denial. Existing mutation gate still refuses an ordinary user.
 const read=(await req('tools/call',{name:'cogentia_registries_check',arguments:{}})).result;
 assert.equal(read.structuredContent.data.fixture,true);assert.equal(reads,1);
 const denied=(await req('tools/call',{name:'cogentia_host_process_run',arguments:{command:'false'}})).result;
 assert.equal(denied.isError,true);assert.equal(denied.structuredContent.error_class,'tier_forbidden');
});


test('ordinary usage instructions start with the actual public task rather than operator setup',async()=>{
 const fixture=createMcpCore(env);
 const init=fixture.initialize({});
 const discovery=fixture.discover();
 assert.equal(init.instructions,discovery.instructions);
 assert.match(init.instructions,/^Start with the user's actual goal/);
 assert.match(init.instructions,/No Cogentia account, Twin or OAuth identity is needed for public reads/);
 assert.match(init.instructions,/For development, supervision or resuming durable work/);
 const skill=await fixture.callTool('cogentia_skill_get',{id:'cogentia-mcp'});
 assert.equal(skill.ok,true);
 assert.match(skill.body_markdown,/Choose the shortest useful path/);
 assert.match(skill.body_markdown,/https:\/\/cogentia\.acorsica\.org\/assistants\.html/);
 assert.match(skill.body_markdown,/None of these paths/);
});
