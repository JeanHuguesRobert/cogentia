#!/usr/bin/env python3
"""One-time owner migration of Capable's legacy deployer to the common broker.

Not a recurring publisher. The reviewed composition adapter remains in the
unprivileged Factory. Retire the old fixed sudo route, keep its existing CI
trigger as a compatibility client, and transfer only its deployment lock.
"""
import argparse
from contextlib import contextmanager, ExitStack
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import pwd
import re
import socket
import stat
import subprocess

HERE=Path(__file__).absolute().parent
BASE=Path('/usr/local/libexec/cogentia-super')
STATE=Path('/var/lib/cogentia-super')
SITE=Path('/srv/www/capable')
INBOX=Path('/var/lib/cogentia-publication/inbox')
POLICY=STATE/'living-book-publication-policy.json'
TRIGGER=Path('/usr/local/sbin/capable-deploy-trigger')
LEGACY=Path('/usr/local/sbin/deploy-capable-working')
SUDO_RULE=Path('/etc/sudoers.d/90-capable-working-deploy')
SUDO_BYTES=b'ubuntu ALL=(root) NOPASSWD: /usr/local/sbin/deploy-capable-working --revision * --apply\n'
DESCRIPTOR={'origin_slug':'capable','canonical_host':'capable.acorsica.org',
            'composition_adapter':'prepare-capable-composed-release'}
FILES={'activate-living-book-release.py':BASE/'activate-living-book-release.py',
       'publish-living-book-owner.py':BASE/'publish-living-book-owner.py',
       'capable-deploy-trigger.sh':TRIGGER}
SHA=re.compile(r'[a-f0-9]{64}\Z')


def sibling(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+'.py'))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m


def digest(data):return hashlib.sha256(data).hexdigest()


def validate_plan(p):
    if (not isinstance(p,dict) or set(p)!={'schema','book_id','descriptor','expected_current','release','receipt_sha256','installed'}
            or p['schema']!='living-book.composed-owner-cutover/v1'
            or p['book_id']!='capable' or p['descriptor']!=DESCRIPTOR
            or not isinstance(p['expected_current'],str)
            or not re.fullmatch(r'capable-work-[a-f0-9]{16}',p['expected_current'])
            or not isinstance(p['release'],str)
            or not re.fullmatch(r'capable-work-[a-f0-9]{64}',p['release'])
            or not isinstance(p['receipt_sha256'],str) or not SHA.fullmatch(p['receipt_sha256'])
            or not isinstance(p['installed'],dict)
            or set(p['installed'])!=set(FILES)|{'deploy-capable-working'}
            or not all(isinstance(s,str) and SHA.fullmatch(s) for s in p['installed'].values())):
        raise ValueError('Invalid reviewed composition cutover plan')
    return p


@contextmanager
def lock(path,uid=0,mode=0o600,create=False):
    flags=os.O_RDWR|os.O_NOFOLLOW|os.O_NONBLOCK
    if create:flags|=os.O_CREAT
    fd=os.open(path,flags,0o600)
    try:
        s=os.fstat(fd)
        if not stat.S_ISREG(s.st_mode) or s.st_uid!=uid or stat.S_IMODE(s.st_mode)!=mode:
            raise ValueError('Unexpected cutover lock: '+str(path))
        fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield fd
    finally:os.close(fd)


@contextmanager
def legacy_lock(www):
    path=SITE/'.capable-working-deploy.lock'
    st=path.lstat()
    if st.st_uid==0 and stat.S_IMODE(st.st_mode)==0o644:
        with lock(path,0,0o644) as fd:yield fd
    elif st.st_uid==www.pw_uid and stat.S_IMODE(st.st_mode)==0o600:
        with lock(path,www.pw_uid,0o600) as fd:yield fd
    else:raise ValueError('Unexpected legacy deployment lock')


def legacy_processes():
    found=[]
    for p in Path('/proc').iterdir():
        if not p.name.isdigit():continue
        try:args=(p/'cmdline').read_bytes().split(b'\0')
        except OSError:continue
        if any(os.fsencode(str(x)) in args for x in (LEGACY,TRIGGER)):
            found.append(p.name)
    return found


def run_user(user,args,timeout):
    result=subprocess.run(args,user=user.pw_uid,group=user.pw_gid,extra_groups=[],
                          cwd='/',env={'PATH':'/usr/local/bin:/usr/bin:/bin',
                                      'LANG':'C.UTF-8','HOME':user.pw_dir},
                          timeout=timeout,capture_output=True,text=True)
    if result.returncode:
        # Preserve the typed broker outcome for forward repair, without
        # obscuring it behind a generic CalledProcessError.
        print(result.stdout[-12000:],end='',flush=True)
        print(result.stderr[-4000:],end='',flush=True)
        result.check_returncode()
    return result


def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('--plan',type=Path,required=True)
    args=a.parse_args()
    if os.geteuid()!=0 or socket.gethostname().split('.')[0]!='fracta2':
        raise ValueError('Owner on Fracta2 required')
    u=sibling('update-service-deploy');enroll=sibling('install-living-book-publication')
    owner=sibling('publish-living-book-owner')
    for p in (HERE,HERE.parent):u.protected(p,directory=True,private=True)
    for name in ('cutover-composed-living-book-publication.py','update-service-deploy.py',
                 'install-living-book-publication.py',*FILES):
        u.protected(HERE/name)
    plan=HERE/args.plan.name
    if args.plan.absolute()!=plan:raise ValueError('Plan must be in reviewed private bundle')
    u.protected(plan);p=validate_plan(json.loads(plan.read_bytes(),object_pairs_hook=enroll.unique))
    u.protected(BASE,directory=True);u.protected(STATE,directory=True,private=True)
    ubuntu=pwd.getpwnam('ubuntu');www=pwd.getpwnam('www-data')
    expected={name:(HERE/name).read_bytes() for name in FILES}
    candidate=INBOX/p['release']
    # Preserve the exact old service policies and existing broker installation.
    with ExitStack() as stack:
        stack.enter_context(lock(STATE/'living-book-owner-enrollment.lock',create=True))
        stack.enter_context(lock(POLICY.with_suffix('.lock'),create=True))
        lfd=stack.enter_context(legacy_lock(www))
        u.protected(POLICY,private=True)
        before=POLICY.read_bytes();prior=json.loads(before,object_pairs_hook=enroll.unique)
        merged=enroll.merge_policy(owner,prior,ubuntu.pw_gid,{'capable':DESCRIPTOR})
        _,active=enroll.preflight_site('capable',DESCRIPTOR,www.pw_uid)
        if active.name not in (p['expected_current'],p['release']):raise ValueError('Current changed since review')
        for name,path in FILES.items():
            u.protected(path)
            if digest(path.read_bytes()) not in (p['installed'][name],digest(expected[name])):
                raise ValueError('Installed component changed: '+name)
        if LEGACY.exists():
            u.protected(LEGACY)
            if digest(LEGACY.read_bytes())!=p['installed']['deploy-capable-working']:
                raise ValueError('Legacy deployer changed')
        if SUDO_RULE.exists():
            u.protected(SUDO_RULE)
            if SUDO_RULE.read_bytes()!=SUDO_BYTES:
                raise ValueError('Legacy sudo rule differs; owner review required')
        if legacy_processes():raise ValueError('Legacy deployer or trigger is busy')
        # Upgrade the two generic workers in dependency order. Existing
        # ordinary book policies and the broker executable remain untouched.
        for name in ('activate-living-book-release.py','publish-living-book-owner.py'):
            if FILES[name].read_bytes()!=expected[name]:
                u.install_file(FILES[name],expected[name],0o644)
        # Revalidate the exact prepared candidate and frozen assets through
        # the same production kernel, with no privileged content reads.
        check=run_user(ubuntu,['/usr/bin/python3','-I',str(FILES['activate-living-book-release.py']),
            '--check','--book','capable','--origin-slug','capable','--host',DESCRIPTOR['canonical_host'],
            '--composition-adapter',DESCRIPTOR['composition_adapter'],
            '--expected-current',p['expected_current'],'--candidate',str(candidate),
            '--receipt-sha256',p['receipt_sha256']],35)
        if json.loads(check.stdout)['status']!='PRECHECK_PASS':raise ValueError('Composition precheck failed')
        # No second recurrent writer: retain the same locked inode, replace
        # the forced command with a client, and retire only its dedicated rule.
        if TRIGGER.read_bytes()!=expected['capable-deploy-trigger.sh']:
            u.install_file(TRIGGER,expected['capable-deploy-trigger.sh'],0o755)
        if SUDO_RULE.exists():SUDO_RULE.unlink()
        if legacy_processes():raise ValueError('Legacy process started during cutover; reconcile before retry')
        os.fchown(lfd,www.pw_uid,www.pw_gid);os.fchmod(lfd,0o600)
        enroll.persist_policy(u,before,prior,merged)
        print(json.dumps({'status':'COMPOSED_OWNER_ENROLLED','book_id':'capable','policy':str(POLICY),
                          'lock_owner':'www-data','legacy_sudo_rule_removed':not SUDO_RULE.exists(),
                          'trigger':str(TRIGGER),'workers':{n:digest(expected[n]) for n in FILES}}),flush=True)
    # Execute through the ordinary broker after releasing owner locks.
    client=Path('/srv/cogentia/repos/operium/scripts/ops/publish-living-book-client.py')
    result=run_user(ubuntu,['/usr/bin/python3','-B',str(client),'--book','capable',
                            '--release',p['release'],'--expected-current',p['expected_current'],
                            '--receipt-sha256',p['receipt_sha256']],155)
    print(result.stdout,end='',flush=True)
    lines=result.stdout.splitlines();reply=json.loads(lines[0])
    if not (reply.get('ok') is True and reply.get('live',{}).get('status')=='LIVE_VERIFIED'
            and reply['live'].get('receipt_persisted') is True
            and reply['live'].get('receipt_sha256')==p['receipt_sha256']
            and 'STAGING_CLEANED' in lines):
        raise ValueError('Common publication not verified')
    if LEGACY.exists():
        if digest(LEGACY.read_bytes())!=p['installed']['deploy-capable-working'] or legacy_processes():
            raise ValueError('Legacy deployer changed or busy')
        LEGACY.unlink()
    print(json.dumps({'status':'COMPOSED_CUTOVER_VERIFIED','release':p['release'],
                      'legacy_deployer_removed':not LEGACY.exists()}),flush=True)


if __name__=='__main__':main()
