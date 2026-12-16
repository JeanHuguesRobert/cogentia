/** Read-only mailbox API using the existing JHN web session. */
import { randomUUID } from 'node:crypto';
import { createJhnAuthSessionVerifier } from '../../../inseme/apps/platform/scripts/lib/jhn-auth-session-verifier.js';
import { createVaultPrincipalPreflight } from '../../../inseme/apps/platform/scripts/lib/vault-principal-preflight.js';

export function createPrincipalMailIdentity() {
  let preflight;
  return { async authenticate({session}) {
    if (!preflight) {
      const {createSupabaseClient}=await import('../../../inseme/apps/platform/scripts/lib/config.js');
      const client=createSupabaseClient();
      preflight=createVaultPrincipalPreflight({client,authenticateHuman:createJhnAuthSessionVerifier({authClient:client})});
    }
    return preflight.inspect({session});
  }};
}

export function createPrincipalMailApi({identity,viewer,origin='https://jhn.baronsmariani.org',
  apiOrigin='https://cogentia.fractavolta.com',log=event=>console.info(JSON.stringify(event)),now=()=>Date.now()}={}) {
  const host=new URL(apiOrigin).host.toLowerCase();
  return async function handle(req,res,{method,pathOnly,readBody}) {
    const started=now(),request_id=randomUUID();
    const route=pathOnly.slice('/cop/agent/mail-api/'.length);
    const finish=(status,category,data)=>{
      log({kind:'principal_mail.request.v1',request_id,route:['boxes','receive'].includes(route)?route:'unknown',
        status,category,duration_ms:Math.max(0,now()-started)});
      res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
        'x-content-type-options':'nosniff','x-request-id':request_id,
        ...(req.headers.origin===origin?{'access-control-allow-origin':origin,'vary':'Origin',
          'access-control-expose-headers':'x-request-id'}:{})});
      res.end(JSON.stringify(data));
    };
    const error=(status,category)=>finish(status,category,{ok:false,error:category,request_id});
    if (!['boxes','receive'].includes(route)) return error(404,'not_found');
    if (method==='OPTIONS') {
      if (String(req.headers.host||'').toLowerCase()!==host || req.headers.origin!==origin) return error(403,'origin_denied');
      res.writeHead(204,{'access-control-allow-origin':origin,'vary':'Origin',
        'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'Authorization, Content-Type',
        'access-control-max-age':'600','cache-control':'no-store'});
      return res.end();
    }
    if (method!==({boxes:'GET',receive:'POST'})[route]) return error(405,'method_not_allowed');
    if (String(req.headers.host||'').toLowerCase()!==host ||
        (req.headers.origin && req.headers.origin!==origin) ||
        (method==='POST' && req.headers.origin!==origin)) return error(403,'origin_denied');
    const match=/^Bearer\s+([^\s]{10,8192})$/i.exec(String(req.headers.authorization||''));
    if (!match) return error(401,'session_required');
    try {
      const session={accessToken:match[1]};
      const proof=await identity.authenticate({session});
      if (proof?.authenticated!==true || proof.principal_ref!=='principal:jhn') return error(403,'principal_denied');
      if (route==='boxes') return finish(200,'listed',{ok:true,boxes:await viewer.list({session})});
      let body;
      try {body=JSON.parse(await readBody(req,4096));} catch {return error(400,'invalid_request');}
      if (!body || typeof body.address!=='string' || body.address.length>254) return error(400,'invalid_request');
      return finish(200,'received',await viewer.receive({session,address:body.address,limit:20}));
    } catch {return error(503,'mail_unavailable');}
  };
}
