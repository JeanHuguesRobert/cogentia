#!/usr/bin/env python3
"""Verify a super runtime bundle without installing or authorizing anything."""
import hashlib,io,json,pathlib,sys,tarfile

def verify_bundle(filename,expected_sha):
    raw=pathlib.Path(filename).read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    if digest!=expected_sha:return {"ok":False,"error":"archive_hash_mismatch"}
    try:
        with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as tar:
            members={}
            for m in tar:
                if not m.isfile() or m.name in members or not (m.name=="runtime/manifest.json" or m.name.startswith("runtime/repos/")) or m.size>1_000_000 or m.uid!=0 or m.gid!=0 or m.mode!=0o644:
                    return {"ok":False,"error":"unsafe_archive_member"}
                members[m.name]=tar.extractfile(m).read()
    except (tarfile.TarError,EOFError,ValueError):
        return {"ok":False,"error":"archive_invalid"}
    try: manifest=json.loads(members.pop("runtime/manifest.json"))
    except (ValueError,UnicodeError,KeyError): return {"ok":False,"error":"manifest_invalid"}
    if manifest.get("kind")!="cogentia.super_runtime_bundle/v1":return {"ok":False,"error":"manifest_kind_mismatch"}
    if manifest.get("files")!={k:hashlib.sha256(v).hexdigest() for k,v in sorted(members.items())}:return {"ok":False,"error":"manifest_hash_mismatch"}
    return {"ok":True,"sha256":digest,"members":members,"manifest":manifest}

if __name__=="__main__":
    if len(sys.argv)!=3:raise SystemExit("usage: verify-super-runtime-bundle.py ARCHIVE SHA256")
    result=verify_bundle(sys.argv[1],sys.argv[2]);result.pop("members",None)
    print(json.dumps(result,indent=2));raise SystemExit(0 if result["ok"] else 1)
