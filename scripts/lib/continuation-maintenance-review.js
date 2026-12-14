/** Producer-specific, read-only qualification of historical maintenance work. */
export function isScheduledWeekly(c) {
 const w=c?.scheduled_for_sprint;
 return c?.kind==='cognitive_packet_journey' && c.subject==='sunday_corpus_consolidation_scheduled' &&
  typeof w==='string' && /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/.test(w) &&
  c.id===`ctn_weekly_consolidation_${w}` && c.packet_id===`CPKT-${w}-CONSOLIDATION`;
}
export function isoWeekTag(at) {
 const d=new Date(at);if(!Number.isFinite(d.getTime()))throw Error('invalid_week_time');
 d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
 const year=d.getUTCFullYear(),start=Date.UTC(year,0,1);
 return `${year}-W${String(Math.ceil(((d.getTime()-start)/86400000+1)/7)).padStart(2,'0')}`;
}
export function projectMaintenanceReview(c,{now,weeklyEvidence=()=>null}={}) {
 const result=(status,extra={})=>({id:c.id,status,disposition:'judgment_required',may_execute:false,...extra});
 if(!['active','alive','dormant'].includes(c.status))return null;
 if(isScheduledWeekly(c)){
  const week=c.scheduled_for_sprint,current=isoWeekTag(now);
  if(week>=current)return result('scheduled_current_or_future',{week});
  const evidence=weeklyEvidence(week);
  return result(evidence?.public_digest&&evidence?.private_digest?'review_candidate':'historical_evidence_gap',
   {origin:'expired_weekly_schedule',week,evidence,reason:'historical schedule is no longer executable as a current weekly mission; digests alone do not prove completion'});
 }
 if(c.kind==='corpus_sleep_cycle_continuation'){
  const checkpoint=c.state?.checkpoint,signals=c.state?.accumulated_signals;
  if(c.state?.accumulated_signals_count===0&&Array.isArray(signals)&&signals.length===0&&checkpoint?.discovery_pending===true&&Object.keys(checkpoint).length===1&&c.reason==='wall_time_budget_exhausted'&&Date.parse(now)-Date.parse(c.created_at)>=7*86400000)
   return result('review_candidate',{origin:'legacy_empty_discovery_checkpoint',reason:'no sampled work, no accumulated signals, no pinned snapshot or replay context; fresh periodic discovery is preferable'});
  return result('checkpoint_preserved',{origin:'sleep_cycle_checkpoint',reason:'review replay context before resuming or retiring'});
 }
 return null;
}
