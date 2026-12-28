#!/usr/bin/env python3
"""Exercise independent review against real Factory output and corrupted copies."""
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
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
        write_json(project/'living-book.yml', {'book':{'id':'fixture','title':'Fixture','canonical_host':'fixture.example'},'projection':{'selection':'projections/working.yml'}})
        write_json(project/'projections/identity.json',identity)
        write_json(project/'projections/working.yml',{'status':'working','frozen':False,'chapters':['chapter.md'],'edition_identity':'projections/identity.json'})
        (project/'chapter.md').write_text('---\ntitle: Fixture chapter\nvisibility: public\n---\n\n'+MARKER+'.\n')
        cls.project = project
        def git(*args):
            return subprocess.check_output(['git','-C',str(project),*args],stderr=subprocess.PIPE).decode().strip()
        git('init','-q'); git('add','.'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Fixture sources')
        cls.source_commit = git('rev-parse','HEAD')
        (project/'chapter.md').write_text('Divergent fixture source')
        git('add','chapter.md'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Divergent source')
        cls.divergent_commit = git('rev-parse','HEAD')
        git('checkout','-q',cls.source_commit)
        cls.factory_commit = subprocess.check_output(['git','-C',str(REPO),'rev-parse','HEAD']).decode().strip()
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

    def prepare(self, candidate, evidence, out, commit=None, resume=False):
        path = self.root/(out.name+'-review.json')
        write_json(path,evidence)
        result = subprocess.run([sys.executable,str(HERE/'prepare-freeze.py'),str(candidate),
            '--review',str(path),'--source-repo',str(self.project),
            '--source-commit',commit or self.source_commit,'--factory-commit',self.factory_commit,
            '--out',str(out)]+(['--resume'] if resume else []),capture_output=True,text=True)
        return result.returncode,json.loads(result.stdout)

    def test_prepare_repeatable_and_archive_review(self):
        evidence=review.review(self.candidate,CODE,[MARKER]); self.assertEqual(evidence['status'],'PASS')
        a,b=self.root/'package-a',self.root/'package-b'
        for out in (a,b):
            rc,result=self.prepare(self.candidate,evidence,out)
            self.assertEqual(rc,0,result); self.assertEqual(result['status'],'PREPARED_NOT_FROZEN'); self.assertFalse(result['grants_authority'])
            self.assertEqual(result['manifest_sha256'],rehash(out/'freeze-manifest.json')['sha256'])
            manifest=json.loads((out/'freeze-manifest.json').read_text())
            self.assertFalse(manifest['frozen']); self.assertFalse(manifest['grants_authority'])
            r=review.review(out,CODE,[MARKER],result['manifest_sha256']); self.assertEqual(r['status'],'PASS',r['errors'])
        self.assertEqual({p.name:rehash(p) for p in a.iterdir()},{p.name:rehash(p) for p in b.iterdir()})
        before={p.name:rehash(p) for p in a.iterdir()}
        rc,result=self.prepare(self.candidate,evidence,a)
        self.assertNotEqual(rc,0); self.assertEqual(result['status'],'FAIL'); self.assertIn('new directory',result['error'])
        self.assertEqual(before,{p.name:rehash(p) for p in a.iterdir()})

    def test_resume_exact_package_only(self):
        evidence=review.review(self.candidate,CODE,[MARKER])
        out=self.root/'resume-package'
        rc,first=self.prepare(self.candidate,evidence,out,resume=True)
        self.assertEqual(rc,0,first); self.assertFalse(first['reused'])
        def snapshot():
            return {p.name:(rehash(p),p.stat().st_mtime_ns) for p in out.iterdir()}
        before=snapshot()
        rc,again=self.prepare(self.candidate,evidence,out,resume=True)
        self.assertEqual(rc,0,again); self.assertTrue(again['reused'])
        self.assertEqual(first['manifest_sha256'],again['manifest_sha256'])
        self.assertEqual(before,snapshot())
        for name in ('unexpected.txt','book.html'):
            with self.subTest(name=name):
                path=out/name
                prior=path.read_bytes() if path.exists() else None
                path.write_bytes(b'changed')
                before=snapshot()
                rc,result=self.prepare(self.candidate,evidence,out,resume=True)
                self.assertNotEqual(rc,0); self.assertIn('output verification failed',result['error'])
                self.assertEqual(before,snapshot())
                if prior is None: path.unlink()
                else: path.write_bytes(prior)
        rc,result=self.prepare(self.candidate,evidence,out,commit=self.divergent_commit,resume=True)
        self.assertNotEqual(rc,0); self.assertIn('source commit differs',result['error'])

    def test_automatic_review_and_exact_request_resume(self):
        out=self.root/'automatic-package'
        args=[sys.executable,str(HERE/'prepare-freeze.py'),str(self.candidate),
              '--source-repo',str(self.project),'--source-commit',self.source_commit,
              '--factory-commit',self.factory_commit,'--out',str(out),'--resume']
        def run(*flags):
            result=subprocess.run(args+list(flags),capture_output=True,text=True)
            return result.returncode,json.loads(result.stdout)
        rc,result=run('--expect-code',CODE,'--expect-text','absent marker')
        self.assertNotEqual(rc,0,result); self.assertIn('content_marker_1',result['error']); self.assertFalse(out.exists())
        rc,result=run('--expect-code',CODE,'--expect-text',MARKER)
        self.assertEqual(rc,0,result); self.assertFalse(result['reused'])
        self.assertEqual(review.review(out,CODE,[MARKER],result['manifest_sha256'])['status'],'PASS')
        before={p.name:(rehash(p),p.stat().st_mtime_ns) for p in out.iterdir()}
        rc,result=run('--expect-code',CODE,'--expect-text',MARKER)
        self.assertEqual(rc,0,result); self.assertTrue(result['reused'])
        for flags in (('--expect-code','AAA-BBB-CCC','--expect-text',MARKER),
                      ('--expect-code',CODE),('--expect-code',CODE,'--expect-text','another marker')):
            rc,result=run(*flags); self.assertNotEqual(rc,0,result)
        self.assertEqual(before,{p.name:(rehash(p),p.stat().st_mtime_ns) for p in out.iterdir()})

    def test_prepared_archive_evidence_contract(self):
        evidence=review.review(self.candidate,CODE,[MARKER])
        original=self.root/'evidence-original'
        rc,result=self.prepare(self.candidate,evidence,original)
        self.assertEqual(rc,0,result)
        self.assertEqual(review.review(original,CODE)['status'],'PASS')
        for case in ('missing-entry','wrong-digest','wrong-receipt','failed-review','missing-check','wrong-files'):
            with self.subTest(case=case):
                archive=Path(shutil.copytree(original,self.root/('evidence-'+case)))
                mp=archive/'freeze-manifest.json'
                ep=archive/'review-evidence.json'
                m=json.loads(mp.read_text())
                e=json.loads(ep.read_text())
                if case=='missing-entry':
                    del m['files']['review-evidence.json']
                    ep.unlink()
                elif case=='wrong-digest':
                    m['review']['receipt_sha256']='0'*64
                else:
                    if case=='wrong-receipt': e['receipt_sha256']='0'*64
                    elif case=='failed-review': e['status']='FAIL'
                    elif case=='missing-check': del e['checks']['qr_decoded']
                    elif case=='wrong-files': e['files']['book.pdf']['sha256']='0'*64
                    write_json(ep,e)
                    m['files']['review-evidence.json']=rehash(ep)
                    m['review']['receipt_sha256']=rehash(ep)['sha256']
                write_json(mp,m)
                with self.assertRaisesRegex(ValueError,'review evidence'):
                    review.review(archive,CODE)
        historical=Path(shutil.copytree(original,self.root/'evidence-historical'))
        mp=historical/'freeze-manifest.json'
        m=json.loads(mp.read_text())
        del m['review']
        del m['files']['review-evidence.json']
        m['status']='frozen'
        m['frozen']=True
        (historical/'review-evidence.json').unlink()
        write_json(mp,m)
        self.assertEqual(review.review(historical,CODE)['status'],'PASS')

    def test_prepare_refusals_leave_no_output(self):
        evidence=review.review(self.candidate,CODE,[MARKER]); self.assertEqual(evidence['status'],'PASS')
        import copy
        failed=copy.deepcopy(evidence); failed['status']='FAIL'
        incomplete=copy.deepcopy(evidence); del incomplete['checks']['qr_decoded']
        stale=self.copy('stale-preparation'); (stale/'site/book.html').write_bytes(b'changed after review')
        cases=[('failed',self.candidate,failed,None,'passing review'),
               ('incomplete',self.candidate,incomplete,None,'checks missing'),
               ('changed',stale,evidence,None,'artifact changed'),
               ('source',self.candidate,evidence,self.divergent_commit,'source commit differs')]
        for name,candidate,receipt,commit,error in cases:
            with self.subTest(name=name):
                out=self.root/('refused-'+name)
                rc,result=self.prepare(candidate,receipt,out,commit)
                self.assertNotEqual(rc,0); self.assertEqual(result['status'],'FAIL'); self.assertFalse(result['grants_authority']); self.assertIn(error,result['error']); self.assertFalse(out.exists())


if __name__=='__main__':
    unittest.main()
