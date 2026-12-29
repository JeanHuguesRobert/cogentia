import {CONSENT_LINK_TTL_MS} from "./jhn-canonical-consent-workflow.js";
import {fundConsentedStepExtension} from "./john-step-budget-extension.mjs";
/**
 * Optional authenticated browser adapter for the canonical consent workflow.
 * Mount ONLY behind a trusted application HTTPS origin; the hosting server
 * must not expose workflow.request()/apply() through this adapter. It accepts
 * a Supabase user access token (not a service key), validates it independently
 * through workflow.authenticate() on EVERY request and enforces same origin on
 * POST. CSRF cannot change a proposal from a third-party page with cookies:
 * there are no cookies and the Authorization bearer is required explicitly.
 */
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});
const denied=(status,error)=>reply(status,{ok:false,error,grants_mandate_authority:false});
function matchesExactMandatePlan(presented,expected) {
  return expected?.ok===true&&expected.requires_owner_consent===true&&
    presented?.kind==='cop.mandate-amendment.proposal/v1'&&
    presented.mandate_ref===expected.mandate_ref&&
    presented.principal_ref==='principal:jhn'&&
    presented.previous_version===expected.previous_version&&
    presented.new_version===`v${Number(expected.previous_version.slice(1))+1}`&&
    presented.valid_from===expected.mandate.valid_from&&
    presented.valid_until===expected.mandate.valid_until&&
    presented.reason===expected.mandate.reason&&
    JSON.stringify(presented.scope)===JSON.stringify(expected.mandate.scope);
}

export function createJhnConsentHttpHandler({workflow,origin,exactAgentMailAmendmentPlan,exactAgentMailProvisionAmendmentPlan,exactAgentMailDecommissionPlan,
  exactContinuationAmendmentPlan,requestExactContinuationConsent,
  exactRepositoryAmendmentPlan,exactChatgptTurnAmendmentPlan,exactChatgptOwnedCloseAmendmentPlan,
  requestExactChatgptTurnConsent,exactStandingAmendmentPlan,exactNativeResourcePlan,exactStepBudgetPlan,exactNavigationPurposePlan,workCommissioner=null,workObservation=null,judgmentRespond=null}={}) {
  if(!workflow||typeof workflow.inspect!=='function'||typeof workflow.decide!=='function'||typeof workflow.authenticate!=='function')
    throw Error('canonical_consent_workflow_required');
  if(typeof origin!=='string'||!/^https:\/\/[^/]+$/.test(origin))
    throw Error('trusted_https_origin_required');
  return async function consentHttp(request) {
    if(request.method!=='GET'&&request.method!=='POST')return denied(405,'method_not_allowed');
    const url=new URL(request.url);
    if(url.origin!==origin)return denied(403,'wrong_origin');
    // Reuse the existing authenticated Principal transport for read-only work observation.
    const observation=/^\/api\/cop\/principal-consent\/work-observation(?:-([0-9a-f-]{36}))?$/.exec(url.pathname);
    const isJudgmentResponse=url.pathname==='/api/cop/principal-consent/judgment-response';
    const isWorkCommission=url.pathname==='/api/cop/principal-consent/work-commission';
    const isDirectStandingApply=url.pathname==='/api/cop/principal-consent/standing-apply';
    const isNativeResourceApply=url.pathname==='/api/cop/principal-consent/native-resource-apply';
    const isStepBudgetApply=url.pathname==='/api/cop/principal-consent/step-budget-apply';
    const isNavigationPurposeApply=url.pathname==='/api/cop/principal-consent/navigation-purpose-apply';
    const mailRoute=/^\/api\/cop\/principal-consent\/(agent-mail(?:-provision)?)-(apply|status|decommission)$/.exec(url.pathname);
    const isContinuationRequest=url.pathname==='/api/cop/principal-consent/continuation-request';
    const isRepositoryRequest=url.pathname==='/api/cop/principal-consent/repository-request';
    const isChatgptRequest=url.pathname==='/api/cop/principal-consent/chatgpt-turn-request';
    const match=/^\/api\/cop\/principal-consent\/([a-f0-9-]{36})$/.exec(url.pathname);
    if(!isJudgmentResponse&&!observation&&!mailRoute&&!isWorkCommission&&!isDirectStandingApply&&!isNativeResourceApply&&!isStepBudgetApply&&!isNavigationPurposeApply&&!isContinuationRequest&&!isRepositoryRequest&&!isChatgptRequest&&(!match||!ID.test(match[1])))return denied(404,'consent_route_not_found');
    const notebook=observation?url.searchParams.get('notebook'):null;
    if(observation&&(request.method!=='GET'||(url.search&&
       (observation[1]||[...url.searchParams.keys()].length!==1||!['orders','work','results','judgment'].includes(notebook)))))return denied(405,'method_not_allowed');
    if((isJudgmentResponse||mailRoute||isWorkCommission||isDirectStandingApply||isNativeResourceApply||isStepBudgetApply||isNavigationPurposeApply||isContinuationRequest||isRepositoryRequest||isChatgptRequest)&&request.method!=='POST')return denied(405,'method_not_allowed');
    if(request.method==='POST'&&request.headers.get('origin')!==origin)
      return denied(403,'cross_origin_decision_forbidden');
    const token=request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if(!token||token.length>8192)return denied(401,'supabase_human_session_required');
    const session={accessToken:token};
    let identity;
    try{identity=await workflow.authenticate({session});}
    catch{return denied(503,'principal_preflight_unavailable');}
    if(identity?.ok!==true||identity.authenticated!==true||identity.principal_ref!=='principal:jhn')
      return denied(403,'principal_session_not_verified');
    if(isJudgmentResponse){
      if(url.search||typeof judgmentRespond!=='function')return denied(405,'judgment_response_unavailable');
      let body;
      try{const raw=await request.text();if(Buffer.byteLength(raw)>2048)return denied(413,'judgment_response_too_large');body=JSON.parse(raw)}catch{return denied(400,'invalid_judgment_response')}
      try{
        const result=await judgmentRespond(body,identity);
        return reply(result?.ok?200:409,result);
      }catch{return denied(503,'judgment_response_unavailable')}
    }
    if(observation){
      if(typeof workObservation!=='function')return denied(503,'work_observation_unavailable');
      try{
        const packet_ref=observation[1]?'packet:pkt-mcp-'+observation[1]:null;
        if(observation[1]&&!ID.test(observation[1]))return denied(404,'work_not_found');
        const view=await workObservation({packet_ref,principal_ref:identity.principal_ref,
          ...(notebook?{notebook,identity_ref:identity.principal_ref}:{})});
        if(packet_ref&&view.sources?.work==='available'&&!view.items?.length)return denied(404,'work_not_found');
        // List and detail share the same projection. Strip detailed histories from list.
        if(!packet_ref&&!notebook)view.items=view.items.map(({timeline,proofs,result,result_detail,...item})=>item);
        return reply(200,view);
      }catch{return denied(503,'work_observation_unavailable')}
    }
    if(isWorkCommission){
      if(typeof workCommissioner?.commissionFromPrincipal!=='function')
        return denied(403,'work_commission_not_enabled');
      let body;
      try{const raw=await request.text();if(raw.length>256)return denied(413,'work_commission_body_too_large');body=JSON.parse(raw)}catch{return denied(400,'invalid_work_commission_body')}
      if(!body||Object.keys(body).length!==1||!/^sha256:[a-f0-9]{64}$/.test(body.plan_hash||''))
        return denied(400,'exact_work_plan_hash_required');
      const result=await workCommissioner.commissionFromPrincipal({session,presented_plan_hash:body.plan_hash});
      return reply(result?.ok===true?200:409,result);
    }
    if(mailRoute){
      const provision=mailRoute[1]==='agent-mail-provision',action=mailRoute[2];
      const planFn=provision?exactAgentMailProvisionAmendmentPlan:exactAgentMailAmendmentPlan;
      if(typeof planFn!=='function'||typeof exactAgentMailDecommissionPlan!=='function'||
         typeof workflow.applyAuthenticated!=='function')return denied(403,'agent_mail_direct_not_enabled');
      if(url.search||await request.text().catch(()=>null)!=='{}')
        return denied(400,'request_body_must_be_empty_object');
      const decommission=()=>exactAgentMailDecommissionPlan({provision});
      const plan=action==='decommission'?decommission():planFn();
      if(!plan?.ok)return denied(409,plan?.error||'agent_mail_plan_unavailable');
      if(action==='status')return reply(200,{ok:true,enabled:!!plan.already_authorized_in_scope,
        mandate_ref:plan.mandate_ref,mandate_version:plan.version||plan.previous_version});
      if(action==='decommission'&&plan.already_decommissioned)
        return reply(200,{ok:true,already_decommissioned:true,mandate_ref:plan.mandate_ref,mandate_version:plan.version});
      if(action==='apply'&&plan.already_authorized_in_scope)
        return reply(200,{ok:true,already_authorized_in_scope:true,mandate_ref:plan.mandate_ref,mandate_version:plan.version});
      if(!plan.requires_owner_consent||!plan.mandate)return denied(409,'agent_mail_plan_not_ready');
      const latest=action==='decommission'?decommission:planFn;
      const applied=await workflow.applyAuthenticated({session,mandate:plan.mandate,
        beforeApply:proposal=>matchesExactMandatePlan(proposal,latest())});
      return applied?.ok?reply(200,{...applied,...(action==='decommission'?{decommissioned:true}:{})}):
        denied(409,applied?.error||'agent_mail_apply_failed');
    }
    // One authenticated owner action directly applies the exact server
    // plan. No intermediate challenge, second approval, or expiration link.
    // Distinct intentional Principal action; never repurpose the historical
    // standing link to approve an additional budget policy.
    if(isNavigationPurposeApply){
      if(typeof exactNavigationPurposePlan!=='function'||typeof workflow.applyAuthenticated!=='function')
        return denied(403,'navigation_purpose_apply_not_enabled');
      let body;
      try{const raw=await request.text();if(url.search||raw.length>256)throw Error('invalid');body=JSON.parse(raw);}
      catch{return denied(400,'invalid_navigation_purpose_request');}
      if(!body||Object.keys(body).join(',')!=='plan_hash'||!/^sha256:[a-f0-9]{64}$/.test(body.plan_hash||''))
        return denied(400,'exact_navigation_purpose_plan_required');
      const plan=exactNavigationPurposePlan();
      if(!plan?.ok)return denied(409,plan?.error||'navigation_purpose_plan_unavailable');
      if(plan.already_authorized_in_scope)
        return reply(200,{ok:true,already_authorized_in_scope:true,mandate_ref:plan.mandate_ref,mandate_version:plan.version});
      if(plan.plan_hash!==body.plan_hash)return denied(409,'navigation_purpose_plan_changed');
      const applied=await workflow.applyAuthenticated({session,mandate:plan.mandate,
        beforeApply:(proposal,tx)=>{
          const current=exactNavigationPurposePlan(tx);
          return current?.plan_hash===body.plan_hash&&matchesExactMandatePlan(proposal,current);
        }});
      return applied?.ok?reply(200,applied):denied(409,applied?.error||'navigation_purpose_apply_failed');
    }
    if(isStepBudgetApply){
      if(typeof exactStepBudgetPlan!=='function'||typeof workflow.applyAuthenticated!=='function')
        return denied(403,'step_budget_apply_not_enabled');
      let body;
      try{const raw=await request.text();if(url.search||raw.length>256)throw Error('invalid');body=JSON.parse(raw);}
      catch{return denied(400,'invalid_step_budget_request');}
      if(!body||Object.keys(body).sort().join(',')!=='max_steps,plan_hash'||
         !Number.isSafeInteger(body.max_steps)||body.max_steps<1||!/^sha256:[a-f0-9]{64}$/.test(body.plan_hash||''))
        return denied(400,'exact_step_budget_plan_required');
      const plan=exactStepBudgetPlan(body.max_steps);
      if(!plan?.ok||plan.plan_hash!==body.plan_hash)return denied(409,plan?.error||'step_budget_plan_changed');
      if(plan.already_applied)return reply(200,{...plan,mandate_amendment_applied:true,grants_mandate_authority:true});
      const applied=await workflow.applyAuthenticated({session,mandate:plan.mandate,
        beforeApply:(proposal,tx)=>{
          const current=exactStepBudgetPlan(body.max_steps,tx);
          return current?.plan_hash===body.plan_hash&&matchesExactMandatePlan(proposal,current);
        },
        afterApply:(tx,proposal,result)=>fundConsentedStepExtension(tx,proposal,result,plan)});
      return applied?.ok?reply(200,applied):denied(409,applied?.error||'step_budget_apply_failed');
    }
    if(isNativeResourceApply){
      if(typeof exactNativeResourcePlan!=='function'||typeof workflow.applyAuthenticated!=='function')
        return denied(403,'native_resource_apply_not_enabled');
      if(url.search)return denied(400,'invalid_native_resource_request');
      const raw=await request.text().catch(()=>null);
      let options={};
      if(raw!=='{}'){
        let body;try{body=JSON.parse(raw)}catch{return denied(400,'invalid_native_resource_request');}
        if(!body||Object.keys(body).sort().join(',')!=='accounting_mode,expected_version'||
           body.accounting_mode!=='observed-serial/v1'||!/^v[1-9]\d*$/.test(body.expected_version||''))
          return denied(400,'exact_native_observation_version_required');
        options={observation:true,expected_version:body.expected_version};
      }
      const plan=exactNativeResourcePlan(options);
      if(!plan?.ok)return denied(409,plan?.error||'native_resource_plan_unavailable');
      if(plan.already_authorized_in_scope)
        return reply(200,{ok:true,already_authorized_in_scope:true,mandate_ref:plan.mandate_ref,
          mandate_version:plan.version});
      if(!plan.ready_for_issuance||plan.requires_owner_consent!==true||!plan.mandate)
        return denied(409,'native_resource_plan_not_ready');
      const applied=await workflow.applyAuthenticated({session,mandate:plan.mandate,
        beforeApply:proposal=>matchesExactMandatePlan(proposal,exactNativeResourcePlan(options))});
      return applied?.ok?reply(200,applied):denied(409,applied?.error||'native_resource_apply_failed');
    }
    if(isDirectStandingApply){
      if(typeof exactStandingAmendmentPlan!=='function'||
         typeof workflow.applyAuthenticated!=='function')
        return denied(403,'standing_apply_not_enabled');
      const body=await request.text().catch(()=>null);
      if(body!=='{}')return denied(400,'request_body_must_be_empty_object');
      const plan=exactStandingAmendmentPlan();
      if(!plan?.ok)return denied(409,plan?.error||'standing_plan_unavailable');
      if(plan.already_authorized_in_scope)
        return reply(200,{ok:true,already_authorized_in_scope:true,
          mandate_ref:plan.mandate_ref,mandate_version:plan.version});
      if(!plan.ready_for_issuance||!plan.mandate)
        return denied(409,'standing_plan_not_ready');
      const applied=await workflow.applyAuthenticated({session,mandate:plan.mandate});
      if(!applied?.ok)return denied(409,applied?.error||'standing_apply_failed');
      return reply(200,applied);
    }
    // The ONLY browser-exposed creation operation is a fixed, owner-authenticated,
    // server-generated continuation amendment, never an arbitrary supplied mandate.
    if(isContinuationRequest) {
      if(typeof requestExactContinuationConsent!=='function'||
         typeof exactContinuationAmendmentPlan!=='function')
        return denied(403,'continuation_request_not_enabled');
      const body=await request.text().catch(()=>null);
      if(body!=='{}')return denied(400,'request_body_must_be_empty_object');
      const plan=exactContinuationAmendmentPlan();
      if(!plan?.ok)return denied(409,plan?.error||'continuation_plan_unavailable');
      if(plan.already_authorized_in_scope)return reply(200,{ok:true,already_authorized_in_scope:true});
      if(!plan.requires_owner_consent)return denied(409,'continuation_plan_not_pending');
      const created=await requestExactContinuationConsent();
      if(!created?.ok)return denied(409,created?.error||'continuation_request_failed');
      return reply(201,{ok:true,challenge_id:created.challenge_id,payload_hash:created.payload_hash,
        expires_at:created.expires_at,url:'/cop/consent/'+created.challenge_id,
        grants_mandate_authority:false});
    }
    if(isRepositoryRequest){
      if(typeof exactRepositoryAmendmentPlan!=='function')
        return denied(403,'repository_request_not_enabled');
      const body=await request.text().catch(()=>null);
      if(body!=='{}')return denied(400,'request_body_must_be_empty_object');
      const plan=exactRepositoryAmendmentPlan();
      if(!plan?.ok||plan.ready_for_issuance!==true||!plan.requires_owner_consent)
        return denied(409,plan?.error||'repository_plan_not_ready');
      if(!plan.mandate)return denied(409,'repository_mandate_missing');
      // Only the trusted server computes this fixed proposal. No arbitrary
      // scope or mandate data may be supplied from the browser.
      const created=workflow.request({mandate:plan.mandate,ttl_ms:CONSENT_LINK_TTL_MS});
      if(!created.ok)return denied(409,created.error||'repository_request_failed');
      return reply(201,{ok:true,challenge_id:created.challenge_id,
        payload_hash:created.payload_hash,expires_at:created.expires_at,
        url:'/cop/consent/'+created.challenge_id,grants_mandate_authority:false});
    }
    if(isChatgptRequest){
      if(typeof exactChatgptTurnAmendmentPlan!=='function'||
         typeof requestExactChatgptTurnConsent!=='function')
        return denied(403,'chatgpt_turn_request_not_enabled');
      const body=await request.text().catch(()=>null);
      if(body!=='{}')return denied(400,'request_body_must_be_empty_object');
      const plan=exactChatgptTurnAmendmentPlan();
      if(!plan?.ok)return denied(409,plan?.error||'chatgpt_plan_unavailable');
      if(plan.already_authorized_in_scope)return reply(200,{ok:true,already_authorized_in_scope:true});
      if(!plan.requires_owner_consent)return denied(409,'chatgpt_plan_not_pending');
      const created=await requestExactChatgptTurnConsent();
      if(!created?.ok)return denied(409,created?.error||'chatgpt_request_failed');
      return reply(201,{ok:true,challenge_id:created.challenge_id,
        payload_hash:created.payload_hash,expires_at:created.expires_at,
        url:'/cop/consent/'+created.challenge_id,grants_mandate_authority:false});
    }
    const challenge_id=match[1];
    if(request.method==='GET'){
      const check=workflow.inspect({challenge_id});
      if(!check.ok)return denied(404,'challenge_not_found');
      return reply(200,check);
    }
    let data;
    try {
      const body=await request.text();
      if(body.length>2048)return denied(413,'decision_body_too_large');
      data=JSON.parse(body);
    } catch{return denied(400,'invalid_decision_json');}
    if(!data||Object.keys(data).some(k=>!['payload_hash','decision','intent'].includes(k)))
      return denied(400,'invalid_decision_fields');
    // Fail closed unless the Principal approves the exact deterministic
    // current mandate delta computed from the canonical store.
    const challenge=workflow.inspect({challenge_id});
    const presented=challenge.proposal;
    const ownedClose=typeof exactChatgptOwnedCloseAmendmentPlan==='function'&&
      matchesExactMandatePlan(presented,exactChatgptOwnedCloseAmendmentPlan());
    const explicitOwnedClose=data.intent==='owned-close';
    if(Object.hasOwn(data,'intent')&&(!explicitOwnedClose||!ownedClose||
       data.decision!=='approve'||data.payload_hash!==challenge.payload_hash))
      return denied(409,'exact_owned_close_consent_required');
    const shouldApply=data.decision==='approve'&&(ownedClose||
      (typeof exactAgentMailAmendmentPlan==='function'&&
       matchesExactMandatePlan(presented,exactAgentMailAmendmentPlan()))||
      (typeof exactAgentMailProvisionAmendmentPlan==='function'&&
       matchesExactMandatePlan(presented,exactAgentMailProvisionAmendmentPlan()))||
      (typeof exactContinuationAmendmentPlan==='function'&&
       matchesExactMandatePlan(presented,exactContinuationAmendmentPlan()))||
      (typeof exactChatgptTurnAmendmentPlan==='function'&&
       matchesExactMandatePlan(presented,exactChatgptTurnAmendmentPlan()))||
      (typeof exactRepositoryAmendmentPlan==='function'&&
       exactRepositoryAmendmentPlan()?.ready_for_issuance===true&&
       matchesExactMandatePlan(presented,exactRepositoryAmendmentPlan()))||
      (typeof exactStandingAmendmentPlan==='function'&&
       exactStandingAmendmentPlan()?.ready_for_issuance===true&&
       matchesExactMandatePlan(presented,exactStandingAmendmentPlan()))
    );
    // An authenticated owner can resume an already recorded exact approval.
    // The existing workflow checks expiry, hash, version, issuer and one-use
    // consumption; never fabricate a new approval event or skip the kernel.
    const result=explicitOwnedClose&&ownedClose&&challenge.status==='approved'
      ?{ok:true,decision:'approve',challenge_id,payload_hash:challenge.payload_hash}
      :await workflow.decide({challenge_id,payload_hash:data.payload_hash,
        decision:data.decision,session});
    if(!result.ok)return denied(result.error==='challenge_not_pending'?409:403,result.error||'decision_refused');
    if(!shouldApply)return reply(200,result);
    // Uses the same independently authenticated Supabase Principal session.
    // apply() rechecks the canonical version, revocation and one-time approved
    // challenge; it cannot mint a new unrelated mandate.
    const applied=await workflow.apply({challenge_id,session});
    if(!applied?.ok)return reply(409,{...result,mandate_amendment_applied:false,
      apply_error:applied?.error||'canonical_consent_apply_failed'});
    return reply(200,{...result,mandate_amendment_applied:true,
      mandate_ref:applied.mandate_ref,mandate_version:applied.version,
      approval_evidence_ref:applied.receipt?.approval_evidence_ref,
      grants_mandate_authority:true});
  };
}
