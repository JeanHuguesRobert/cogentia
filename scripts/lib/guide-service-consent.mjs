import {checkGuideServiceConsentProposal,commitConsentedGuideService} from './guide-service-mandate.mjs';
// Composition for the existing Principal consent listener only.
export const createGuideServiceConsent=verifyIssuer=>({
 check:(store,proposal,now)=>checkGuideServiceConsentProposal({store,proposal,verifyIssuer,now}),
 commit:(store,proposal,approval_evidence_ref,now)=>commitConsentedGuideService({store,proposal,verifyIssuer,approval_evidence_ref,now})
});
