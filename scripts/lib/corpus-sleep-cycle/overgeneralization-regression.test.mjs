import test from "node:test";
import assert from "node:assert/strict";
import {checkOvergeneralization} from "./audit-evaluator.js";
const a={relPath:"operational-observation.md"},b={relPath:"philosophical-analysis.md"};
test("historical sig_874076d15f43: a numerical word is not a shared subject",()=>{
 const observed="All three browser services and Caddy remained active.";
 const unrelated='however effective, authorises itself to become sovereign* — effectiveness being a property of a prediction and authority a property of a mandate. The proposition is true and the conflation it forbids is real. But by the tests of §0.1 it is both near-vacuous — it restates "power should be accountable" in a technical register — and dispensable, since it is derivable without any of the three';
 assert.equal(checkOvergeneralization(a,b,observed,unrelated).length,0);
 // Even a count in the same sentence does not identify browser services.
 assert.equal(checkOvergeneralization(a,b,observed,"However three philosophical distinctions remain useful.").length,0);
});
test("a single shared word or substring is insufficient; a related exception remains reviewable",()=>{
 const claim="Always record execution receipts before marking a continuation resolved.";
 assert.equal(checkOvergeneralization(a,b,claim,"However the recordkeeping of philosophical propositions is complex.").length,0);
 assert.equal(checkOvergeneralization(a,b,claim,"However receipts are interesting in this unrelated context.").length,0);
 const result=checkOvergeneralization(a,b,claim,"However execution receipts may be unavailable after a network interruption.");
 assert.equal(result.length,1);
 assert.equal(result[0].kind,"overgeneralization");
 assert.equal(result[0].method,"universal_quantifier_exception_pair");
});
