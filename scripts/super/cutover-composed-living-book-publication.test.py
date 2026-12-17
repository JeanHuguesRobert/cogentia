#!/usr/bin/env python3
"""Verify scope and lock identity without applying production effects."""
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('cutover',Path(__file__).with_name('cutover-composed-living-book-publication.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Tests(unittest.TestCase):
    def test_exact_plan(self):
        p={'schema':'living-book.composed-owner-cutover/v1','book_id':'capable',
           'descriptor':m.DESCRIPTOR,'expected_current':'capable-work-'+'a'*16,
           'release':'capable-work-'+'b'*64,'receipt_sha256':'c'*64,
           'installed':{k:'d'*64 for k in set(m.FILES)|{'deploy-capable-working'}}}
        self.assertEqual(m.validate_plan(p),p)
        for changes in ({'book_id':'privai'},{'descriptor':{**m.DESCRIPTOR,'origin_slug':'other'}},
                        {'release':'../other'},{'expected_current':'other'},{'receipt_sha256':'bad'},
                        {'installed':{}},{'command':'id'}):
            with self.assertRaises(ValueError):m.validate_plan({**p,**changes})
    def test_lock(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'lock'
            with m.lock(p,os.getuid(),0o600,create=True):
                with self.assertRaises(BlockingIOError):
                    with m.lock(p,os.getuid(),0o600):pass
            p.unlink();data=Path(td)/'data';data.write_bytes(b'preserved');p.symlink_to(data)
            with self.assertRaises(OSError):
                with m.lock(p,os.getuid(),0o600):pass
            self.assertEqual(data.read_bytes(),b'preserved')
if __name__=='__main__':unittest.main()
