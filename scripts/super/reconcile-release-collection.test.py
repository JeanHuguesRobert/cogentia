import datetime as dt
import importlib.util
import pathlib
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('recover',pathlib.Path(__file__).with_name('reconcile-release-collection.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class CollectionReconciliation(unittest.TestCase):
    def setUp(self):
        self.rev='a'*40
        self.at=dt.datetime(2026,12,12,20,1,1,tzinfo=dt.timezone.utc)
        self.rid='ona-gc-'+self.rev+'-'+str(int(self.at.timestamp()*1000))
        self.r={'schema':'cogentia.release-collection.receipt/v1','request_id':self.rid,
            'service':'mcp-cogentia.service','revision':self.rev,'at':self.at.isoformat(),
            'state':'attention_required','executed':True,'ok':False,'error':'collection_outcome_uncertain'}
    def test_exact_collection(self):
        self.assertEqual(m.classify(self.rid,self.r,self.rev)[-1],self.at)
    def test_canonical_identity(self):
        rid='ona-gc-main-'+str(int(self.at.timestamp()*1000))
        self.assertEqual(m.classify(rid,{**self.r,'request_id':rid,'revision':'main'},'main')[-1],self.at)
    def test_no_deployment_or_running_collection(self):
        for changed in [{'schema':'cogentia.service-deploy.receipt/v1'},{'state':'executing'},
                        {'revision':'b'*40},{'service':'cogentia-jhn-consent.service'},
                        {'request_id':'another'},{'executed':False}]:
            with self.assertRaises(RuntimeError):m.classify(self.rid,{**self.r,**changed},self.rev)
    def test_no_new_journal(self):
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t)
            m.no_deletion_journal(p,'mcp-gc-',self.at)
            (p/'mcp-gc-20261212T200101Z-1.jsonl').write_text('{}')
            with self.assertRaisesRegex(RuntimeError,'deletion journal'):
                m.no_deletion_journal(p,'mcp-gc-',self.at)
    def test_old_journal_not_a_blocker(self):
        import os
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t);q=p/'mcp-gc-20261212T195959Z-1.jsonl'
            q.write_text('{}');os.utime(q,(self.at.timestamp()-62,self.at.timestamp()-62))
            m.no_deletion_journal(p,'mcp-gc-',self.at)
    def test_bad_journal_rejected(self):
        with tempfile.TemporaryDirectory() as t:
            p=pathlib.Path(t);(p/'mcp-gc-unknown.jsonl').write_text('{}')
            with self.assertRaisesRegex(RuntimeError,'unrecognized'):
                m.no_deletion_journal(p,'mcp-gc-',self.at)

if __name__=='__main__':unittest.main()
