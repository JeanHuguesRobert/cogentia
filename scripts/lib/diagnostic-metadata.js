// Portable, bounded projection of typed failure observations.
// Never copy raw inputs, stdout/stderr, credentials, or arbitrary Error data.
const numericFields=[
  "elapsed_ms","queue_wait_ms","requested_timeout_ms","execution_timeout_ms",
  "wait_timeout_ms","minimum_timeout_ms","maximum_timeout_ms","default_timeout_ms",
  "exit_code","transport_exit_code","output_limit_bytes","captured_output_bytes",
  "observed_stdout_bytes","observed_stderr_bytes","active","queued",
  "max_concurrent","max_queued"
];
const booleanFields=["timeout","timeout_clamped","output_truncated","dispatched","ok","accounting_complete"];
const identifierFields=["error_class","system_code","phase","execution_outcome",
  "effect_observation","signal","receipt_status","accounting_error","status"];
export function diagnosticMetadata(source) {
  if(!source || typeof source!=="object")return {};
  const out={};
  for(const k of numericFields)if(Object.hasOwn(source,k)&&(source[k]===null||Number.isSafeInteger(source[k])))out[k]=source[k];
  for(const k of booleanFields)if(typeof source[k]==="boolean")out[k]=source[k];
  for(const k of identifierFields)if(Object.hasOwn(source,k)&&(source[k]===null||
    typeof source[k]==="string"&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(source[k])))out[k]=source[k];
  return out;
}
