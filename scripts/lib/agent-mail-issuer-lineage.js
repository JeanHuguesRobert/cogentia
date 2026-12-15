/**
 * Bind mail admission to the latest declaration, including for a signed v1
 * presented after an amendment. The pinned John verifier owns all proof
 * schemes and verifies the entire chain against this same COP store.
 */
import {readMandateEvents} from '../../../inseme/packages/cop-core/src/governed-act.js';

export function createAgentMailIssuerLineageVerifier({store,verifyRootIssuer}={}) {
  if(!store?.replay||typeof verifyRootIssuer!=='function')throw Error('mail_issuer_lineage_dependencies_missing');
  return function verifyIssuer({mandate,mandate_ref}={}) {
    if(!mandate||!mandate_ref)return {verified:false};
    const declarations=readMandateEvents(store,mandate_ref).filter(e=>
      e.payload?.kind==='MandateDeclaration' && e.payload.mandate_id===mandate_ref);
    if(JSON.stringify(declarations.at(-1)?.payload)!==JSON.stringify(mandate))
      return {verified:false};
    const proof=verifyRootIssuer({mandate,mandate_ref,store});
    if(proof?.verified!==true||proof.principal_ref!==mandate.principal_ref||
       proof.mandate_ref!==mandate_ref)return {verified:false};
    return {verified:true,principal_ref:mandate.principal_ref,mandate_ref,
      lineage_versions:declarations.length,root_fingerprint:proof.issuer_fingerprint};
  };
}
