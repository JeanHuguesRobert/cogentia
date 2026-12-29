// Fixed public benchmark, not a general answer generator.
// Select the complete status and thesis from the admitted S2 excerpt.
// No inference, no paraphrase, no assertion about actual deployment.
export function documentaryControl(fixture){
 const source=fixture.sources.find(s=>s.id==='S2');
 if(!source||source.visibility!=='public'||!source.text.startsWith('Ce document est une **source de travail**'))
  throw Error('documentary_control_source_missing');
 const paragraphs=source.text.split('\n\n');
 const thesis=paragraphs.indexOf('## 1. Thèse');
 if(thesis<0||!paragraphs[1]?.startsWith('Il ne constitue pas ')||!paragraphs[thesis+1]?.startsWith('**FractaVolta Seconde Vie**'))
  throw Error('documentary_control_structure_missing');
 const selected=[...paragraphs.slice(thesis+1,thesis+5),...paragraphs.slice(0,2)];
 return {answer:'Extraits du document de travail « FractaVolta Seconde Vie » :\n\n'+selected.join('\n\n'),
  source:{id:source.id,url:source.url},epistemic_status:'documentary_excerpt',inferences:0};
}
