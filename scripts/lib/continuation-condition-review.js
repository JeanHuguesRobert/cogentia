/** Read-only review of explicitly declared continuation conditions. A match
 * is a candidate for judgment, never a terminal transition or execution grant. */
export const RATE_LIMIT_REVIEW = Object.freeze({source_ref:'agent-john-whatsapp:rate-limiter',field:'tripped',equals:false});
// A fresh advertisement is a signal to reconsider a routing dependency,
// not proof that a particular handler is authorized or runnable.
export const FRACTA2_NODE_REVIEW=Object.freeze({
  source_ref:'blackboard:resource://fracta2:operium.node.v1',field:'advertised_online',equals:true
});

export function reviewCondition(continuation) {
  if (continuation.review_condition) return {condition:continuation.review_condition,origin:'declared'};
  // Narrow historical adapter: only the exact producer's reset alarm.
  if (continuation.kind==='human_attention_request' && continuation.sender_jid==='system_alarm' &&
      continuation.expected_continuation==='human_review' &&
      continuation.title==='🚨 AGENT JOHN ALARM: Rate Limit Circuit Breaker Tripped!' &&
      typeof continuation.message==='string' &&
      /^Loop or rapid send detected \(\d+ msgs\/\d+s\)\. Outbound sends are now HARD BLOCKED\. Reply "reset rate limit" to unblock\.$/.test(continuation.message))
    return {condition:RATE_LIMIT_REVIEW,origin:'legacy_rate_limit_alarm'};
  return null;
}
export function projectConditionReview(continuation,observation,{now,maxAgeMs=60000}={}) {
  const id=continuation.id;
  const result=(status,extra={})=>({id,status,...extra});
  if (!['active','alive','dormant'].includes(continuation.status)) return result('not_open');
  const match=reviewCondition(continuation);
  if (!match) return result('no_condition');
  const {condition,origin}=match;
  if (typeof condition.source_ref!=='string'||typeof condition.field!=='string'||
      !['boolean','string','number'].includes(typeof condition.equals)||!Number.isFinite(maxAgeMs)||maxAgeMs<0)
    return result('invalid_condition');
  const at=Date.parse(observation?.observed_at), current=Date.parse(now), created=Date.parse(continuation.created_at);
  if (observation?.source_ref!==condition.source_ref||!observation?.evidence_ref||
      !Number.isFinite(at)||!Number.isFinite(current)||!Number.isFinite(created)||
      at<created||at>current||current-at>maxAgeMs||!Object.hasOwn(observation.values||{},condition.field))
    return result('unknown_or_stale',{origin});
  const value=observation.values[condition.field];
  if (typeof value!==typeof condition.equals) return result('unknown_or_stale',{origin});
  return result(Object.is(value,condition.equals)?'review_candidate':'condition_not_met',{
    origin,condition,observed_at:observation.observed_at,evidence_ref:observation.evidence_ref,value,
    disposition:'judgment_required',may_execute:false});
}
