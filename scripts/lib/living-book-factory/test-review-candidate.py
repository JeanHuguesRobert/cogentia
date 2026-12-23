#!/usr/bin/env python3
"""Exercise independent review against real Factory output and corrupted copies."""
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from pypdf import PdfReader, PdfWriter

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
spec = importlib.util.spec_from_file_location('candidate_review', HERE / 'review-candidate.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
CODE = '3D9-8AJ-AYZ'
MARKER = 'Independent content marker'


def write_json(path, data):
    path.write_text(json.dumps(data))


def rehash(path):
    return {'size':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


class ReviewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.root = Path(cls.tmp.name)
        project = cls.root / 'book'
        (project / 'projections').mkdir(parents=True)
        identity = {'schema':'living-book.edition-identity/v1','book_id':'fixture','edition':'n1','edition_id':'92561acb-114c-4afa-9b43-f62247d58e01','code':CODE,'state':'preparing','registry_revision':1,'canonical_url':'https://fixture.example'}
        write_json(project/'manifest.yml', {'book':{'id':'fixture','title':'Fixture','canonical_host':'fixture.example'},'projection':{'selection':'projections/working.yml'}})
        write_json(project/'projections/identity.json',identity)
        write_json(project/'projections/working.yml',{'status':'working','frozen':False,'chapters':['chapter.md'],'edition_identity':'projections/identity.json'})
        (project/'chapter.md').write_text('---\ntitle: Fixture chapter\nvisibility: public\n---\n\n'+MARKER+'.\n')
        cls.candidate = cls.root/'candidate'
        subprocess.run(['node',str(REPO/'scripts/living-book.js'),'render',str(project),'--out',str(cls.candidate),'--date','2026-12-23','--final-candidate','--json'],cwd=REPO,check=True,capture_output=True)

    def copy(self, name):
        return Path(shutil.copytree(self.candidate,self.root/name))

    def test_valid(self):
        r=review.review(self.candidate,CODE,[MARKER]); self.assertEqual(r['status'],'PASS',r['errors']); self.assertFalse(r['grants_authority']); self.assertTrue(r['checks']['qr_decoded']['ok'])

    def test_wrong_expected_identity_and_marker(self):
        r=review.review(self.candidate,'AAA-BBB-CCC',['absent marker']); self.assertEqual(r['status'],'FAIL'); self.assertIn('identity',r['errors']); self.assertIn('content_marker_1',r['errors'])

    def test_changed_bytes(self):
        p=self.copy('changed'); (p/'site/book.html').write_bytes(b'changed');
        with self.assertRaisesRegex(ValueError,'file digest/size mismatch: book.html'): review.review(p)

    def test_missing_qr_even_with_consistent_hashes(self):
        p=self.copy('no-qr'); receipt=json.loads((p/'receipt.json').read_text()); tract=p/'projections/tract.pdf'; w=PdfWriter(); w.add_page(PdfReader(p/'site/book.pdf').pages[0]); w.write(tract); receipt['tract_model']['files']['tract.pdf']=rehash(tract); write_json(p/'projections/tract.json',receipt['tract_model']); write_json(p/'receipt.json',receipt)
        r=review.review(p); self.assertEqual(r['status'],'FAIL'); self.assertIn('qr_decoded',r['errors'])

    def test_geometry_even_with_consistent_hashes(self):
        p=self.copy('overflow'); pdf=p/'site/book.pdf'
        # Append an independently generated out-of-margin glyph string to the cover.
        from pypdf.generic import DecodedStreamObject, NameObject
        w=PdfWriter(clone_from=pdf); page=w.pages[0]; stream=DecodedStreamObject(); stream.set_data(page.get_contents().get_data()+b'\nBT /F1 12 Tf 540 500 Td (Outside margin) Tj ET\n'); page[NameObject('/Contents')]=w._add_object(stream); target=p/'replacement.pdf'; w.write(target); target.replace(pdf); receipt=json.loads((p/'receipt.json').read_text()); receipt['files']['book.pdf']=rehash(pdf); write_json(p/'receipt.json',receipt)
        r=review.review(p); self.assertEqual(r['status'],'FAIL'); self.assertIn('pdf_page_geometry',r['errors'])


if __name__=='__main__':
    unittest.main()
