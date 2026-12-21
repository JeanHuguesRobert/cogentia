import test from 'node:test';
import assert from 'node:assert/strict';
import {mcpEventsAuthFailure,mcpEventsObservation} from './mcp-events-http-discovery.mjs';
const base={enabled:true,requests:[{method:'events/list'}],identity:null,audience:'https://fixture.invalid/mcp'};
test('event discovery challenges unauthenticated clients without relaxing admission',()=>{
 assert.deepEqual(mcpEventsAuthFailure(base),{status:401,error:'principal_authentication_required',challenge:'Bearer resource_metadata="https://fixture.invalid/.well-known/oauth-protected-resource/mcp", scope="openid"'});
 assert.equal(mcpEventsAuthFailure({...base,enabled:false}),null);
 assert.equal(mcpEventsAuthFailure({...base,requests:[{method:'tools/list'}]}),null);
 assert.equal(mcpEventsAuthFailure({...base,identity:{authenticated:true}}),null);
 assert.equal(mcpEventsAuthFailure({...base,reason:'oauth_session_revoked'}).status,403);
 assert.equal(mcpEventsAuthFailure({...base,reason:'oauth_admission_unavailable'}).status,503);
});
test('event observations expose only method, admission, status and result counts',()=>{
 const fixture={enabled:true,message:{method:'events/list',params:{private:'fixture'}},response:{result:{events:[{name:'fixture'}]}},identity:{private:'fixture'},status:200,credentialPresent:true};
 const value=mcpEventsObservation(fixture);assert.deepEqual(value,{kind:'mcp-events-discovery',method:'events/list',credential_present:true,admitted:true,http_status:200,event_count:1});
 assert.equal(JSON.stringify(value).includes('fixture'),false);
 assert.equal(mcpEventsObservation({...fixture,message:{method:'tools/list'}}),null);
});
