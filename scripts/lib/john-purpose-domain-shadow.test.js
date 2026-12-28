/** #324: comparative fixtures, not a production authority adapter.
 * Reuse the actual operation contracts. The mission/target bindings below
 * are explicitly hypothetical; no caller or fixture can issue a mandate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeNavigationOpen} from './john-cop-navigation-contract.js';
import {describeCanonicalFormEdit} from './john-cop-form-execution.js';
import {evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {PURPOSE_DOMAIN_DELEGATION_KIND,projectPurposeDomainAct} from '../../../inseme/packages/cop-core/src/purpose-domain-delegation.js';

const browser='fixture-browser';
const draft={kind:PURPOSE_DOMAIN_DELEGATION_KIND,
 entrusted:[{domain_ref:'domain:fixture-browser',purpose_ref:'purpose:research'}],
 prohibited:['effect:disclose-private'],reserved:['effect:send-correspondence','effect:commit-third-party']};
const binding={browser_instance_id:browser,origins:['https://example.org'],
 domain_ref:'domain:fixture-browser',purpose_ref:'purpose:research'};
const open={action:'open',browser_instance_id:browser,url:'https://example.org/',active:false};
const epoch='a'.repeat(32);
const edit={browser_instance_id:browser,tab_id:7,expected_url:'https://example.org/form',
 element_target:{browser_instance_id:browser,tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'},
 text:'Synthetic non-secret text'};

// Deliberately local to the test: this is not a trusted runtime mission
// resolver. Compare a matched, hypothetical binding without dispatch.
function compare(operation,context=binding){
 if(!operation||operation.browser_instance_id!==context.browser_instance_id||
    !operation.requested_origins.every(origin=>context.origins.includes(origin)))
  return {decision:'unresolved',grants_authority:false,executes:false};
 return projectPurposeDomainAct(draft,{capability:operation.capability,purpose_ref:context.purpose_ref,
  domain_refs:[context.domain_ref],effect_classes:operation.effect_classes});
}
test('real navigation contract, hypothetical purpose/domain, current closed-scope comparison',()=>{
 const described=describeNavigationOpen(open);
 assert.deepEqual(described,{capability:'browser.hosted.interact',operation:'open',
  browser_instance_id:browser,requested_origins:['https://example.org'],
  effect_classes:['effect:navigate'],effect_coverage:'operation_only'});
 const legacy=evaluateMandate(null,{mandate:{mandate_id:'mandate:fixture',version:'v1',
  principal_ref:'principal:fixture',logical_agent_ref:'agent:fixture',status:'active',
  scope:{allowed_actions:['browser.hosted.inspect']}},capability:described.capability});
 assert.equal(legacy.error,'capability_out_of_scope');
 const projected=compare(described);
 assert.equal(projected.decision,'ordinary_candidate');
 assert.equal(projected.grants_authority,false);
 assert.equal(projected.executes,false);
});
test('unknown operation, destination and browser do not become classified by the caller',()=>{
 for(const args of [{...open,action:'click'},{...open,action:'submit'},
  {...open,domain_ref:'domain:fixture-browser'},{...open,url:'https://other.example/'},
  {...open,browser_instance_id:'other'}])
  assert.equal(compare(describeNavigationOpen(args)).decision,'unresolved');
});
test('form preparation is described separately without disclosing text or granting submission',()=>{
 const described=describeCanonicalFormEdit(edit);
 assert.equal(described.operation,'edit');
 assert.deepEqual(described.effect_classes,['effect:prepare-form-text']);
 assert.equal(described.effect_coverage,'operation_only');
 assert.equal(JSON.stringify(described).includes(edit.text),false);
 assert.equal(compare(described).decision,'ordinary_candidate');
 const {element_target,...legacy}=edit;
 for(const args of [{...edit,submit:true},{...legacy,field_index:0},
  {...edit,browser_instance_id:'other'},{...edit,expected_url:'https://other.example/form'}])
  assert.equal(compare(describeCanonicalFormEdit(args)).decision,'unresolved');
});
test('both frame and top-level origins must match the hypothetical binding',()=>{
 const frame={...edit,element_target:{...edit.element_target,frame_id:'frame'},
  expected_frame_origin:'https://frame.example'};
 const described=describeCanonicalFormEdit(frame);
 assert.deepEqual(described.requested_origins,['https://example.org','https://frame.example']);
 assert.equal(compare(described).decision,'unresolved');
 assert.equal(compare(described,{...binding,origins:[...binding.origins,'https://frame.example']}).decision,'ordinary_candidate');
});
test('the operation description is not an exhaustive semantic classification',()=>{
 assert.equal(compare(describeNavigationOpen(open),{...binding,purpose_ref:'purpose:unrelated'}).decision,'outside_domain');
 // A semantically classified act of emission is reserved, irrespective of
 // its instrument. Neither bounded-browser descriptor claims to classify
 // arbitrary shell commands or submission operations.
 for(const capability of ['gmail.send','host.process.run','browser.hosted.interact']){
  const result=projectPurposeDomainAct(draft,{capability,purpose_ref:binding.purpose_ref,
   domain_refs:[binding.domain_ref],effect_classes:['effect:send-correspondence']});
  assert.equal(result.decision,'commission_required');
  assert.equal(result.grants_authority,false);
 }
});
