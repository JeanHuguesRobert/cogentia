import test from 'node:test';
import assert from 'node:assert/strict';
import {createRootStandingAuthorityReader} from './root-standing-authority-reader.mjs';
test('ordinary process cannot turn a canonical-looking request into protected issuer proof',()=>{
 if(process.geteuid?.()===0)return;
 const result=createRootStandingAuthorityReader()({mandate_ref:'mandate:jhn:john-root',mandate:{version:'v10',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn'}});
 assert.equal(result.verified,false);assert.equal(result.reason,'protected_root_context_required');
});
