// Protected resident only. No execution admission or HTTP surface.
export function createNativePoolResident({fund,report=()=>{}}={}) {
  if(typeof fund!=='function')throw TypeError('native_pool_issuer_required');
  let pending=null;
  return function tick(){
    if(pending)return pending;
    pending=Promise.resolve().then(fund).then(result=>({ok:result?.ok===true,
      status:result?.ok===true?(result.already_funded?'already_funded':'funded'):'refused'}),
      ()=>({ok:false,status:'unavailable'})).then(result=>{report(result);return result;})
      .finally(()=>{pending=null});
    return pending;
  };
}
