// The host supplies a verified project binding and separately funded read
// operations. A notification never authorizes a mailbox read or a resume.
export async function collectRequestedMail({bridge,receipt,readInbox,arm}){
 const result=await readInbox();
 if(!result?.ok||!Array.isArray(result.messages))throw Error('mail_inbox_unavailable');
 for(const message of result.messages){
  // Ignore unrelated messages. The bridge validates the full route and body.
  let body;try{body=JSON.parse(message.text)}catch{continue}
  if(body?.profile!=='cop.mail-dispatch/v1'||body.receipt!==receipt||body.thread!==bridge.thread)continue;
  const staged=await bridge.stageDispatch(message,receipt);
  await arm(staged.checkpoint);
  return {status:'staged',checkpoint:staged.checkpoint,duplicate:staged.duplicate};
 }
 return {status:'waiting_for_mail'};
}
