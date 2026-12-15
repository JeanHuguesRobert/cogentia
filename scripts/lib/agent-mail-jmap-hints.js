import {createHash} from 'node:crypto';

// JMAP StateChange frames are hints. Actual messages and COP receipts must
// independently pass the existing admission and verification path.
export function localEventSourceUrl(template){
 const publicOrigin='https://mail.fractavolta.com',localOrigin='http://127.0.0.1:8080';
 if(typeof template!=='string')throw Error('jmap_eventsource_unavailable');
 const url=new URL(template.replace('{types}','Email').replace('{closeafter}','no').replace('{ping}','30'),publicOrigin);
 if(url.origin!==publicOrigin||url.username||url.password||url.pathname!=='/jmap/eventsource/'||
    [...url.searchParams.keys()].some(k=>!['types','closeafter','ping'].includes(k)))
   throw Error('jmap_eventsource_origin');
 return new URL(url.pathname+url.search,localOrigin);
}
export function createStateChangeDecoder(account,onChange){
 const decoder=new TextDecoder();let buffer='',last;
 return async chunk=>{
  buffer+=decoder.decode(chunk,{stream:true});
  buffer=buffer.replace(/\r\n/g,'\n');
  if(buffer.length>65536)throw Error('jmap_eventsource_frame_too_large');
  let end;
  while((end=buffer.indexOf('\n\n'))>=0){
   const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);
   const lines=frame.split('\n');
   if(lines.find(l=>l.startsWith('event:'))?.slice(6).trim()!=='state')continue;
   const data=lines.filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
   let state;try{state=JSON.parse(data)}catch{continue}
   const version=state?.changed?.[account]?.Email;
   if(typeof version!=='string'||version.length>256||version===last)continue;
   last=version;
   await onChange({state_hash:createHash('sha256').update(version).digest('hex')});
  }
 };
}
// Each connection requires its own authorized read allocation. The host
// bounds its lifetime and handles reconnects; no credential leaves here.
export async function watchLocalJmapMail({agent,authorize,credentialBroker,onChange,onConnected,signal,fetcher=fetch}){
 if(agent!=='john-worker@mail.fractavolta.com'||typeof onChange!=='function')
   throw Error('mail_hint_scope_invalid');
 const grant=await authorize({capability:'agent.mail.receive',agent,limit:1});
 if(grant?.authorized!==true||grant.actor!==agent||grant.agent!==agent||
    grant.principal!=='principal:jhn'||grant.capability!=='agent.mail.receive')throw Error('mail_hint_denied');
 let outcome='failed',connected=false;
 try{
  const {password}=await credentialBroker(agent);
  const headers={authorization:'Basic '+Buffer.from(agent+':'+password).toString('base64')};
  const session=await fetcher('http://127.0.0.1:8080/jmap/session',{headers,redirect:'error',signal});
  if(!session.ok)throw Error('jmap_session_failed');
  const data=await session.json(),account=data.primaryAccounts?.['urn:ietf:params:jmap:mail'];
  if(!account)throw Error('jmap_mail_account_missing');
  const response=await fetcher(localEventSourceUrl(data.eventSourceUrl),{
   headers:{...headers,accept:'text/event-stream'},redirect:'error',signal});
  if(!response.ok||!response.body)throw Error('jmap_eventsource_failed');
  connected=true;
  await onConnected?.();
  const decode=createStateChangeDecoder(account,onChange);
  for await(const chunk of response.body)await decode(chunk);
  outcome='completed';
 }catch(error){
  if(connected&&signal?.aborted)outcome='completed';
  else throw error;
 }finally{await grant.finalize?.({outcome})}
}
