#!/usr/bin/env python3
"""Owner-only recovery of a collection that ended before its deletion journal.
No restart, grant change, deletion of a release, or recovery of deployment
locks. Other uncertainty needs actual-state reconciliation.
Run from a reviewed root-owned copy, not from an ordinary checkout.
"""
import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pwd
import re
import stat
import subprocess
import urllib.request

STATE = Path('/var/lib/cogentia-super/service-deploy-receipts')
MAINT = Path('/srv/cogentia/state/maintenance')
COLLECTOR = Path('/srv/cogentia/repos/operium/scripts/ops/mcp-release-gc.py')
MODULE = Path('/usr/local/libexec/cogentia-super/service-deploy.mjs')
TARGETS = {
    'mcp-cogentia.service': ('ona-gc-', 'mcp-gc-', 'mcp-cogentia', 'cogentia'),
    'operium-node-agent.service': ('ona-self-gc-', 'ona-self-gc-', 'operium-node-agent', 'operium'),
}
HEALTH = {8791: ('mcp', 'cogentia-mcp'), 8794: ('service', 'operium-node-agent'),
          8796: ('service', 'cogentia-jhn-consent'), 8765: ('instance', 'fracta2')}


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_private(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        s = os.fstat(fd)
        require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and
                stat.S_IMODE(s.st_mode) == 0o600 and s.st_nlink == 1 and
                s.st_size <= 65536, 'unexpected protected file')
        data = os.read(fd, 65537)
        require(len(data) <= 65536, 'protected file too large')
        return data, (s.st_dev, s.st_ino)
    finally:
        os.close(fd)


def classify(lock_id, receipt, revision):
    service = receipt.get('service')
    require(service in TARGETS, 'not a supported collection target')
    prefix, journal, folder, app = TARGETS[service]
    match = re.fullmatch(re.escape(prefix)+r'(main|[a-f0-9]{40})-([0-9]{13})', lock_id)
    require(match and match.group(1) == revision, 'unexpected collection lock identity')
    require(receipt.get('schema') == 'cogentia.release-collection.receipt/v1' and
            receipt.get('request_id') == lock_id and receipt.get('revision') == revision and
            receipt.get('state') == 'attention_required' and receipt.get('executed') is True and
            receipt.get('ok') is False and receipt.get('error') == 'collection_outcome_uncertain',
            'not an ended uncertain collection')
    started = dt.datetime.fromisoformat(receipt['at'].replace('Z', '+00:00'))
    require(started.tzinfo is not None and
            abs(started.timestamp() - int(match.group(2))/1000) <= 60,
            'collection timestamp differs')
    return service, journal, folder, app, started


def no_deletion_journal(directory, prefix, started):
    # The reviewed collector fsyncs a plan and then each intent BEFORE removing
    # a release. This narrowly handles the case with no plan at all.
    for p in directory.glob(prefix+'*.jsonl'):
        m = re.fullmatch(re.escape(prefix)+r'([0-9]{8}T[0-9]{6}Z)-[0-9]+\.jsonl', p.name)
        require(m is not None and p.is_file() and not p.is_symlink(),
                'unrecognized collection journal')
        stamp = dt.datetime.strptime(m.group(1), '%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc)
        require(stamp.timestamp() < int(started.timestamp()) and
                p.stat().st_mtime < started.timestamp(), 'deletion journal needs reconciliation: '+p.name)


def show(service, *keys):
    raw = subprocess.check_output(['/usr/bin/systemctl', 'show', service,
        *[a for k in keys for a in ('-p', k)]], text=True, timeout=8)
    return dict(line.split('=', 1) for line in raw.splitlines() if '=' in line)


def idle_broker():
    b = show('cogentia-super.service', 'MainPID', 'ActiveState', 'ControlGroup')
    require(b['ActiveState'] == 'active' and int(b['MainPID']) > 0 and
            b['ControlGroup'] == '/system.slice/cogentia-super.service', 'unexpected broker identity')
    group = Path('/sys/fs/cgroup')/b['ControlGroup'].lstrip('/')
    require(set((group/'cgroup.procs').read_text().split()) == {b['MainPID']},
            'broker still has a worker')
    require(not any(p.is_dir() for p in group.iterdir()), 'unexpected broker child cgroup')
    return b['MainPID']


def observe(service, folder, app, revision):
    expected = Path('/srv/cogentia/repos')/app if revision=='main' else Path('/srv/cogentia/releases')/folder/revision/app
    s = show(service, 'MainPID', 'ActiveState', 'WorkingDirectory', 'User',
             'NoNewPrivileges', 'CapabilityBoundingSet')
    pid = int(s['MainPID'])
    require(s['ActiveState'] == 'active' and pid > 0 and s['WorkingDirectory'] == str(expected) and
            s['User'] == 'ubuntu' and s['NoNewPrivileges'] == 'yes' and
            s['CapabilityBoundingSet'] == '', 'active unit differs')
    require(
            (Path('/proc')/str(pid)/'cwd').resolve(strict=True) == expected and
            (revision=='main' or (expected/'REVISION').read_bytes() == (revision+'\n').encode()), 'active process differs')
    status = dict(line.split(':', 1) for line in (Path('/proc')/str(pid)/'status').read_text().splitlines() if ':' in line)
    uid = str(pwd.getpwnam('ubuntu').pw_uid)
    require(status.get('Uid','').split() == [uid]*4 and status.get('NoNewPrivs','').strip() == '1' and
            all(re.fullmatch('0+',status.get(k,'').strip()) for k in ('CapEff','CapBnd')),
            'active process is not confined')
    health = {}
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for port,(key,value) in HEALTH.items():
        with opener.open(f'http://127.0.0.1:{port}/health',timeout=5) as response:
            data=json.load(response)
            require(response.status == 200 and data.get('ok') is True and data.get(key)==value,
                    'health failed: '+str(port))
            health[str(port)]=True
    return {'pid':pid,'working_directory':str(expected),'health':health}


def reconcile(args):
    require(os.geteuid()==0,'owner must run this operation')
    directory=STATE.lstat()
    require(stat.S_ISDIR(directory.st_mode) and directory.st_uid==0 and
            not directory.st_mode&0o077,'unprotected receipt directory')
    require(digest(MODULE.read_bytes())==args.broker_module_sha256 and
            digest(COLLECTOR.read_bytes())==args.collector_sha256,'reviewed implementation changed')
    lock=STATE/'active.lock'
    if not os.path.lexists(lock):
        print(json.dumps({'state':'no_active_lock','applied':False}));return
    raw,identity=read_private(lock)
    rid=raw.decode().strip()
    require(re.fullmatch(r'ona-(?:self-)?gc-(?:main|[a-f0-9]{40})-[0-9]{13}',rid) is not None and
            raw==(rid+'\n').encode(),'not a collection lock')
    rp=STATE/(rid+'.json')
    receipt_bytes,_=read_private(rp)
    receipt=json.loads(receipt_bytes)
    print(json.dumps({'lock':rid,'receipt':receipt},sort_keys=True),flush=True)
    service,prefix,folder,app,started=classify(rid,receipt,args.revision)
    # No new broker operation can acquire active.lock; hold the ordinary
    # lifecycle flock to rule out remaining collector/preparer processes.
    fd=os.open(MAINT/'mcp-release-lifecycle.lock',os.O_RDWR|os.O_NOFOLLOW)
    try:
        s=os.fstat(fd)
        require(stat.S_ISREG(s.st_mode) and s.st_uid==pwd.getpwnam('ubuntu').pw_uid and s.st_nlink==1,
                'unexpected lifecycle lock')
        fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        pid=idle_broker()
        no_deletion_journal(MAINT,prefix,started)
        observation=observe(service,folder,app,args.revision)
        require(idle_broker()==pid and read_private(lock)==(raw,identity) and
                read_private(rp)[0]==receipt_bytes,'incident changed during reconciliation')
        no_deletion_journal(MAINT,prefix,started)
        result={'schema':'cogentia.release-collection-reconciliation/v1',
                'request_id':rid,'original_receipt_sha256':digest(receipt_bytes),
                'at':dt.datetime.now(dt.timezone.utc).isoformat(),
                'state':'verified_no_deletion_journal','observation':observation,
                'broker_pid':pid,'applied':False}
        if args.apply:
            journal=STATE/(rid+'.reconciliation.jsonl')
            with journal.open('x') as out:
                journal.chmod(0o600)
                def record(value):
                    out.write(json.dumps(value,sort_keys=True)+'\n')
                    out.flush();os.fsync(out.fileno())
                record({**result,'event':'lock_release_intent'})
                dfd=os.open(STATE,os.O_DIRECTORY|os.O_RDONLY)
                try:
                    os.fsync(dfd)
                    require(read_private(lock)==(raw,identity),'lock changed')
                    lock.unlink()
                    os.fsync(dfd)
                    result.update(applied=True,receipt=str(journal))
                    record({**result,'event':'lock_released'})
                finally:os.close(dfd)
        print(json.dumps(result,sort_keys=True))
    finally:os.close(fd)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--revision',required=True)
    parser.add_argument('--collector-sha256',required=True)
    parser.add_argument('--broker-module-sha256',required=True)
    parser.add_argument('--apply',action='store_true')
    reconcile(parser.parse_args())
