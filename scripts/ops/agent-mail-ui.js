'use strict';
const base='/cop/agent/mail';
const el=id=>document.getElementById(id);
const status=text=>{el('status').textContent=text;};
async function call(path,body){
 const response=await fetch(base+path,{method:body===undefined?'GET':'POST',cache:'no-store',
  credentials:'same-origin',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'request_failed');
 return data;
}
function showSession(data){
 el('login').hidden=!!data.authenticated;
 el('workspace').hidden=!data.authenticated;
 el('messages').replaceChildren();
 el('box').replaceChildren();
 for(const box of data.boxes||[]){
  const option=document.createElement('option');
  option.value=box.address;option.textContent=box.label+' · '+box.address;el('box').append(option);
 }
 el('read').disabled=!el('box').options.length;
}
function explain(error){
 if(error.message==='sign_in_failed')return 'Connexion refusée pour le Principal de John.';
 if(error.message==='sign_in_required'){showSession({authenticated:false});return 'Veuillez vous reconnecter.';}
 if(error.message==='try_later')return 'Trop de tentatives. Réessayez dans quelques minutes.';
 return 'Service indisponible. Réessayez dans un instant.';
}
el('login').addEventListener('submit',async event=>{
 event.preventDefault();status('Connexion…');
 try{
  const data=await call('/login',{email:el('email').value,password:el('password').value});
  showSession(data);status(data.boxes.length?'Connecté à John.':'Connecté. Aucune boîte disponible.');
 }catch(error){status(explain(error));}finally{el('password').value='';}
});
el('logout').addEventListener('click',async()=>{
 try{await call('/logout',{});showSession({authenticated:false});status('Déconnecté.');}
 catch(error){status(explain(error));}
});
el('mail').addEventListener('submit',async event=>{
 event.preventDefault();el('messages').replaceChildren();status('Lecture…');
 try{
  const data=await call('/receive',{address:el('box').value});
  for(const message of data.messages){
   const article=document.createElement('article');
   const title=document.createElement('h2');title.textContent=message.subject||'(Sans objet)';article.append(title);
   const meta=document.createElement('p');
   meta.textContent=[(message.from||[]).map(x=>x.name?x.name+' <'+x.email+'>':x.email).join(', '),message.receivedAt].filter(Boolean).join(' · ');
   article.append(meta);
   const body=document.createElement('pre');body.textContent=message.text||'';article.append(body);
   el('messages').append(article);
  }
  status(data.messages.length?data.messages.length+' message(s).':'La boîte est vide.');
 }catch(error){status(explain(error));}
});
call('/session').then(data=>{showSession(data);if(data.authenticated)status('Connecté à John.');})
 .catch(error=>status(explain(error)));
