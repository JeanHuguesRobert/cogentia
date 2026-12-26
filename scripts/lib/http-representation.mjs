// RFC 9110 §§8.8.3, 13.1, 13.2.2. Selected successful GET/HEAD only.
// Call after routing, authorization and representation selection; never turn a
// missing or protected resource into a conditional success. No mutation API.
import {createHash} from 'node:crypto';
export function representationETag(type,bytes){return '"'+createHash('sha256').update(type).update('\0').update(bytes).digest('hex')+'"';}
const ows=s=>s.replace(/^[ \t]+|[ \t]+$/g,'');
// A comma can occur inside an opaque tag; splitting on commas is incorrect.
function parseTags(value){
 if(typeof value!=='string')return null;
 const s=ows(value);if(s==='*')return '*';
 const tags=[];const token=/(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"/y;let i=0;
 while(i<s.length){while(i<s.length&&/[ \t,]/.test(s[i]))i++;if(i===s.length)break;token.lastIndex=i;const m=token.exec(s);if(!m)return null;tags.push(m[0]);i=token.lastIndex;while(i<s.length&&/[ \t]/.test(s[i]))i++;if(i<s.length&&s[i]!==',')return null;}
 return tags.length?tags:null;
}
const weak=t=>t.replace(/^W\//,'');
const matches=(list,etag,strong)=>list==='*'||!!etag&&list.some(t=>strong?!t.startsWith('W/')&&!etag.startsWith('W/')&&t===etag:weak(t)===weak(etag));
function date(value){
 if(typeof value!=='string'||!(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value)||/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-[A-Z][a-z]{2}-\d{2} \d{2}:\d{2}:\d{2} GMT$/.test(value)||/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} [ \d]\d \d{2}:\d{2}:\d{2} \d{4}$/.test(value)))return NaN;
 return Date.parse(value);
}
export function evaluateReadPreconditions(headers,{etag,lastModified}={}){
 const match=parseTags(headers['if-match']);const none=parseTags(headers['if-none-match']);const modified=date(lastModified);
 // Invalid field values are ignored; valid higher-priority conditions win.
 if(match!==null){if(!matches(match,etag,true))return 412;}
 else {const since=date(headers['if-unmodified-since']);if(Number.isFinite(modified)&&Number.isFinite(since)&&modified>since)return 412;}
 if(none!==null){if(matches(none,etag,false))return 304;}
 else {const since=date(headers['if-modified-since']);if(Number.isFinite(modified)&&Number.isFinite(since)&&modified<=since)return 304;}
 return 200;
}
export function sendReadRepresentation(req,res,body,headers){
 if(!['GET','HEAD'].includes(req.method))throw Error('read_representation_method_required');
 const bytes=Buffer.isBuffer(body)?body:Buffer.from(body);
 const type=Object.entries(headers).find(([key])=>key.toLowerCase()==='content-type')?.[1]??'application/octet-stream';
 const h={...headers,ETag:representationETag(type,bytes)};
 const modified=Object.entries(headers).find(([key])=>key.toLowerCase()==='last-modified')?.[1];
 const status=evaluateReadPreconditions(req.headers,{etag:h.ETag,lastModified:modified});
 if(status===304){res.writeHead(304,h);res.end();return;}
 if(status===412){res.writeHead(412,{...h,'Content-Length':0});res.end();return;}
 res.writeHead(200,{...h,'Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
}
