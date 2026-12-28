import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {projectCommissionedMissionEvidence} from './commissioned-packet-allocation.js';
const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const request={work_ref:'https://github.com/example/repo/issues/1',source_issue_id:'fixture',
 purpose:'Maintain a documented component',first_act:{...route,command:'hostname',timeout_ms:1000}};
function creation(r=request){
 return {args:{request:r},access_context:{request_hash:hashPayload(r),
  commissioning_evidence:{scheme:'supabase_authenticated_owner_work_intent/v1',
   source_work_ref:r.work_ref,source_issue_id:r.source_issue_id,plan_hash:hashPayload({request:r})}}};
}
test('mission evidence derives from the committed purpose and actual route without copying command or text',()=>{
 const m=projectCommissionedMissionEvidence(creation(),route);
 assert.equal(m.purpose_ref,'purpose:'+hashPayload({work_ref:request.work_ref,purpose:request.purpose}));
 assert.equal(m.route_hash,hashPayload(route));assert.equal(m.target_ref,route.target);
 assert.equal(m.semantic_effect_classification,'not_evaluated');
 assert.ok(!JSON.stringify(m).includes(request.purpose));
 assert.ok(!JSON.stringify(m).includes(request.first_act.command));
});
test('legacy, mismatched and unbound evidence is absent, never an admission decision',()=>{
 const changed=creation();changed.args.request={...request,purpose:'Unreviewed purpose'};
 const missing=creation();delete missing.access_context.commissioning_evidence;
 for(const [c,r] of [[changed,route],[missing,route],[creation(),{...route,target:'node:other'}],
  [creation(),{...route,execution_mode:'super'}],[{},route]])
  assert.equal(projectCommissionedMissionEvidence(c,r),null);
});
test('multi-turn routes retain exact target binding and do not infer a semantic effect',()=>{
 const {first_act,...r}=request;
 const other={capability:'browser.navigation.instances',target:'node:fracta2',provider:'navigation-gateway',execution_mode:'normal'};
 const c=creation({...r,routes:[route,other]});
 assert.equal(projectCommissionedMissionEvidence(c,other).route_hash,hashPayload(other));
 assert.equal(projectCommissionedMissionEvidence(c,{...other,provider:'unix-process'}),null);
});
