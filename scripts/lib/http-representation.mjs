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
// RFC 9110 §§13.1.5, 14.1.2, 14.2. Single byte range, no multipart.
// Invalid/unknown/multiple ranges fall back to the full representation.
export function selectByteRange(value,length){
 if(typeof value!=='string'||value.length>8192||length===0)return null;
 const m=/^bytes=([0-9]*)-([0-9]*)$/i.exec(ows(value));
 if(!m||(!m[1]&&!m[2]))return null;
 const size=BigInt(length);
 if(!m[1]){const suffix=BigInt(m[2]);if(suffix===0n)return {unsatisfiable:true};return {start:Number(suffix>=size?0n:size-suffix),end:length-1};}
 const start=BigInt(m[1]),end=m[2]?BigInt(m[2]):size-1n;
 if(m[2]&&end<start)return null;
 if(start>=size)return {unsatisfiable:true};
 return {start:Number(start),end:Number(end>=size?size-1n:end)};
}
function ifRangeMatches(value,etag){
 if(value===undefined)return true;
 // Only the content-derived strong ETag is asserted strong here.
 // HTTP-date validators are not asserted strong and trigger a full response.
 return typeof value==='string'&&ows(value)===etag&&!etag.startsWith('W/');
}
export function sendReadRepresentation(req,res,body,headers){
 if(!['GET','HEAD'].includes(req.method))throw Error('read_representation_method_required');
 const bytes=Buffer.isBuffer(body)?body:Buffer.from(body);
 const type=Object.entries(headers).find(([key])=>key.toLowerCase()==='content-type')?.[1]??'application/octet-stream';
 const h={...headers,ETag:representationETag(type,bytes),'Accept-Ranges':'bytes'};
 const modified=Object.entries(headers).find(([key])=>key.toLowerCase()==='last-modified')?.[1];
 const status=evaluateReadPreconditions(req.headers,{etag:h.ETag,lastModified:modified});
 if(status===304){res.writeHead(304,h);res.end();return;}
 if(status===412){res.writeHead(412,{...h,'Content-Length':0});res.end();return;}
 if(req.method==='GET'&&ifRangeMatches(req.headers['if-range'],h.ETag)){
  const range=selectByteRange(req.headers.range,bytes.length);
  if(range?.unsatisfiable){res.writeHead(416,{...h,'Content-Range':'bytes */'+bytes.length,'Content-Length':0});res.end();return;}
  if(range){const part=bytes.subarray(range.start,range.end+1);res.writeHead(206,{...h,'Content-Range':`bytes ${range.start}-${range.end}/${bytes.length}`,'Content-Length':part.length});res.end(part);return;}
 }
 res.writeHead(200,{...h,'Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
}
