'use strict';
document.getElementById('mail').addEventListener('submit',async event=>{
 event.preventDefault();
 const get=id=>document.getElementById(id).value;
 const out=document.getElementById('result');
 try{
  const actor=get('actor'),op=get('operation'),token=get('token');
  if(!token)throw Error('Jeton requis');
  const args=op==='status'?undefined:JSON.parse(get('args'));
  const mailbox=actor==='agent:jhn'?'john@mail.fractavolta.com':'john-worker@mail.fractavolta.com';
  if(op==='receive'&&!args.agent)args.agent=mailbox;
  if(op==='packet'){args.from=mailbox;args.to='john-worker@mail.fractavolta.com';}
  const route=op==='declare'?'/v1/agent/members/declare':'/v1/agent/mail/'+(op==='packet'?'send':op);
  const response=await fetch(route,{
   method:op==='status'?'GET':'POST',cache:'no-store',
   headers:{authorization:'Bearer '+token,'content-type':'application/json',
    'x-cogentia-actor':actor,'x-cogentia-mandate':'mandate:chatgpt-corpus-coding'},
   ...(args===undefined?{}:{body:JSON.stringify(args)})
  });
  out.textContent=JSON.stringify(await response.json(),null,2);
 }catch(error){out.textContent=error.message;}
});
