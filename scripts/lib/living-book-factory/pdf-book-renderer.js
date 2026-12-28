/**
 * Living Book Factory — PDF Book Renderer
 * Generates multi-page book preview PDFs for living book manuscripts.
 * Built directly on SimplePdfDocument with zero external dependencies.
 */

import crypto from 'node:crypto';
import { SimplePdfDocument } from '../living-book-press/pdf-renderer.js';
import { addTractPage } from './living-tract.js';

// Keep the full label and destination in the printable version.
function printText(text) {
  return text.replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\[([^\]\n]+)\]\(([^()\s]+)\)/g, '$1 ($2)');
}

// Only convert complete simple tables. Leave complex or malformed input intact.
function simpleRows(block) {
  const lines = block.split('\n').map(line => line.trim());
  if (lines.length < 3 || !lines.every(line => /^\|.*\|$/.test(line) && !line.includes('\\|') && !line.includes('\x60'))) return null;
  const [head, rule, ...rows] = lines.map(line => line.slice(1,-1).split('|').map(v => printText(v.trim())));
  if (head.length < 2 || head.length > 6 || ![rule,...rows].every(row => row.length === head.length)
    || !rule.every(value => /^:?-{3,}:?$/.test(value))) return null;
  return [head,...rows];
}

// Standard PDF Helvetica / Helvetica-Bold ASCII advance widths (1/1000 em).
// For accented or other WinAnsi characters use a conservative full-em bound;
// unsupported characters are rendered as '?' by SimplePdfDocument.
const asciiWidths = {
  F1: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  F2: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
};
export function textWidth(text, size, font = 'F1') {
  return Array.from(String(text), c => (asciiWidths[font]?.[c.codePointAt(0) - 32] ?? 1000) * size / 1000).reduce((a,b)=>a+b,0);
}
export function wrapText(text, maxWidth, size, font = 'F1') {
  const lines = [];
  let line = '';
  for (const word of String(text).trim().split(/\s+/).filter(Boolean)) {
    if (line && textWidth(line + ' ' + word, size, font) <= maxWidth) { line += ' ' + word; continue; }
    if (line) { lines.push(line); line = ''; }
    // Long URLs or unbroken tokens must also fit within the page.
    for (const c of word) {
      if (line && textWidth(line + c, size, font) > maxWidth) { lines.push(line); line = ''; }
      line += c;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderLivingBookPdf(bookMeta, chapters, {format='A4',coverJpeg=null,coverCredits=[],coverPixels=null}={}) {
  if (!['A4','A5'].includes(format)) throw new Error('Unsupported book PDF format');
  if (coverJpeg && format!=='A5') throw new Error('Illustrated cover proof requires A5');
  const doc = new SimplePdfDocument({ format });
  const W = doc.width;
  const H = doc.height;

  const {
    title = 'Living Book',
    subtitle = '',
    author = 'Jean Hugues Noël Robert, baron Mariani',
    publisher = 'Institut Mariani / C.O.R.S.I.C.A.',
    language = 'fr',
    date = new Date().toISOString().split('T')[0]
  } = bookMeta;

  const bodyWidth = W - 100;
  const footer = (p, number) => {
    const label = `Page ${number} | ${title}`;
    const size = Math.min(8, 8 * bodyWidth / Math.max(1,textWidth(label,8)));
    doc.addText(p, label, (W - textWidth(label,size))/2, 50, size, 'F1', 0.5);
  };

  // Page 1: Cover Page
  const p1 = doc.addPage();
  if (format==='A5') {
    // The full-resolution illustrated proof is a derived image, not a source
    // asset. A separate searchable colophon retains its documentary credits.
    if (coverJpeg) {
      const frame=doc.addJpeg(p1,coverJpeg,0,0,W,H);
      if (frame.width<1700||frame.height<2400||Math.abs(frame.width/frame.height-W/H)>0.01||
          (coverPixels&&(frame.width!==coverPixels[0]||frame.height!==coverPixels[1])))
        throw Error('A5 cover JPEG frame does not match proof resolution');
    }
    else {
      let y=H-62;
      for (const [label,size,font] of [
        ['LIVRE VIVANT — PROJECTION DE TRAVAIL',10,'F2'],
        [title,24,'F2'],[subtitle,14,'F1'],
        ['Edition en preparation — non gelee',10,'F1']
      ]) {
        for(const line of wrapText(label,bodyWidth,size,font)) {
          doc.addText(p1,line,50,y,size,font);y-=size+5;
        }
        y-=15;
      }
    }
    const colophon=doc.addPage();
    let y=H-60;
    const block=(value,size=10,font='F1')=>{
      for(const line of wrapText(value,bodyWidth,size,font)){
        if(y<55)throw Error('A5 colophon exceeds one page');
        doc.addText(colophon,line,50,y,size,font);y-=size+4;
      }
      y-=8;
    };
    block(title,18,'F2');block(subtitle,12);
    block('EPREUVE A5 — EDITION EN PREPARATION, NON GELEE',10,'F2');
    block('Direction editoriale : '+author);block('Editeur : '+publisher);
    block('Date de projection : '+date+' | Langue : '+language);
    block('Licence de composition : CC BY-SA 4.0');
    if(bookMeta.editionIdentity)block('3Code de cette edition : '+bookMeta.editionIdentity.code,10,'F2');
    for(const credit of coverCredits) block(credit,8);
  } else {
  doc.drawRect(p1, 30, 30, W - 60, H - 60, true, false, 0.2, 1);
  doc.drawRect(p1, 35, 35, W - 70, H - 70, true, false, 0.8, 1);

  // Top Badge
  doc.drawRect(p1, 50, H - 85, W - 100, 30, true, true, 0.3, 0.95);
  doc.addText(p1, bookMeta.finalCandidate ? 'LIVRE VIVANT — EDITION '+bookMeta.editionIdentity.edition.toUpperCase() : 'LIVRE VIVANT — PROJECTION DE TRAVAIL (EN PREPARATION)', 65, H - 67, 10, 'F2', 0.2);

  // Title & Subtitle: use measured widths and move subsequent blocks down.
  const titleLines = wrapText(title, bodyWidth, 22, 'F2');
  let titleY = H - 150;
  for (const line of titleLines) { doc.addText(p1,line,50,titleY,22,'F2',0); titleY -= 27; }
  let subY = titleY - 5;
  for (const line of wrapText(subtitle, bodyWidth, 11)) { doc.addText(p1,line,50,subY,11,'F1',0.3); subY -= 15; }
  const coverShift = Math.max(0, (H - 202) - subY);
  doc.drawLine(p1, 50, H - 220 - coverShift, W - 50, H - 220 - coverShift, 0.8, 1);

  // Colophon / Metadata box
  doc.drawRect(p1, 50, H - 360 - coverShift, W - 100, 110, true, true, 0.5, 0.98);
  doc.addText(p1, 'CADRE EDITORIAL & PROVENANCE', 65, H - 275 - coverShift, 10, 'F2', 0.2);
  doc.addText(p1, `Direction editoriale : ${author}`, 65, H - 295 - coverShift, 10, 'F1', 0.1);
  doc.addText(p1, `Editeur responsable : ${publisher}`, 65, H - 310 - coverShift, 10, 'F1', 0.1);
  doc.addText(p1, `${bookMeta.finalCandidate ? 'Date d edition' : 'Date de projection'} : ${date} | Langue : ${language}`, 65, H - 325 - coverShift, 9, 'F1', 0.3);
  doc.addText(p1, 'Licence : Creative Commons CC BY-SA 4.0 (Open Commons Default)', 65, H - 340 - coverShift, 9, 'F1', 0.3);

  // State Notice
  doc.drawRect(p1, 50, H - 470 - coverShift, W - 100, 80, true, true, 0.8, 0.96);
  doc.addText(p1, bookMeta.finalCandidate ? 'EDITION DATEE — DESIGN IN THE OPEN' : 'STATUT : PROJECTION EN PREPARATION — NON GELEE', 65, H - 410 - coverShift, 10, 'F2', 0.1);
  doc.addText(p1, bookMeta.finalCandidate ? 'Etat intermediaire assume, ouvert a la critique.' : 'Ce document constitue le tirage d\'epreuve du manuscrit courant.', 65, H - 430 - coverShift, 9, 'F1', 0.3);
  doc.addText(p1, bookMeta.finalCandidate ? 'Les editions suivantes poursuivent la recherche.' : 'Il ne vaut pas edition gelee ni certification.', 65, H - 445 - coverShift, 9, 'F1', 0.3);

  if (bookMeta.editionIdentity) doc.addText(p1, "3Code de cette edition : " + bookMeta.editionIdentity.code, 65, H - 485 - coverShift, 10, "F2", 0.1);

  // Footer on cover
  doc.addText(p1, bookMeta.finalCandidate ? 'Living Book Factory' : 'Living Book Factory • Projection de travail', W / 2 - 80, 50, 8, 'F1', 0.5);

  }

  // Page 2: Table of Contents (Sommaire)
  let tocPage, tocY, tocNumber = format==='A5' ? 2 : 1;
  function newTocPage() {
    tocPage = doc.addPage();
    tocNumber++;
    doc.drawRect(tocPage, 30, 30, W - 60, H - 60, true, false, 0.2, 1);
    doc.addText(tocPage, 'SOMMAIRE DU MANUSCRIT', 50, H - 70, 16, 'F2', 0);
    doc.drawLine(tocPage, 50, H - 80, W - 50, H - 80, 0.8, 1);
    tocY = H - 120;
  }
  function finishTocPage() {
    doc.addText(tocPage, `Page ${tocNumber} | Sommaire`, W / 2 - 40, 50, 8, 'F1', 0.5);
  }
  newTocPage();
  chapters.forEach((ch, idx) => {
    const lines = wrapText(`Chapitre ${idx + 1} : ${ch.title}`, W - 110, 11, 'F2');
    const subtitles = ch.subtitle ? wrapText(ch.subtitle, W - 130, 9) : [];
    const need = 14 * lines.length + 12 * subtitles.length + 10;
    if (tocY - need < 75) { finishTocPage(); newTocPage(); }
    for (const line of lines) {
      doc.addText(tocPage, line, 60, tocY, 11, 'F2', 0.1);
      tocY -= 14;
    }
    for (const line of subtitles) {
      doc.addText(tocPage, line, 80, tocY, 9, 'F1', 0.4);
      tocY -= 12;
    }
    tocY -= 10;
  });
  finishTocPage();

  // Chapters rendering
  let pageNum = tocNumber + 1;

  for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
    const ch = chapters[cIdx];
    let curPage = doc.addPage();
    doc.drawRect(curPage, 30, 30, W - 60, H - 60, true, false, 0.2, 1);

    // Chapter Header
    doc.addText(curPage, `CHAPITRE ${cIdx + 1}`, 50, H - 65, 10, 'F2', 0.4);
    let headerY = H - 85;
    for (const line of wrapText(ch.title,bodyWidth,14,'F2')) {
      doc.addText(curPage,line,50,headerY,14,'F2',0); headerY -= 18;
    }
    for (const line of wrapText(ch.subtitle || '',bodyWidth,10)) {
      doc.addText(curPage,line,50,headerY,10,'F1',0.3); headerY -= 14;
    }
    doc.drawLine(curPage,50,headerY-5,W-50,headerY-5,0.8,1);
    let curY = headerY - 25;
    const nextPage = () => {
      footer(curPage,pageNum++);
      curPage=doc.addPage(); doc.drawRect(curPage,30,30,W-60,H-60,true,false,0.2,1); curY=H-70;
    };

    // Split text into paragraphs
    const paragraphs = (ch.readerBody ?? ch.rawBody).split(/\n\s*\n/);

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) continue;

      const rows = trimmed.startsWith('|') && simpleRows(trimmed);
      if (rows) {
        const n = rows[0].length;
        const widths = rows[0].map((_,i) => Math.max(50,...rows.map(row => textWidth(row[i],9,'F2')+12)));
        const sum = widths.reduce((a,b) => a+b,0);
        const sizes = widths.map(w => 44 + (bodyWidth - n*44)*w/sum);
        const layout = rows.map((row,k) => row.map((cell,j) => wrapText(cell,sizes[j]-10,9,k?'F1':'F2')));
        const heights = layout.map(row => 10 + 12*Math.max(1,...row.map(cell => cell.length)));
        if (heights[0]+Math.max(...heights.slice(1)) < H-160) {
          const draw = k => {
            let x = 55;
            layout[k].forEach((cell,j) => {
              cell.forEach((line,i) => doc.addText(curPage,line,x,curY-12-i*12,9,k?'F1':'F2',0.1));
              x += sizes[j];
            });
            curY -= heights[k];
            doc.drawLine(curPage,50,curY,W-50,curY,k?0.8:0.35,0.6);
          };
          if (curY-heights[0]-heights[1] < 80) nextPage();
          draw(0);
          for (let k=1;k<rows.length;k++) {
            if (curY-heights[k] < 80) { nextPage(); draw(0); }
            draw(k);
          }
          curY -= 10;
          continue;
        }
      }
      if (trimmed.startsWith('#')) {
        // Heading: wrap at the actual font size and leave room for following text.
        const headingText = trimmed.replace(/^#+\s*/, '');
        const lines = wrapText(headingText,bodyWidth,12,'F2');
        if (curY - 10 - 16 * lines.length < 105) nextPage();
        curY -= 10;
        for (const line of lines) {
          if(curY < 80) nextPage();
          doc.addText(curPage,line,50,curY,12,'F2',0.1); curY -= 16;
        }
        curY -= 2;
      } else {
        const lines = wrapText(printText(trimmed).replace(/\n/g, ' '),bodyWidth,10);
        for (let i=0;i<lines.length;i++) {
          // Avoid sending only the last line of a paragraph to the next page.
          if (curY < 80 || (i===lines.length-2 && curY-14<80)) nextPage();
          doc.addText(curPage,lines[i],50,curY,10,'F1',0.15); curY -= 14;
        }
        curY -= 8;
      }
    }

    footer(curPage,pageNum);
    pageNum++;
  }

  if (bookMeta.tract) addTractPage(doc,bookMeta.tract,format==='A5' ? wrapText : undefined);
  const pdfBuffer = doc.build();
  const sha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');

  return {
    pdfBuffer,
    sha256,
    byteLength: pdfBuffer.length
  };
}
