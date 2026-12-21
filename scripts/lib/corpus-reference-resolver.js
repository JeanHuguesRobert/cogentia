// Resolve public GitHub references against a node-local inventory.
// No remote requests, no GitHub credentials, no guessing missing paths.
const sha = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i;
const encoded = parts => '/' + parts.map(encodeURIComponent).join('/');
function segments(url) {
  const values = url.pathname.split('/').slice(1);
  if (values.at(-1)==='') values.pop();
  return values.map(p => {
    const x=decodeURIComponent(p);
    if (!x || x==='.' || x==='..' || /[\/\\\x00-\x1f\x7f]/.test(x)) throw Error('invalid_reference_path');
    return x;
  });
}
export function createCorpusReferenceResolver(reader) {
  // One inventory per representation, lazily load each manifest once.
  const repos = new Map(reader.listRepos().map(r=>[r.origin.toLowerCase(),r]));
  const inventories = new Map();
  const pins = new Map();
  function inventory(repo) {
    if (!inventories.has(repo.name)) inventories.set(repo.name,reader.referenceInventory(repo.name));
    return inventories.get(repo.name);
  }
  function resolve(href, {format='html'}={}) {
    try {
      const url = new URL(href);
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
      const host=url.hostname.toLowerCase();
      if (!['github.com','raw.githubusercontent.com'].includes(host)) return null;
      const [owner,name,...tail]=segments(url);
      const repo=repos.get((owner+'/'+name.replace(/\.git$/i,'')).toLowerCase());
      if (!repo) return null;
      if (url.search && url.search !== '?plain=1' && url.search !== '?raw=true') return null;
      const source=inventory(repo);
      if (!source) return null;
      let kind=host==='raw.githubusercontent.com'?'raw':tail.shift(), ref=null, file='';
      if (kind) {
        if (!['blob','tree','raw'].includes(kind)) return null;
        if(tail[0]==='refs'&&tail[1]==='heads')tail.splice(0,2);
        const branch=source.branch.split('/');
        if(branch.every((x,i)=>tail[i]===x)){ref=source.branch;tail.splice(0,branch.length);}
        else ref=tail.shift();
        if (!ref) return null;
        file=tail.join('/');
      } else if(tail.length) return null;
      if (ref && ref!==source.branch && !sha.test(ref)) return null;
      const pin=ref && sha.test(ref)?ref.toLowerCase():null;
      // Historical URLs never silently alias latest bytes. Only an unchanged
      // currently public blob can be served at an older proven ancestor.
      let type=file?(source.files.has(file)?'file':source.directories.has(file)?'directory':null):'directory';
      if(!type || (kind==='tree'&&type!=='directory') || (['blob','raw'].includes(kind)&&type!=='file')) return null;
      if(type==='file' && source.files.get(file).size>source.maxResource) return null;
      if(pin && pin!==source.revision) {
        if(type!=='file')return null;
        const key=[repo.name,file,pin].join('\0');
        if(!pins.has(key)){
          // Bound extra ancestry probes caused by a single rendered document.
          if(pins.size>=32)return null;
          pins.set(key,reader.samePublishedBlobAtRevision(repo.name,file,pin));
        }
        if(!pins.get(key))return null;
      }
      let local=encoded([repo.name,...(file?file.split('/'):[])])+(type==='directory'?'/':'');
      const params=new URLSearchParams();
      if(pin)params.set('rev',pin);
      if(type==='file'&&(kind==='raw'||url.search==='?raw=true'))params.set('format','raw');
      else if(type==='file'&&format==='llm'&&/\.(md|markdown|txt)$/i.test(file))params.set('format','llm');
      if(params.size)local+='?'+params;
      if(url.hash)local+=url.hash;
      return {local,canonical:href,type,revision:pin||source.revision};
    } catch { return null; }
  }
  return {resolve};
}

// Keep original provenance in a separate reference map. This avoids
// corrupting Markdown link destinations or pretending the projection is RAW.
export function adaptCorpusText(text,resolver) {
  const refs=new Map();
  const adapted=text.replace(/https?:\/\/(?:github\.com|raw\.githubusercontent\.com)\/[^\s<>"'()[\]{}]+/gi,match=>{
    const url=match.replace(/[.,;:!?]+$/,'');
    const trailing=match.slice(url.length);
    const found=resolver.resolve(url,{format:'llm'});
    if(!found)return match;
    refs.set(found.local,found.canonical);
    return found.local+trailing;
  });
  const provenance=refs.size?'\n\n## Canonical GitHub references (provenance; use local links above)\n\n'+[...refs].map(([local,canonical])=>'- '+local+' — '+canonical).join('\n')+'\n':'';
  return {text:adapted+provenance,rewritten:refs.size};
}
