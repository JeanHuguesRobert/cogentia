#!/usr/bin/env python3
"""Exercise additive owner policy composition, without changing privileges."""
import copy
import importlib.util
from pathlib import Path
import re
import unittest

spec=importlib.util.spec_from_file_location('install',Path(__file__).with_name('install-living-book-publication.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
# The installed worker lives in Operium. Use its actual validator when the
# standard sibling checkout is present, never a permissive mock.
owner_path=Path(__file__).resolve().parents[3]/'operium/scripts/ops/publish-living-book-owner.py'
spec=importlib.util.spec_from_file_location('owner',owner_path)
owner=importlib.util.module_from_spec(spec);spec.loader.exec_module(owner)
A={'origin_slug':'alpha','canonical_host':'alpha.example'}
B={'origin_slug':'other-slug','canonical_host':'beta.example'}

class Tests(unittest.TestCase):
    def test_generic_and_idempotent(self):
        p=m.merge_policy(owner,None,1001,{'alpha':A})
        before=copy.deepcopy(p)
        q=m.merge_policy(owner,p,1001,{'beta':B})
        self.assertEqual(p,before)
        self.assertEqual(q['books'],{'alpha':A,'beta':B})
        self.assertEqual(m.merge_policy(owner,q,1001,{'alpha':A}),q)
    def test_no_retarget_or_alias_collision(self):
        p=m.merge_policy(owner,None,1001,{'alpha':A})
        for requested in ({'alpha':B},{'beta':A},{'beta':{**B,'canonical_host':A['canonical_host']}},
                          {'capable':B},{'beta':{**B,'origin_slug':'../escape'}},
                          {'beta':{**B,'command':'id'}},{}):
            with self.assertRaises(ValueError):m.merge_policy(owner,p,1001,requested)
    def test_plan_and_duplicate_keys(self):
        self.assertEqual(m.plan_targets({'schema':'living-book.owner-enrollment-plan/v1','books':{'alpha':A}}),{'alpha':A})
        for p in ({},{'schema':'living-book.owner-enrollment-plan/v1','books':{}},
                  {'schema':'living-book.owner-enrollment-plan/v1','books':{'alpha':A},'grant':True}):
            with self.assertRaises(ValueError):m.plan_targets(p)
        with self.assertRaises(ValueError):m.unique([('alpha',1),('alpha',2)])

if __name__=='__main__':unittest.main()
