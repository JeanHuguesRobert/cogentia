#!/usr/bin/env python3
"""Read-only independent mechanical review of a Factory candidate or flat freeze archive."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import posixpath
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

BOOK_FILES = ('book.html', 'book.pdf', 'book.epub')
TRACT_FILES = ('tract.html', 'tract.pdf', 'tract-qr.svg')
BASE_CHECKS = {'candidate_receipt','identity','date','rendered_file_digests','chapter_inventory','html_epub_identity','pdf_chapter_inventory','pdf_page_geometry','pdf_identity'}
TRACT_CHECKS = {'tract_identity','tract_file_digests','qr_decoded','tract_pdf_identity'}


def digest(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def normalized(s):
    return ' '.join(unicodedata.normalize('NFKC', s).replace('’', "'").replace('‘', "'").split())


class TextHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self.chapters, self.hidden = [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        if tag == 'article':
            id_ = dict(attrs).get('id', '')
            if re.fullmatch(r'chapitre-\d+', id_):
                self.chapters.append(id_)

    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.hidden:
            self.hidden -= 1

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)

    @property
    def text(self):
        return normalized(' '.join(self.parts))


def html_text(data):
    p = TextHTML()
    p.feed(data.decode('utf-8'))
    p.close()
    return p


def checked_file(root, name):
    # Flat manifest names only; input artifacts must be regular files.
    if not isinstance(name, str) or name in ('', '.', '..') or Path(name).name != name or '\\' in name:
        raise ValueError(f'invalid artifact name: {name!r}')
    p = root / name
    if p.is_symlink() or not p.is_file():
        raise ValueError(f'missing/nonregular artifact: {name}')
    return p


def verify_files(root, files, required):
    if not isinstance(files, dict) or not set(required) <= files.keys():
        raise ValueError('missing required file entries')
    out = {}
    for name, info in files.items():
        p = checked_file(root, name)
        actual = {'size': p.stat().st_size, 'sha256': digest(p)}
        if not isinstance(info, dict) or any(info.get(k) != v for k, v in actual.items()):
            raise ValueError(f'file digest/size mismatch: {name}')
        out[name] = actual
    return out


def read_epub(path):
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        if len(set(names)) != len(names) or z.testzip() is not None:
            raise ValueError('EPUB duplicate entries or CRC failure')
        if not names or names[0] != 'mimetype' or z.getinfo('mimetype').compress_type != zipfile.ZIP_STORED or z.read('mimetype') != b'application/epub+zip':
            raise ValueError('invalid EPUB mimetype')
        container = ET.fromstring(z.read('META-INF/container.xml'))
        rootfile = container.find('.//{*}rootfile').attrib['full-path']
        opf = ET.fromstring(z.read(rootfile))
        items = {x.attrib['id']: x.attrib['href'] for x in opf.findall('./{*}manifest/{*}item')}
        spine = [x.attrib['idref'] for x in opf.findall('./{*}spine/{*}itemref')]
        if not spine or len(set(spine)) != len(spine):
            raise ValueError('invalid EPUB spine')
        texts, chapters = [], []
        for id_ in spine:
            href = posixpath.normpath(posixpath.join(posixpath.dirname(rootfile), items[id_]))
            if href.startswith('../') or href.startswith('/'):
                raise ValueError('EPUB spine path outside package')
            tree = ET.fromstring(z.read(href))
            body = tree.find('.//{*}body')
            if body is None:
                raise ValueError(f'EPUB missing body: {href}')
            texts.append(normalized(' '.join(body.itertext())))
            if re.fullmatch(r'chapter-\d+', id_):
                chapters.append(id_)
        ident = opf.find('./{*}metadata/{*}identifier')
        date = opf.find('./{*}metadata/{*}date')
        return {'text': normalized(' '.join(texts)), 'chapters': chapters,
                'identifier': ident.text if ident is not None else None,
                'date': date.text if date is not None else None}


def validate_candidate_review(evidence, receipt, receipt_sha256):
    """Shared contract for the assembler and independent prepared-archive review."""
    if (not isinstance(evidence,dict) or evidence.get('schema')!='living-book.candidate-review/v1'
            or evidence.get('status')!='PASS' or evidence.get('errors')!=[]
            or evidence.get('grants_authority') is not False
            or evidence.get('receipt_sha256')!=receipt_sha256
            or evidence.get('identity')!=receipt['edition_identity']
            or evidence.get('edition_date')!=receipt['edition_date']):
        raise ValueError('passing review of these exact candidate bytes required')
    checks=evidence.get('checks',{})
    required=BASE_CHECKS | (TRACT_CHECKS if receipt.get('tract_model') else set())
    if not isinstance(checks,dict) or not required<=checks.keys() or any(not isinstance(x,dict) or x.get('ok') is not True for x in checks.values()):
        raise ValueError('review checks missing or unsuccessful')


def validate_archive_evidence(root, manifest, receipt, receipt_sha256, archive_files):
    """Validate embedded evidence, without imposing the new contract on old archives."""
    name='review-evidence.json'
    summary=manifest.get('review')
    if (not isinstance(summary,dict) or summary.get('evidence')!=name
            or name not in archive_files
            or summary.get('receipt_sha256')!=archive_files[name]['sha256']
            or summary.get('mechanical')!='PASS'
            or manifest.get('grants_authority') is not False):
        raise ValueError('review evidence missing or inconsistent with manifest')
    try:
        evidence=json.loads(checked_file(root,name).read_text())
        validate_candidate_review(evidence,receipt,receipt_sha256)
        if any(summary.get(k)!=evidence.get(k) for k in ('visual_judgment','content_parity')):
            raise ValueError('summary differs from receipt')
        if evidence.get('files')!=receipt['files'] or evidence['files']!={k:archive_files[k] for k in BOOK_FILES}:
            raise ValueError('book inventory differs from receipt')
        if receipt.get('tract_model') and evidence.get('tract_files')!={k:archive_files[k] for k in (*TRACT_FILES,'tract.json')}:
            raise ValueError('tract inventory differs from receipt')
    except (ValueError, KeyError, TypeError) as e:
        raise ValueError(f'review evidence: {e}') from e


def review(root, expected_code=None, expected_text=(), expected_manifest=None):
    import pypdfium2 as pdfium
    import zxingcpp
    from pypdf import PdfReader
    from importlib.metadata import version
    root = Path(root)
    flat = (root / 'render-receipt.json').is_file()
    receipt_path = checked_file(root, 'render-receipt.json' if flat else 'receipt.json')
    books, tracts = (root, root) if flat else (root / 'site', root / 'projections')
    receipt = json.loads(receipt_path.read_text())
    report = {'schema': 'living-book.candidate-review/v1', 'status': 'FAIL',
              'receipt_sha256': digest(receipt_path), 'checks': {}, 'errors': [],
              'grants_authority': False, 'visual_judgment': 'not_performed',
              'content_parity': 'chapter_inventory_and_requested_markers_only',
              'validators': {x: version(x) for x in ('pypdfium2', 'zxing-cpp', 'pypdf')}}
    def check(name, passed, detail=None):
        report['checks'][name] = {'ok': bool(passed), 'detail': detail}
        if not passed:
            report['errors'].append(name)
    identity = receipt.get('edition_identity', {})
    code, eid = identity.get('code'), identity.get('edition_id')
    date = receipt.get('edition_date')
    report['identity'] = identity
    report['edition_date'] = date
    check('candidate_receipt', receipt.get('schema') == 'living-book.final-candidate/v1' and receipt.get('status') == 'final-candidate-non-frozen' and receipt.get('frozen') is False)
    check('identity', isinstance(code, str) and bool(re.fullmatch(r'[A-Z0-9]{3}(?:-[A-Z0-9]{3}){2}', code)) and bool(eid) and identity.get('book_id') == receipt.get('book_id') and identity.get('state') == 'preparing' and (expected_code is None or code == expected_code), {'expected_code': expected_code, 'observed_code': code})
    check('date', isinstance(date, str) and bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', date)) and date == receipt.get('projection_date'))
    report['files'] = verify_files(books, receipt['files'], BOOK_FILES)
    check('rendered_file_digests', True)
    manifest_path = root / 'freeze-manifest.json'
    if flat or expected_manifest:
        manifest_path = checked_file(root, 'freeze-manifest.json')
        manifest = json.loads(manifest_path.read_text())
        manifest_digest = digest(manifest_path)
        check('archive_manifest', manifest.get('schema') == 'living-book.freeze-manifest/v1' and all(manifest.get(k) == v for k,v in {'book_id':receipt.get('book_id'),'edition_id':eid,'edition':identity.get('edition'),'code':code,'edition_date':date}.items()) and (expected_manifest is None or manifest_digest == expected_manifest), {'sha256':manifest_digest, 'expected':expected_manifest})
        required = (*BOOK_FILES, 'render-receipt.json', *TRACT_FILES, 'tract.json') if receipt.get('tract_model') else (*BOOK_FILES, 'render-receipt.json')
        report['archive_files'] = verify_files(root, manifest['files'], required)
        check('archive_file_digests', True)
        if manifest.get('status')=='candidate-reviewed':
            validate_archive_evidence(root,manifest,receipt,report['receipt_sha256'],report['archive_files'])
            check('archive_review_evidence', True)
    html = html_text(checked_file(books, 'book.html').read_bytes())
    epub = read_epub(checked_file(books, 'book.epub'))
    count = len(receipt.get('sources', []))
    check('chapter_inventory', count > 0 and html.chapters == [f'chapitre-{i}' for i in range(1,count+1)] and epub['chapters'] == [f'chapter-{i}' for i in range(1,count+1)], {'receipt':count,'html':len(html.chapters),'epub':len(epub['chapters'])})
    check('html_epub_identity', isinstance(code,str) and code in html.text and code in epub['text'] and isinstance(date,str) and date in html.text and epub['date']==date and epub['identifier']==f'urn:uuid:{eid}')
    pdf_path = checked_file(books, 'book.pdf')
    pdf = pdfium.PdfDocument(pdf_path)
    reader = PdfReader(pdf_path)
    raw_texts = [p.extract_text() or '' for p in reader.pages]
    texts = [normalized(t) for t in raw_texts]
    pdf_chapters = [int(m.group(1)) for t in raw_texts if (m := re.match(r'^CHAPITRE (\d+)\s*$', t.splitlines()[0] if t.splitlines() else ''))]
    check('pdf_chapter_inventory', pdf_chapters == list(range(1, count+1)), {'expected': count, 'observed': pdf_chapters})
    bad, bad_count, empty = [], 0, []
    for j in range(len(pdf)):
        page = pdf[j]
        tp = page.get_textpage()
        w,h = page.get_size()
        if not tp.count_chars() or not texts[j]: empty.append(j+1)
        for i in range(tp.count_chars()):
            ch = tp.get_text_range(i,1)
            if not ch.strip(): continue
            l,b,r,t = tp.get_charbox(i)
            if l<28 or r>w-28 or b<25 or t>h-25:
                bad_count += 1
                if len(bad)<12: bad.append([j+1, ch, [round(x,2) for x in (l,b,r,t)]])
        tp.close(); page.close()
    check('pdf_page_geometry', len(pdf)==len(texts) and len(pdf)>0 and not bad_count and not empty, {'pages':len(pdf),'outside_margin':bad_count,'examples':bad,'empty_text_pages':empty,'margin_points':{'horizontal':28,'vertical':25}})
    check('pdf_identity', bool(texts) and isinstance(code,str) and code in texts[0] and isinstance(date,str) and date in texts[0])
    all_pdf = normalized(' '.join(texts))
    for i, marker in enumerate(expected_text):
        m = normalized(marker)
        hits = {'html':m in html.text,'epub':m in epub['text'],'pdf':m in all_pdf}
        check(f'content_marker_{i+1}', bool(m) and all(hits.values()), {'marker':marker,'formats':hits})
    model = receipt.get('tract_model')
    if model is not None:
        declared = json.loads(checked_file(tracts,'tract.json').read_text())
        check('tract_identity', declared == model and model.get('edition_identity') == {'edition_id':eid,'code':code} and model.get('book_id') == receipt.get('book_id'))
        report['tract_files'] = verify_files(tracts, {k:model['files'][k] for k in TRACT_FILES}, TRACT_FILES)
        tract_json = checked_file(tracts, 'tract.json')
        report['tract_files']['tract.json'] = {'size':tract_json.stat().st_size,'sha256':digest(tract_json)}
        check('tract_file_digests', True)
        expected = model.get('contribution_url')
        detached = pdfium.PdfDocument(checked_file(tracts,'tract.pdf'))
        def decode(page):
            bitmap=page.render(scale=3, grayscale=True)
            try:
                im=zxingcpp.ImageView(memoryview(bitmap.buffer).cast("B"), bitmap.width, bitmap.height,
                                      zxingcpp.ImageFormat.Lum, bitmap.stride, 1)
                return [x.text for x in zxingcpp.read_barcodes(im, formats=zxingcpp.BarcodeFormat.QRCode)]
            finally:
                bitmap.close()
                page.close()
        qr={'fourth_cover':decode(pdf[len(pdf)-1]),'detached_tract':decode(detached[0])}
        check('qr_decoded', isinstance(expected,str) and expected.startswith('https://') and len(detached)==1 and all(v==[expected] for v in qr.values()), {'expected':expected,'decoded':qr})
        check('tract_pdf_identity', isinstance(code,str) and code in texts[-1] and code in normalized(PdfReader(checked_file(tracts,'tract.pdf')).pages[0].extract_text() or ''))
        detached.close()
    else:
        report['checks']['tract'] = {'ok':True,'detail':'not declared by render receipt'}
    pdf.close()
    report['status'] = 'PASS' if not report['errors'] else 'FAIL'
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--expect-code')
    parser.add_argument('--expect-text',action='append',default=[])
    parser.add_argument('--expect-manifest-sha256')
    args=parser.parse_args()
    try:
        report=review(args.directory,args.expect_code,args.expect_text,args.expect_manifest_sha256)
    except Exception as e:
        report={'schema':'living-book.candidate-review/v1','status':'FAIL','grants_authority':False,'errors':[f'{type(e).__name__}: {e}']}
    print(json.dumps(report,ensure_ascii=False,indent=2))
    return 0 if report['status']=='PASS' else 1

if __name__=='__main__':
    sys.exit(main())
