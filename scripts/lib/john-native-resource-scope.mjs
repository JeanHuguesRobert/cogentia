/** Pure comparison of the ratified native-resource policy. No provider or issuer dependency. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export const JOHN_NATIVE_RESOURCE_POLICY=Object.freeze({
 kind:'cop.native-resource-allowance/v1',
 resource_type:'compute/cloudflare_neurons',
 provider:'cloudflare_workers_free',
 account_ref:'jhn-vault:cloudflare_account_id',
 unit:'neurons',scale:4,window:'utc-day',ceiling:'10000',
 maximum_billable_usd:'0',
 consumers:Object.freeze(['embedding','judgment']),
 source_visibility:'public',
 capability:'host.process.run',
 target:'node:fracta2',execution_mode:'normal',
 require_verified_provider_plan:true,
 require_independent_admission:true,
 require_durable_reservation_and_settlement:true,
});
// v1 remains the historical policy. v2 permits observed accounting for
// direct unallocated work, not the removal of genuine delegated allocations.
export const JOHN_NATIVE_OBSERVATION_POLICY=Object.freeze({
 ...JOHN_NATIVE_RESOURCE_POLICY,
 kind:'cop.native-resource-allowance/v2',
 require_durable_reservation_and_settlement:false,
 require_durable_admission_and_observation:true,
 accounting_mode:'observed-serial/v1',
 preserve_explicit_allocations:true,
});
export const matchesJohnNativeResourcePolicy=scope=>[JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY]
 .some(policy=>hashPayload(scope?.native_resource_allowance)===hashPayload(policy));
