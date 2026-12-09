/** Shared accounting for an already admitted standing act (#285).
 * Operates only on the ledger selected by the trusted existing caller.
 * Does not resolve identity, select a budget, admit, issue or dispatch an act.
 * A fixed version preserves transaction-local optimistic locking; without a
 * pin, retry only conflicts, using the same idempotency key and effect data.
 */
const conflict='budget_version_conflict';
function stepOperation(ledger,method,input,expectedVersion){
 const pinned=expectedVersion!==undefined;
 for(let attempt=0;attempt<(pinned?1:4);attempt++){
  const result=ledger[method]({...input,expected_version:pinned?expectedVersion:ledger.snapshot().version});
  if(result?.ok||result?.error!==conflict||pinned)return result;
 }
 return {ok:false,error:'standing_budget_cas_exhausted'};
}
export function reserveStandingStep(ledger,{idempotency_key,expected_version,forecasts}={}){
 return stepOperation(ledger,'reserve',{idempotency_key,demand:{max_steps:1},
  ...(forecasts===undefined?{}:{forecasts})},expected_version);
}
export function finishStandingStep(ledger,{reservation_id,attempted,idempotency_key,evidence,expected_version}={}){
 if(typeof attempted!=='boolean')throw TypeError('standing_attempt_status_required');
 const method=attempted?'settle':'release';
 return stepOperation(ledger,method,{reservation_id,
  idempotency_key:idempotency_key??method+':'+reservation_id,
  ...(attempted?{usage:{max_steps:1},evidence}:{})},expected_version);
}
