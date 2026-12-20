import {createHash} from 'node:crypto';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validRun=run=>typeof run==='string'&&/^[A-Za-z0-9._-]{1,70}$/.test(run);

export function mailJoinBinding(run){
  if(!validRun(run))throw Error('invalid_run');
  return {principal:'principal:jhn',project:'project:jhn',twin:'twin:jhn',
    sender_ref:'agent:jhn',recipient_ref:'agent:jhn.subagent:worker',
    from:'john@mail.fractavolta.com',to:'john-worker@mail.fractavolta.com',
    parent_ref:'packet:mail-parent-'+run,child_ref:'packet:mail-child-'+run,join_id:'inbox-'+run};
}

export function mailPacketReferences({principal,project,twin,parent_ref,join_id,
  child_ref,sender_ref,recipient_ref,from,to}){
  const thread=digest(['cop.mail-wake/v1',principal,project,twin,parent_ref,join_id]);
  const route=digest([thread,child_ref,sender_ref,recipient_ref,from,to]);
  return {thread,route};
}

// Only render a link when the identifiers resolve to the existing mail join.
export function parseMailDispatch(body){
  if(typeof body!=='string'||body.length>1024)return null;
  let m;
  try{m=JSON.parse(body)}catch{return null}
  if(!m||Object.keys(m).length!==4||m.profile!=='cop.mail-dispatch/v1'||
     typeof m.receipt!=='string'||!m.receipt.startsWith('read:'))return null;
  const run=m.receipt.slice(5);
  if(!validRun(run))return null;
  const binding=mailJoinBinding(run),{thread,route}=mailPacketReferences(binding);
  if(m.thread!==thread||m.route!==route)return null;
  return {run,binding,thread,route,receipt:m.receipt};
}

export function mailDispatchHtml(body){
  const ref=parseMailDispatch(body);
  if(!ref)return null;
  const url='https://jhn.baronsmariani.org/cop/agent/mail?thread='+ref.thread;
  return '<p>John demande à son worker de lire le courrier associé à ce travail.</p>'+
    '<p><a href="'+url+'#thread">Voir le travail</a> · '+
    '<a href="'+url+'#route">Voir le trajet</a> · '+
    '<a href="'+url+'#receipt">Voir le reçu attendu</a></p>'+
    '<p>Référence du reçu : '+ref.receipt+'</p>';
}
