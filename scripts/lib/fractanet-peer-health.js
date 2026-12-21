import { readFileSync } from 'node:fs';

// Generated from Operium; no cross-checkout or network dependency for loading.
const { contract } = JSON.parse(readFileSync(
  new URL('./fractanet-peer-health.contract.json', import.meta.url), 'utf8'));
if (contract.schema !== 'operium.peer-health/v1') throw Error('Unsupported peer health contract');
const at = (body, path) => path.split('.').reduce(
  (node, key) => node && Object.hasOwn(node, key) ? node[key] : undefined, body);

// The public Guide health route already executes a live, quick daemon probe.
// Do not expose the privileged daemon or infer its health from HTTP 200 alone.
export async function probePeer(base, fetchImpl = fetch) {
  const started = Date.now();
  const result = (state, reason, extra = {}) => ({
    state, reason, elapsed: Date.now() - started, ...extra,
  });
  let response;
  try {
    response = await fetchImpl(new URL(contract.path, base), {
      signal: AbortSignal.timeout(contract.timeout_ms), redirect: 'error', cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return result('unreachable', 'transport_failure');
  }
  if (contract.probe_invalid_statuses.includes(response.status))
    return result('probe_invalid', 'route_or_access', { status: response.status });
  if (response.status !== contract.status)
    return result('unhealthy', 'http_failure', { status: response.status });
  let body;
  try { body = await response.json(); }
  catch { return result('probe_invalid', 'invalid_json'); }
  const flags = Object.fromEntries(Object.entries(contract.health_fields)
    .map(([name, path]) => [name, at(body, path)]));
  if (Object.entries(contract.json_equals).some(([path, value]) => at(body, path) !== value) ||
      Object.values(flags).some(value => typeof value !== 'boolean'))
    return result('probe_invalid', 'unexpected_health_contract');
  const healthy = Object.values(flags).every(Boolean);
  return result(healthy ? 'healthy' : 'unhealthy',
    healthy ? 'verified' : 'negative_health', flags);
}
