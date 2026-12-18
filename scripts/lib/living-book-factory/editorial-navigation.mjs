// Owner-side, one bounded transfer over the existing Navigation Assistant.
// No web ingress or background dispatch. The authorized caller selects the
// browser and tab; the page only provides explicitly queued observations.
import {matchReader,legacyEditorialProfiles} from './editorial-profiles.mjs';
export {CAPABLE_READER} from './editorial-profiles.mjs';
export async function collectEditorialOutbox({session,browserId,tabId,expectedUrl,receive,readResults,profiles=legacyEditorialProfiles}={}){
  const profile=matchReader(expectedUrl,profiles);
  if(!profile||
     !browserId||!Number.isInteger(tabId)||typeof receive!=='function')
    throw Error('explicit_editorial_edit_target_required');
  return session.withTabLease(browserId,tabId,async peer=>{
    const evaluate=async code=>{
      const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl,code});
      if(r?.tab?.id!==tabId||r.tab.url!==expectedUrl)throw Error('editorial_tab_identity_changed');
      return r.value;
    };
    async function returnResults(summary){
      if(typeof readResults!=='function')return summary;
      const requests=await evaluate('window.__lbfEditorialOutbox?.pendingResults?.() ?? []');
      if(!Array.isArray(requests)||requests.length>100||Buffer.byteLength(JSON.stringify(requests))>256*1024)
        throw Error('invalid_editorial_result_requests');
      if(!requests.length)return summary;
      const batch=await readResults(requests,profile);
      if(batch?.ok!==true||!Array.isArray(batch.results)||batch.results.length>requests.length||
         (batch.progress!==undefined&&(!Array.isArray(batch.progress)||batch.results.length+batch.progress.length>requests.length)))
        throw Error('editorial_results_unavailable');
      const progress=batch.progress?.length||0;
      if(!batch.results.length&&!progress)return summary;
      const available={results_available:batch.results.length,...(progress?{progress_available:progress}:{})};
      try{
        const returned=await evaluate('window.__lbfEditorialOutbox.applyResults('+JSON.stringify(batch)+')');
        return {...summary,...available,results_returned:returned?.saved??0,
          ...(progress?{progress_returned:returned?.progress_saved??0}:{}),
          ...(returned?.saved===batch.results.length&&(!progress||returned?.progress_saved===progress)?{}:{ok:false,status:'result_return_pending'})};
      }catch{return {...summary,ok:false,status:'result_return_pending',...available,results_returned:0,...(progress?{progress_returned:0}:{})};}
    }
    const batch=await evaluate('window.__lbfEditorialOutbox?.pendingBatch() ?? null');
    if(!batch)return {ok:false,status:'outbox_unavailable'};
    if(batch.kind!=='editorial-intent-batch'||batch.status!=='prepared'||!Array.isArray(batch.notes)||batch.notes.length>100)
      throw Error('invalid_outbox');
    if(!batch.notes.length)return returnResults({ok:true,status:'empty',received:0});
    if(Buffer.byteLength(JSON.stringify(batch))>2*1024*1024)throw Error('outbox_too_large');
    // No browser-side assertion about a receipt is used as CPS authority.
    if(batch.notes.some(n=>n.target?.book!==profile.book_id))throw Error('editorial_book_scope_mismatch');
    const result=await receive(batch,profile);
    if(!Array.isArray(result?.receipts))throw Error('intake_result_unavailable');
    const receiptBatch={profile:result.profile,receipts:result.receipts};
    let returned;
    try{returned=await evaluate('window.__lbfEditorialOutbox.applyReceipts('+JSON.stringify(receiptBatch)+')');}
    catch{return {ok:false,status:'receipt_return_pending',received:result.receipts.length};}
    const complete=result.ok===true&&returned?.saved===result.receipts.length;
    return returnResults({ok:complete,status:complete?'received_and_returned':'receipt_return_incomplete',
      received:result.receipts.length,returned:returned?.saved??0});
  },120000);
}
