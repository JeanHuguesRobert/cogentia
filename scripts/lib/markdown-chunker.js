/** Shared Markdown projection: preserve v1 identities for unaffected sections.
 * Line numbers are 1-based inclusive, columns (only for long physical lines)
 * are 1-based inclusive UTF-16 offsets. Text is never silently truncated.
 * The size bound matches the existing document-embedding transport contract,
 * not a tokenizer-specific guarantee.
 */
export const MARKDOWN_CHUNK_POLICY='markdown-v2';
export const MAX_MARKDOWN_CHUNK_CHARS=7000;

export function chunkMarkdown(raw,fallbackTitle){
 const lines=String(raw||'').split(/\r?\n/);
 let start=0;
 if(lines[0]==='---'){
  const end=lines.findIndex((line,i)=>i>0&&line==='---');
  if(end>0)start=end+1;
 }
 const result=[],stack=[];
 const title=fallbackTitle||'Document';
 let current={title,heading_path:title,start_line:start+1};
 // Record structural boundaries independently of the chunk size.
 // In particular, a heading-like line in a fenced example is not a heading.
 const breaks=new Set(),openers=new Set();
 let fence=null;
 function emit(section,from,to,text,headingPath=section.heading_path){
  if(text.trim())result.push({title:section.title,heading_path:headingPath,start_line:from+1,end_line:to,text});
 }
 function close(end){
  const first=current.start_line-1;
  const text=lines.slice(first,end).join('\n').trim();
  if(!text)return;
  const max=MAX_MARKDOWN_CHUNK_CHARS;
  // Preserve exactly the old text and ranges when the section is unaffected.
  if(text.length<=max){emit(current,first,end,text);return}
  let i=first;
  while(i<end){
   const line=lines[i];
   if(line.length>max){
    // One physical line can require several independently identified
    // fragments. Keep the actual source line and distinguish subranges.
    for(let offset=0;offset<line.length;){
     let stop=Math.min(offset+max,line.length);
     if(stop<line.length&&/[\uD800-\uDBFF]/.test(line[stop-1])&&/[\uDC00-\uDFFF]/.test(line[stop]))stop--;
     // Prefer a nearby whitespace boundary, without discarding it.
     if(stop<line.length){
      const floor=offset+Math.floor(max*0.8);
      for(let j=stop;j>floor;j--)if(/\s/u.test(line[j-1])){stop=j;break}
     }
     const piece=line.slice(offset,stop);
     emit(current,i,i+1,piece,current.heading_path+` [line ${i+1}, UTF-16 columns ${offset+1}-${stop}]`);
     offset=stop;
    }
    i++;continue;
   }
   let j=i,size=0,preferred=-1,preferredSize=0;
   while(j<end&&lines[j].length<=max){
    const next=size+(j>i?1:0)+lines[j].length;
    if(next>max)break;
    // A boundary before an opening fence keeps the block together
    // when it fits in the next fragment.
    if(j>i&&openers.has(j)){preferred=j;preferredSize=size}
    size=next;j++;
    if(breaks.has(j)){preferred=j;preferredSize=size}
   }
   // Blank paragraph/fence boundaries are preferable to an arbitrary split.
   // Always advance; huge code blocks may need to be split across lines.
   if(j<end&&preferred>i&&preferredSize>=max/2)j=preferred;
   emit(current,i,j,lines.slice(i,j).join('\n').trim());
   i=j;
  }
 }
 for(let i=start;i<lines.length;i++){
  const line=lines[i];
  const marker=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(fence){
   if(marker&&marker[1][0]===fence.char&&marker[1].length>=fence.length&&!marker[2].trim()){
    fence=null;breaks.add(i+1);
   }
   continue;
  }
  if(marker&&(marker[1][0]!=='`'||!marker[2].includes('`'))){
   fence={char:marker[1][0],length:marker[1].length};openers.add(i);continue;
  }
  if(!line.trim())breaks.add(i+1);
  // Retain the previous heading normalization for unaffected headings.
  const heading=line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
  if(!heading)continue;
  close(i);
  const level=heading[1].length,name=heading[2].trim();
  while(stack.length&&stack.at(-1).level>=level)stack.pop();
  stack.push({level,heading:name});
  current={title:name,heading_path:stack.map(h=>h.heading).join(' > '),start_line:i+1};
 }
 close(lines.length);
 return result;
}
