// The public Guide health route already executes a live, quick daemon probe.
// Do not expose the privileged daemon or infer its health from HTTP 200 alone.
export async function probePeer(base, fetchImpl = fetch) {
  const started = Date.now();
  const result = (state, reason, extra = {}) => ({
    state, reason, elapsed: Date.now() - started, ...extra,
  });
  let response;
  try {
    response = await fetchImpl(new URL('/guide/health', base), {
      signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return result('unreachable', 'transport_failure');
  }
  if ([401, 403, 404, 405, 410].includes(response.status))
    return result('probe_invalid', 'route_or_access', { status: response.status });
  if (!response.ok)
    return result('unhealthy', 'http_failure', { status: response.status });
  let body;
  try { body = await response.json(); }
  catch { return result('probe_invalid', 'invalid_json'); }
  const daemon = body?.context?.daemon;
  if (body?.service !== 'fractavolta-guide' ||
      typeof body.ok !== 'boolean' ||
      daemon?.service !== 'cogentia-context-gateway' ||
      typeof daemon.ok !== 'boolean')
    return result('probe_invalid', 'unexpected_health_contract');
  const guideHealthy = body.ok;
  const daemonHealthy = daemon.ok;
  return result(guideHealthy && daemonHealthy ? 'healthy' : 'unhealthy',
    guideHealthy && daemonHealthy ? 'verified' : 'negative_health',
    { guideHealthy, daemonHealthy });
}
