#!/usr/bin/env node
/** Read-only review of the existing permanent John mandate.
 * Historical proposal creation was retired in #285. This command never
 * opens a writable store, creates consent, issues authority or executes.
 */
import {realpathSync,statSync} from "node:fs";
import {openExistingJohnCopStore} from "../lib/john-cop-existing-store.js";
import {resolveMandate} from "../../../inseme/packages/cop-core/src/governed-act.js";
import {createConfiguredStandingIssuerVerifier} from "../lib/cogentia-mcp-standing-mission-runtime.js";
import {johnStandingMandatePlan} from "../lib/jhn-standing-mandate-plan.js";

const PATH="/var/lib/cogentia/cop/john-root-v1.sqlite";
const KEY_PATH="/home/ubuntu/.ssh/authorized_keys";
const REF="mandate:jhn:john-root";
const fail=(error)=>({ok:false,error,challenge_created:false,mandate_amended:false});
function issuerVerified(store) {
  try {
    const verify=createConfiguredStandingIssuerVerifier(KEY_PATH);
    return verify({mandate:resolveMandate(store,REF),mandate_ref:REF,store}).verified===true;
  }catch{return false;}
}
export async function runStandingConsentCli({
  args=process.argv.slice(2),path=PATH,verifyIssuer=issuerVerified,
}={}){
  if(args.length!==1||args[0]!=="--plan")return fail("usage: --plan");
  let opened;
  try{
    if(realpathSync(path)!==path||!statSync(path).isFile())
      return fail("canonical_store_path_invalid");
    opened=openExistingJohnCopStore(path);
    if(!opened.ok)return fail(opened.error);
    if(!verifyIssuer(opened.store))return fail("canonical_issuer_unverified");
    return johnStandingMandatePlan({store:opened.store});
  }catch{return fail("canonical_standing_request_unavailable");}
  finally{opened?.close?.();}
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const result=await runStandingConsentCli();
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
}
