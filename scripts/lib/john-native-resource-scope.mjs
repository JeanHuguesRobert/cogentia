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
export const matchesJohnNativeResourcePolicy=scope=>hashPayload(scope?.native_resource_allowance)===hashPayload(JOHN_NATIVE_RESOURCE_POLICY);
