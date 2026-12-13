import test from 'node:test';
import assert from 'node:assert/strict';
import {chunkMarkdown,MAX_MARKDOWN_CHUNK_CHARS as cap} from './markdown-chunker.js';
const verify=(raw,chunks,first=1)=>{
 const lines=raw.split(/\r?\n/);
 const covered=new Map();
 for(const c of chunks){
  assert.ok(c.text.length>0&&c.text.length<=cap);
  assert.ok(c.start_line>=first&&c.end_line<=lines.length&&c.start_line<=c.end_line);
  const columns=c.heading_path.match(/\[line (\d+), UTF-16 columns (\d+)-(\d+)\]$/);
  if(columns){
   assert.equal(c.start_line,c.end_line);
   assert.equal(c.start_line,Number(columns[1]));
   const a=Number(columns[2])-1,b=Number(columns[3]);
   assert.equal(c.text,lines[c.start_line-1].slice(a,b));
   const parts=covered.get(c.start_line)||[];
   parts.push([a,b]);covered.set(c.start_line,parts);
  }else{
   assert.equal(c.text,lines.slice(c.start_line-1,c.end_line).join('\n').trim());
   for(let l=c.start_line;l<=c.end_line;l++){
    assert.ok(!covered.has(l),'overlap at line '+l);
    covered.set(l,[[0,lines[l-1].length]]);
   }
  }
 }
 for(let l=first;l<=lines.length;l++){
  const parts=covered.get(l)||[];let offset=0;
  for(const [a,b] of parts){
   assert.ok(a>=offset,'overlapping column ranges');
   assert.equal(lines[l-1].slice(offset,a).trim(),'','uncovered text');
   offset=b;
  }
  assert.equal(lines[l-1].slice(offset).trim(),'','uncovered text at '+l);
 }
};
test('legacy heading chunks remain exactly identical, including source ranges',()=>{
 const raw='---\ntitle: T\n---\n\n# T\nAlpha\n\n## Sub\nBeta\n';
 assert.deepEqual(chunkMarkdown(raw,'T'),[
  {title:'T',heading_path:'T',start_line:5,end_line:7,text:'# T\nAlpha'},
  {title:'Sub',heading_path:'T > Sub',start_line:8,end_line:10,text:'## Sub\nBeta'},
 ]);
});
test('preamble is indexed, metadata excluded and fenced headings are not sections',()=>{
 const raw=['---','title: T','---','preamble','','# T','````md','# not a title','```','## also code','````','  ## Actual','text','~~~','# example','~~~'].join('\r\n');
 const chunks=chunkMarkdown(raw,'T');
 assert.equal(chunks.length,3);assert.equal(chunks[0].text,'preamble');assert.equal(chunks[0].start_line,4);
 assert.equal(chunks[1].heading_path,'T');assert.equal(chunks[2].heading_path,'T > Actual');
 verify(raw,chunks,4);
});
test('large sections, oversized fenced blocks and single-line Unicode preserve all nonblank source content',()=>{
 const raw=['intro','# Heading',...Array.from({length:400},(_,i)=>'paragraph '+i+' '+ 'a'.repeat(65)), '', '```',...Array.from({length:180},(_,i)=>'# sample '+i+' '+ 'x'.repeat(90)), '```','## Next','x'.repeat(6999)+'😀'+'b'.repeat(14000),'tail'].join('\n');
 const chunks=chunkMarkdown(raw,'T');
 verify(raw,chunks);
 assert.ok(chunks.length>6);
 assert.ok(chunks.some(c=>c.heading_path.includes('UTF-16 columns')));
 assert.ok(chunks.every(c=>!/[\uD800-\uDBFF]$/.test(c.text)&&!/^[\uDC00-\uDFFF]/.test(c.text)));
 assert.ok(chunks.every(c=>!c.heading_path.includes('sample')));
 assert.deepEqual(chunkMarkdown(raw,'T'),chunks);
});
test('repeated pieces of one physical line have distinct fragment identities',()=>{
 const raw='a'.repeat(cap*3);
 const chunks=chunkMarkdown(raw,'T');
 verify(raw,chunks);
 assert.equal(chunks.length,3);
 assert.equal(new Set(chunks.map(c=>c.heading_path)).size,3);
 assert.ok(chunks.every(c=>c.start_line===1&&c.end_line===1));
});
test('plain text, blank documents and exact boundary',()=>{
 for(const raw of ['', ' \n ', 'x'.repeat(cap), 'x'.repeat(cap+1), '---\ntitle: T\n---\n']) {
  const chunks=chunkMarkdown(raw,'T');
  verify(raw,chunks,raw.startsWith('---\n')?4:1);
 }
});
