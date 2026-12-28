#!/usr/bin/env python3
"""One-time owner enrollment of an existing working Living Book.

Run from a root-private, independently hash-verified bundle. Reuses the
existing broker updater and its idle/forward-repair checks. Never opens sudo
to callers or changes service-deployment policies.
"""
import argparse
import fcntl
import re
from contextlib import contextmanager, ExitStack
import importlib.util
import json
import os
from pathlib import Path
import pwd
import socket
import stat
import subprocess

HERE=Path(__file__).absolute().parent
BASE=Path('/usr/local/libexec/cogentia-super')
STATE=Path('/var/lib/cogentia-super')
INBOX=Path('/var/lib/cogentia-publication/inbox')
POLICY=STATE/'living-book-publication-policy.json'
EXTRA=('activate-living-book-release.py','publish-living-book-owner.py')
SITES={
    'privai':'privai.acorsica.org',
    'musee':'museum.baronsmariani.org',
}


def sibling(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+'.py'))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m


def probe(request):
    with socket.socket(socket.AF_UNIX) as conn:
        conn.settimeout(4);conn.connect('/run/cogentia-super/broker.sock')
        conn.sendall((json.dumps(request)+'\n').encode())
        with conn.makefile('rb') as reply:return json.loads(reply.readline(65536))


def ensure_directory(path,uid,gid,mode):
    if not os.path.lexists(path):
        path.mkdir(mode=0o700)
        os.chown(path,uid,gid);os.chmod(path,mode)
    st=path.lstat()
    if not stat.S_ISDIR(st.st_mode) or (st.st_uid,st.st_gid,stat.S_IMODE(st.st_mode))!=(uid,gid,mode):
        raise ValueError('Unexpected publication directory: '+str(path))


@contextmanager
def locked_owner_migration(site,uid,gid,expected_current=None):
    """Lock the existing deployment control directories, never their contents."""
    flags=os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    site_fd=os.open(site,flags)
    try:
        release_fd=os.open('releases',flags,dir_fd=site_fd)
        try:
            lock_fd=os.open('.living-book-deploy.lock',
                            os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK,
                            0o600,dir_fd=site_fd)
            try:
                lock=os.fstat(lock_fd)
                if not stat.S_ISREG(lock.st_mode) or lock.st_uid not in (0,uid) or lock.st_mode & 0o077:
                    raise ValueError('Unexpected deployment lock: '+str(site))
                fcntl.flock(lock_fd,fcntl.LOCK_EX | fcntl.LOCK_NB)
                for fd in (site_fd,release_fd):
                    st=os.fstat(fd)
                    if st.st_uid not in (0,uid) or st.st_mode & 0o022:
                        raise ValueError('Unexpected directory ownership: '+str(site))
                if expected_current is not None and (not (site/'current').is_symlink()
                        or (site/'current').resolve(strict=True)!=site/'releases'/expected_current):
                    raise ValueError('Current changed during migration: '+str(site))
                def apply():
                    changed=[]
                    for label,fd in (('.living-book-deploy.lock',lock_fd),('releases',release_fd),('.',site_fd)):
                        if os.fstat(fd).st_uid==0:
                            os.fchown(fd,uid,gid);changed.append(label)
                    if any(os.fstat(fd).st_uid!=uid for fd in (lock_fd,release_fd,site_fd)):
                        raise ValueError('Owner migration incomplete: '+str(site))
                    return changed
                yield apply
            finally:
                os.close(lock_fd)
        finally:
            os.close(release_fd)
    finally:
        os.close(site_fd)


def verify_migration_receipt(book,descriptor,proof,ubuntu):
    # All content and receipt reads use the unprivileged identity. The
    # expected receipt hash comes from the independently reviewed plan.
    code="""import sys,json,hashlib,importlib.util,pathlib
spec=importlib.util.spec_from_file_location('kernel',sys.argv[1])
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
book,slug,host,current,sha=sys.argv[2:]
site=pathlib.Path('/srv/www')/slug
active=(site/'current').resolve(strict=True)
assert active==site/'releases'/current
raw=(pathlib.Path('/var/lib/cogentia/state/living-book-resource-receipts')/current/'receipt.json').read_bytes()
assert hashlib.sha256(raw).hexdigest()==sha
r=json.loads(raw)
kind={'living-book.resource-release/v1':'resources','living-book.initial-site-release/v1':'site'}.get(r.get('schema'))
assert kind is not None
assert (r.get('book_id'),r.get('canonical_host'),r.get('release'),r.get('status'),r.get('outcome'))==(book,host,current,'working-non-frozen','RELEASE_PREPARED')
assert m.inventory(active)==r['files'] and m.tree(r['files'])==r['tree_sha256'] and current==book+'-'+kind+'-'+r['tree_sha256']
if kind=='site':
    assert r.get('base_tree_sha256')==m.tree({}) and 'index.html' in r['files']
"""
    subprocess.run(['/usr/bin/python3','-I','-B','-c',code,str(BASE/'activate-living-book-release.py'),
                    book,descriptor['origin_slug'],descriptor['canonical_host'],
                    proof['expected_current'],proof['receipt_sha256']],
                   user=ubuntu.pw_uid,group=ubuntu.pw_gid,extra_groups=[],cwd='/',
                   env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8'},check=True,timeout=30)


def merge_policy(owner, prior, gid, requested):
    """Pure additive enrollment; profiles are descriptions, not authority."""
    expected={'schema':'cogentia.living-book-publication.owner-policy/v1','enabled':True,
              'target':'node:fracta2','authority':'node-owner-local-role','socket_gid':gid,
              'books':{}}
    if prior is not None:
        if not owner.policy_valid(prior,gid):raise ValueError('Existing publication policy is invalid')
        expected={**prior,'books':dict(prior['books'])}
    if not isinstance(requested,dict) or not requested:
        raise ValueError('No requested publication targets')
    for book, descriptor in requested.items():
        enrolled=expected['books'].get(book)
        if enrolled is not None and enrolled!=descriptor:
            raise ValueError('Existing publication target differs: '+book)
        expected['books'][book]=descriptor
    if not owner.policy_valid(expected,gid):
        raise ValueError('Invalid or conflicting publication target')
    return expected


def plan_targets(data):
    if not isinstance(data,dict):raise ValueError('Invalid owner enrollment plan')
    schema=data.get('schema')
    keys={'schema','books'} if schema=='living-book.owner-enrollment-plan/v1' else {'schema','books','owner_migrations'}
    if schema not in ('living-book.owner-enrollment-plan/v1','living-book.owner-enrollment-plan/v2') or set(data)!=keys:
        raise ValueError('Invalid owner enrollment plan')
    books=data['books']
    if not isinstance(books,dict) or not books:raise ValueError('Empty owner enrollment plan')
    migrations=data.get('owner_migrations',{})
    if not isinstance(migrations,dict) or set(migrations)-set(books):raise ValueError('Invalid owner migration scope')
    for b,p in migrations.items():
        if (not isinstance(p,dict) or set(p)!={'expected_current','receipt_sha256'}
                or not all(isinstance(v,str) for v in p.values())
                or not re.fullmatch(re.escape(b)+r'-(?:resources|site)-[0-9a-f]{64}',p['expected_current'])
                or not re.fullmatch(r'[0-9a-f]{64}',p['receipt_sha256'])):
            raise ValueError('Invalid owner migration proof: '+b)
    return books


def preflight_site(book, descriptor, www_uid, migrate=False, webroot=Path('/srv/www')):
    site=webroot/descriptor['origin_slug']
    accepted={0,www_uid} if migrate else {www_uid}
    for path in (webroot,site,site/'releases'):
        st=path.lstat()
        owners={0} if path==webroot else accepted
        if not stat.S_ISDIR(st.st_mode) or st.st_uid not in owners or st.st_mode & 0o022:
            raise ValueError('Unexpected public site directory: '+str(path))
    active=(site/'current').resolve(strict=True)
    if not (site/'current').is_symlink() or active.parent!=site/'releases' or not active.is_dir():
        raise ValueError('Expected an existing active release: '+book)
    lock=site/'.living-book-deploy.lock'
    if os.path.lexists(lock):
        st=lock.lstat()
        if not stat.S_ISREG(st.st_mode) or st.st_uid not in accepted or st.st_mode & 0o077:
            raise ValueError('Unexpected publication lock: '+book)
    return site,active


def main():
    a=argparse.ArgumentParser(description=__doc__)
    target=a.add_mutually_exclusive_group(required=True)
    target.add_argument('--enable-privai-working-publication',action='store_const',const='privai',dest='book')
    target.add_argument('--enable-museum-working-publication',action='store_const',const='musee',dest='book')
    target.add_argument('--enrollment-plan',type=Path,help='Owner-reviewed batch of existing ordinary site descriptors')
    a.add_argument('--expected-old-broker',required=True)
    a.add_argument('--expected-deploy',required=True)
    args=a.parse_args()
    if os.geteuid()!=0 or socket.gethostname().split('.')[0]!='fracta2':
        raise ValueError('Owner on Fracta2 required')
    u=sibling('update-service-deploy')
    for p in (HERE,HERE.parent):u.protected(p,directory=True,private=True)
    for name in ('install-living-book-publication.py','update-service-deploy.py','broker.mjs','service-deploy.mjs',*EXTRA):
        u.protected(HERE/name)
    u.protected(BASE,directory=True);u.protected(STATE,directory=True,private=True)
    ubuntu=pwd.getpwnam('ubuntu');www=pwd.getpwnam('www-data')
    owner=sibling('publish-living-book-owner')
    if args.enrollment_plan:
        plan=HERE/args.enrollment_plan.name
        if args.enrollment_plan.absolute()!=plan:raise ValueError('Plan must be in the reviewed private bundle')
        u.protected(plan)
        data=json.loads(plan.read_bytes(),object_pairs_hook=unique)
        requested=plan_targets(data)
        migrations=data.get('owner_migrations',{})
    else:
        requested={args.book:{'origin_slug':args.book,'canonical_host':SITES[args.book]}}
        migrations={}
    # Serialize owner enrollments against one another. The publication worker
    # already rechecks its policy before dispatch; additive enrollment never
    # removes or changes an existing target.
    fd=os.open(STATE/'living-book-owner-enrollment.lock',os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'r+b') as lock:
        st=os.fstat(lock.fileno())
        if not stat.S_ISREG(st.st_mode) or st.st_uid!=0 or st.st_mode & 0o077:
            raise ValueError('Invalid owner enrollment lock')
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        enroll(u,owner,ubuntu,www,args,requested,migrations)


def unique(items):
    result={}
    for k,v in items:
        if k in result:raise ValueError('Duplicate enrollment key: '+k)
        result[k]=v
    return result


def enroll(u,owner,ubuntu,www,args,requested,migrations):
    before=None
    if os.path.lexists(POLICY):
        u.protected(POLICY,private=True)
        before=POLICY.read_bytes()
    prior=json.loads(before,object_pairs_hook=unique) if before is not None else None
    expected=merge_policy(owner,prior,ubuntu.pw_gid,requested)
    previous_books=prior['books'] if prior is not None else {}
    targets={book:preflight_site(book,d,www.pw_uid,migrate=(book in migrations or (args.book=='musee' and book=='musee')))
             for book,d in requested.items()}
    old=u.hashes(u.read_modules(BASE))
    new=u.hashes(u.read_modules(HERE))
    if old['broker.mjs'] not in (args.expected_old_broker,new['broker.mjs']) or old['service-deploy.mjs']!=args.expected_deploy or new['service-deploy.mjs']!=args.expected_deploy:
        raise ValueError('Installed broker pair differs from reviewed pair')
    for name in EXTRA:
        dest=BASE/name
        if os.path.lexists(dest):
            u.protected(dest)
            if dest.read_bytes()!=(HERE/name).read_bytes():raise ValueError('Existing publication worker differs')
    # No other application services or policies change. The existing updater
    # will refuse concurrent broker activity and record any forward repair.
    u.idle()
    ensure_directory(INBOX.parent,0,0,0o755)
    ensure_directory(INBOX,ubuntu.pw_uid,www.pw_gid,0o2750)
    for name in EXTRA:
        if not (BASE/name).exists():u.install_file(BASE/name,(HERE/name).read_bytes(),0o644)
    subprocess.run(['/usr/bin/python3','-I',str(HERE/'update-service-deploy.py'),'--apply',
        '--old-broker',args.expected_old_broker,'--old-deploy',args.expected_deploy,
        '--new-broker',new['broker.mjs'],'--new-deploy',new['service-deploy.mjs']],check=True,timeout=140)
    result=probe({'op':'living-book.publish'})
    if result.get('error')!='invalid_publication_request' or result.get('effect_state')!='not_dispatched':
        raise ValueError('Publication route not observed')
    for book,(site,active) in targets.items():
        if book not in previous_books:
            denied=probe({'op':'living-book.publish','book_id':book,'release':book+'-resources-'+'0'*64,
                          'expected_current':active.name,'receipt_sha256':'0'*64})
            if denied.get('error')!='owner_publication_delegation_required':
                raise ValueError('Unenrolled operation did not refuse: '+book)
    # Validate all reviewed identities before any ownership change. Acquire
    # every migration lock first, so a busy site cannot split the batch.
    changes={}
    with ExitStack() as stack:
        operations={}
        for book,proof in sorted(migrations.items()):
            site,active=targets[book]
            if active.name!=proof['expected_current']:raise ValueError('Reviewed current changed: '+book)
            operations[book]=stack.enter_context(locked_owner_migration(site,www.pw_uid,www.pw_gid,active.name))
        for book,proof in sorted(migrations.items()):
            verify_migration_receipt(book,requested[book],proof,ubuntu)
        if args.book=='musee':
            operations['musee']=stack.enter_context(locked_owner_migration(targets['musee'][0],www.pw_uid,www.pw_gid,targets['musee'][1].name))
        for book,apply in operations.items():
            changes[book]=apply()
        for book,proof in sorted(migrations.items()):
            verify_migration_receipt(book,requested[book],proof,ubuntu)
        for book,d in requested.items():
            preflight_site(book,d,www.pw_uid)
        persist_policy(u,before,prior,expected)
    print(json.dumps({'status':'PUBLICATION_OWNER_ENROLLED','books':sorted(requested),
                      'new_books':sorted(set(requested)-set(previous_books)),
                      'owner_migrations':changes,
                      'authority':'node-owner-local-role','policy':str(POLICY),'broker_sha256':new['broker.mjs']}))


def persist_policy(u,before,prior,expected):
    observed=POLICY.read_bytes() if POLICY.exists() else None
    if observed!=before:raise ValueError('Publication policy changed during enrollment')
    if prior!=expected:
        u.install_file(POLICY,(json.dumps(expected,sort_keys=True,indent=2)+'\n').encode(),0o600)
    u.protected(POLICY,private=True)
    if json.loads(POLICY.read_bytes())!=expected:raise ValueError('Publication policy verification failed')


if __name__=='__main__':main()
