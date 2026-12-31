#!/usr/bin/env python3
"""Verify and install the pinned Cogentia super runtime. No Grant or issuer state."""
import argparse, gzip, hashlib, io, json, os, pathlib, shutil, subprocess, sys, tarfile, tempfile

BASE=pathlib.Path("/usr/local/libexec/cogentia-super")
RUNTIME=BASE/"runtime"
BROKER=BASE/"broker.mjs"
NODE="/usr/local/node-v26.5.0/bin/node"
EXPECTED_KIND="cogentia.super_runtime_bundle/v1"

def verify(path, expected_sha):
    raw=pathlib.Path(path).read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    if digest!=expected_sha:return {"ok":False,"error":"archive_hash_mismatch"}
    members={}
    try:
        with tarfile.open(fileobj=io.BytesIO(raw),mode="r:gz") as archive:
            for m in archive:
                if not m.isfile() or m.uid!=0 or m.gid!=0 or m.mode!=0o644 or m.name in members or m.size>1_000_000:
                    return {"ok":False,"error":"unsafe_archive_member"}
                members[m.name]=archive.extractfile(m).read()
    except Exception:
        return {"ok":False,"error":"archive_invalid"}
    try:
        manifest=json.loads(members.pop("runtime/manifest.json"))
    except Exception:
        return {"ok":False,"error":"manifest_invalid"}
    if manifest.get("kind")!=EXPECTED_KIND:
        return {"ok":False,"error":"manifest_kind_mismatch"}
    expected={name:hashlib.sha256(data).hexdigest() for name,data in sorted(members.items())}
    if manifest.get("files")!=expected:
        return {"ok":False,"error":"manifest_hash_mismatch"}
    return {"ok":True,"sha256":digest,"members":members}

def install(bundle, digest):
    if os.geteuid()!=0:return {"ok":False,"error":"root_required"}
    if not BASE.is_dir() or BASE.is_symlink() or BASE.stat().st_uid!=0 or BASE.stat().st_mode&0o022:
        return {"ok":False,"error":"root_runtime_dir_unprotected"}
    verified=verify(bundle,digest)
    if not verified["ok"]:return verified
    stage=pathlib.Path(tempfile.mkdtemp(prefix=".runtime-",dir=BASE))
    try:
        for name,data in verified["members"].items():
            target=stage/pathlib.PurePosixPath(name).relative_to("runtime")
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(data); os.chmod(target,0o644)
        for folder in [stage,*stage.rglob("*")]:
            if folder.is_dir(): os.chmod(folder,0o755)
        new_runtime=BASE/("runtime.next-"+str(os.getpid()))
        if new_runtime.exists(): shutil.rmtree(new_runtime)
        os.replace(stage,new_runtime)
        if RUNTIME.exists():
            shutil.rmtree(RUNTIME)
        os.replace(new_runtime,RUNTIME)
        broker_data=verified["members"]["runtime/repos/cogentia/scripts/super/broker.mjs"]
        tmp=BASE/(".broker-"+str(os.getpid()))
        tmp.write_bytes(broker_data); os.chmod(tmp,0o755); os.chown(tmp,0,0)
        os.replace(tmp,BROKER)
        restarted=subprocess.run(["systemctl","restart","cogentia-super.service"],capture_output=True,text=True,timeout=20)
        active=subprocess.run(["systemctl","is-active","cogentia-super.service"],capture_output=True,text=True,timeout=8)
        return {"ok":restarted.returncode==0 and active.returncode==0,
                "phase":"SUPER_RUNTIME_INSTALLED",
                "broker_active":active.stdout.strip()=="active",
                "runtime":str(RUNTIME),
                "grant_state_removed":True}
    finally:
        if stage.exists():shutil.rmtree(stage)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--bundle",required=True)
    p.add_argument("--sha256",required=True)
    p.add_argument("--activate",action="store_true")
    a=p.parse_args()
    if not a.activate:
        r=verify(a.bundle,a.sha256)
        print(json.dumps({**r,"phase":"DRY_RUN_NO_INSTALL"},indent=2)); return 0 if r["ok"] else 1
    r=install(a.bundle,a.sha256)
    print(json.dumps(r,indent=2)); return 0 if r["ok"] else 1

if __name__=="__main__":sys.exit(main())
