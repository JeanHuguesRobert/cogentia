/** A contribution mission and a non-singularized paper model, not an issuance. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { loadBookBiography, publicBiography, biographyHtml } from './book-biography.js';
import { SimplePdfDocument } from '../living-book-press/pdf-renderer.js';

const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
export const BASE_MISSION = 'Contribuer à ce Livre Vivant, afin d’enrichir, de corriger ou de prolonger les connaissances qu’il transmet.';
const INVITATION = 'Lisez, questionnez, apportez une source, proposez une correction ou une idée. Transmettez ce tract si vous souhaitez inviter d’autres lecteurs.';
const STATUS = 'Modèle non singularisé. Les deux champs sont vierges. Le code manuscrit prévaut lorsqu’il est renseigné. Le QR générique mène à la contribution, pas à un exemplaire enregistré.';
const mm = n => n * 72 / 25.4;

export function makeLivingTract(manifest, {profile, editionIdentity} = {}) {
  const b=manifest.book;
  if (!b || !/^[a-z0-9][a-z0-9-]*$/.test(b.id) || !/^[a-z0-9.-]+$/.test(b.canonical_host || '') ||
      !b.title || !b.canonical_host.includes('.')) throw new Error('Living tract requires a canonical book identity');
  const origin='https://'+b.canonical_host;
  if (profile && (profile.schema !== 'living-book.back-cover/v1' || profile.book_id !== b.id))
    throw new Error('Invalid back cover profile');
  const url=profile?.contribution_url || origin+'/contribuer.html';
  const parsed=new URL(url);
  if (parsed.origin!==origin || parsed.username || parsed.password || parsed.hash || parsed.search || !/^\/[a-zA-Z0-9_/-]+\.html$/.test(parsed.pathname))
    throw new Error('Contribution route must be on the canonical book origin');
  const model={
    schema:'living-book.tract-model/v1',book_id:b.id,model_id:b.id+':contribution',
    mission:{kind:'contribute-to-living-book',book_id:b.id,text:BASE_MISSION},
    title:profile?.title || b.title,description:profile?.description || b.description || b.subtitle || '',
    contribution_url:url,canonical_url:origin+'/',state:'model-not-singularized',
    edition_identity:editionIdentity ? {edition_id:editionIdentity.edition_id,code:editionIdentity.code} : null,
    cartouche:{width_mm:100,height_mm:45,qr_kind:'generic-contribution',original_code:null,handwritten_code:null}
  };
  if (typeof model.title!=='string' || typeof model.description!=='string' || model.title.length>160 || model.description.length>1000)
    throw new Error('Invalid tract editorial text');
  const q=QRCode.create(url,{errorCorrectionLevel:'M'}).modules;
  const matrix=Array.from({length:q.size},(_,y)=>Array.from({length:q.size},(_,x)=>Boolean(q.get(y,x))));
  return {model,matrix,invitation:INVITATION,status:STATUS};
}

export function loadLivingTract(project, manifest, editionIdentity) {
  const file=path.join(project,'projections','back-cover.json');
  if (fs.existsSync(file) && !fs.realpathSync(file).startsWith(fs.realpathSync(project)+path.sep))
    throw new Error('Back cover profile outside project');
  const profile=fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : undefined;
  const tract=makeLivingTract(manifest,{profile,editionIdentity});
  tract.biography=loadBookBiography(project,manifest.book.id);
  return {tract,profileFile:profile ? file : null};
}

export function qrSvg(tract) {
  const n=tract.matrix.length+8;
  const rects=tract.matrix.flatMap((row,y)=>row.map((v,x)=>v ? '<rect x="'+(x+4)+'" y="'+(y+4)+'" width="1" height="1"/>' : '')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges"><rect width="'+n+'" height="'+n+'" fill="white"/><g fill="black">'+rects+'</g></svg>';
}

export function tractHtml(tract,{qrHref}={}) {
  const m=tract.model;
  const qr=qrHref || 'data:image/svg+xml;base64,'+Buffer.from(qrSvg(tract)).toString('base64');
  return `<section class="living-back-cover" id="living-back-cover" style="break-before:page;border-top:2px solid #333;padding:2rem 0;color:#111;background:white">
<h2>${esc(m.title)} — Contribuer à la suite</h2>
<p>${esc(m.description)}</p><h3>Mission initiale</h3><p><strong>${esc(m.mission.text)}</strong></p><p>${esc(tract.invitation)}</p>
<p><a href="${esc(m.contribution_url)}">Contributions et corrections</a></p><p>${esc(m.contribution_url)}</p>
<div class="tract-cartouche" style="box-sizing:border-box;width:100mm;max-width:100%;min-height:45mm;border:1px dashed #555;padding:2mm;display:flex;align-items:center;gap:3mm;background:white;color:black">
<div style="width:32mm;text-align:center"><img alt="QR générique de contribution" style="width:30mm;height:30mm" src="${esc(qr)}" /><div style="font-size:8pt">QR du modèle</div></div>
<div style="flex:1;font-family:monospace;font-size:12pt"><div>3Code d’origine</div><div style="border:1px solid #444;height:9mm;background:white">___-___-___</div><div>3Code manuscrit</div><div style="border:1px solid #444;height:9mm;background:white">___-___-___</div></div></div>
<p>${esc(tract.status)}</p>${m.edition_identity ? '<p>3Code de l’édition (distinct du cartouche) : '+esc(m.edition_identity.code)+'</p>' : ''}
</section>`;
}

function wrap(text, max) {
  const lines=[];let line='';
  for(const word of String(text).split(/\s+/)) {
    if(line && (line+' '+word).length>max){lines.push(line);line='';}
    line+=(line?' ':'')+word;
  }
  if(line) lines.push(line);
  return lines;
}
export function addTractPage(doc,tract,measureWrap) {
  const page=doc.addPage(), W=doc.width,H=doc.height,m=tract.model;
  const margin=42;
  const compact=doc.format==='A5';
  if(compact && typeof measureWrap!=='function') throw Error('A5 tract requires measured text wrapping');
  let y=H-(compact?38:62);
  const block=(text,size=11,bold=false,max=82)=>{
    const font=bold?'F2':'F1';
    if(compact)size=Math.max(8,Math.min(14,size*0.8));
    for(const line of compact?measureWrap(text,W-2*margin,size,font):wrap(text,max)){
      doc.addText(page,line,margin,y,size,font);y-=size+(compact?3:5);
    }
    y-=compact?5:12;
  };
  block('TRACT VIVANT — CONTRIBUER A LA SUITE',12,true,68);
  block(m.title,20,true,45);
  block(m.description,11,false,79);
  block('MISSION INITIALE',12,true);
  block(m.mission.text,13,true,65);
  block(tract.invitation,11,false,79);
  block(m.contribution_url,11,true,78);
  const x=margin,h=mm(45),w=mm(100),bottom=y-h;
  if(bottom<(compact?100:160))throw new Error('Tract editorial text does not fit one '+doc.format+' page');
  doc.drawRect(page,x,bottom,w,h,true,false,0.3);
  const q=mm(30),n=tract.matrix.length+8,unit=q/n,qx=x+mm(3),qy=bottom+mm(10);
  // One vector rectangle per horizontal dark run, with a four-module quiet zone.
  for(let row=0;row<tract.matrix.length;row++){
    const values=tract.matrix[row];
    for(let col=0;col<values.length;){
      if(!values[col]){col++;continue;}
      let end=col+1;while(end<values.length&&values[end])end++;
      doc.drawRect(page,qx+(col+4)*unit,qy+(n-row-5)*unit,(end-col)*unit,unit,false,true,0,0);
      col=end;
    }
  }
  doc.addText(page,'QR du modele',qx,bottom+mm(4),8,'F1');
  const fx=x+mm(37),fw=mm(60);
  for(const [label,dy] of [['3Code d’origine',30],['3Code manuscrit',12]]){
    doc.addText(page,label,fx,bottom+mm(dy+10),10,'F2');
    doc.drawRect(page,fx,bottom+mm(dy),fw,mm(9),true,false);
    doc.addText(page,'___-___-___',fx+8,bottom+mm(dy+3),13,'F3');
  }
  y=bottom-24;block(tract.status,10,false,86);
  if(m.edition_identity) block('3Code de l’édition (distinct du cartouche) : '+m.edition_identity.code,10,false,80);
  if(compact && y<24)throw Error('A5 tract footer does not fit page');
  return page;
}

/** Public distribution surface; no registration or communication side effect. */
export function participationPage(tract) {
  const m=tract.model;
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title)} — Faire vivre ce Livre</title>
<link rel="canonical" href="${esc(m.canonical_url)}tract/index.html">
<style>
body{font:17px/1.6 system-ui,sans-serif;color:#222;background:#faf9f6;max-width:780px;margin:2rem auto;padding:0 1rem}
a{color:#174c85}a:focus-visible{outline:3px solid #174c85;outline-offset:3px}
.card{background:white;border:1px solid #ddd;border-radius:8px;padding:1.25rem;margin:1rem 0}
.action{display:inline-block;background:#174c85;color:white;padding:.65rem 1rem;border-radius:5px;text-decoration:none;font-weight:600}
h1,h2{line-height:1.2}img{max-width:100%;height:auto}.qr{width:128px}
</style></head><body>
<header><a href="${esc(m.canonical_url)}">Retour au Livre Vivant</a></header>
<main id="contenu"><h1>Faire vivre ce Livre</h1><p>${esc(m.title)}</p>
<p><strong>${esc(m.mission.text)}</strong></p>
<section class="card"><h2>1. Contribuer</h2><p>Une question, une source, une correction, un témoignage ou une proposition peuvent enrichir la prochaine édition.</p>
<a class="action" href="${esc(m.contribution_url)}">Contribuer au Livre</a></section>
<section class="card"><h2>2. Obtenir le tract</h2><p>Un modèle A4 à imprimer, photocopier ou transmettre. La mission reste la même.</p>
<p><a class="action" href="tract.pdf" download>Télécharger le tract PDF</a></p>
<p><a href="tract.html">Lire le tract</a> · <a href="tract-qr.svg">QR générique</a> · <a href="tract.json">Fiche du modèle</a></p>
<img class="qr" src="tract-qr.svg" alt="QR vers la contribution au Livre"></section>
<section class="card"><h2>3. Reproduire et transmettre</h2><p>Imprimez le PDF à 100 %, en noir et blanc ou en couleur. Vous pouvez en remettre une copie à une autre personne. Les champs du cartouche restent vierges tant que la copie n'est pas singularisée.</p><p>Vous pouvez aussi transmettre le lien de cette page.</p></section>
<section class="card"><h2>4. Singulariser un exemplaire</h2><p>Le raccordement à John pour demander et enregistrer un 3Code d'exemplaire est en préparation. Le modèle actuel ne crée ni code ni enregistrement. Le code de l'édition, s'il existe, n'est pas celui d'une copie.</p><p>Quand un code manuscrit a été régulièrement attribué et inscrit, il prévaut sur le code imprimé d'origine. Le QR générique reste une invitation à contribuer.</p></section>
<section class="card"><h2>La biographie contributive</h2><p>Suivre les jalons publics du Livre, les contributions et les transmissions documentées.</p><p><a class="action" href="biographie.html">Consulter la biographie</a></p></section>
</main><footer><p>Modèle non singularisé · aucune déclaration de fabrication, de détention ou d'acceptation de mission.</p></footer></body></html>`;
}

export function detachedTract(tract) {
  const doc=new SimplePdfDocument({format:'A4'});
  addTractPage(doc,tract);
  const biography=tract.biography || publicBiography(tract.model.book_id);
  const files={
    'tract.html':Buffer.from('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(tract.model.title)+' — Tract vivant</title><style>body{font:16px/1.5 system-ui;max-width:180mm;margin:12mm auto;padding:0 6mm}@media print{body{margin:0}.living-back-cover{break-before:auto!important}}</style></head><body>'+tractHtml(tract)+'</body></html>'),
    'tract.pdf':doc.build(),
    'tract-qr.svg':Buffer.from(qrSvg(tract)),
    'index.html':Buffer.from(participationPage(tract)),
    'biographie.html':Buffer.from(biographyHtml(tract,biography)),
    'biographie.json':Buffer.from(JSON.stringify(biography,null,2)+'\n')
  };
  const manifest={...tract.model,model_sha256:sha(JSON.stringify(tract.model)),files:Object.fromEntries(Object.entries(files).map(([name,data])=>[name,{sha256:sha(data),size:data.length}]))};
  files['tract.json']=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  return {files,manifest};
}
