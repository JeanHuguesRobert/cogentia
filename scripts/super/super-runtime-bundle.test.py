#!/usr/bin/env python3
"""Nonprivileged checks for the non-authorizing super runtime bundle."""
import hashlib, importlib.util, pathlib, tempfile, unittest

def load(name):
    p=pathlib.Path(__file__).with_name(name)
    spec=importlib.util.spec_from_file_location(name,p)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

build=load("build-super-runtime-bundle.py")
install=load("install-super-runtime-bundle.py")

class RuntimeBundleChecks(unittest.TestCase):
    def test_build_is_reproducible_and_manifest_is_verified(self):
        with tempfile.TemporaryDirectory() as td:
            a=pathlib.Path(td)/"a.tar.gz"; b=pathlib.Path(td)/"b.tar.gz"
            build.build(a); build.build(b)
            self.assertEqual(a.read_bytes(),b.read_bytes())
            sha=hashlib.sha256(a.read_bytes()).hexdigest()
            verified=install.verify(a,sha)
            self.assertTrue(verified["ok"],verified)
            self.assertEqual(verified["sha256"],sha)
            self.assertNotIn("authorizations.json","".join(verified["members"].keys()))
            self.assertNotIn("principal-issuer.pub","".join(verified["members"].keys()))
            self.assertFalse(verified["members"].get("runtime/repos/cogentia/scripts/super/broker.mjs",b"").find(b"authorizations.json")>=0)

    def test_tamper_and_wrong_hash_are_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            a=pathlib.Path(td)/"a.tar.gz"; build.build(a)
            sha=hashlib.sha256(a.read_bytes()).hexdigest()
            self.assertFalse(install.verify(a,"0"*64)["ok"])
            data=bytearray(a.read_bytes()); data[len(data)//2]^=1; a.write_bytes(data)
            self.assertFalse(install.verify(a,sha)["ok"])

if __name__=="__main__":
    unittest.main()
