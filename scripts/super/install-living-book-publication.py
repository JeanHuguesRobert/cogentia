#!/usr/bin/env python3
"""One-time owner enrollment of an existing working Living Book.

Run from a root-private, independently hash-verified bundle. Reuses the
existing broker updater and its idle/forward-repair checks. Never opens sudo
to callers or changes service-deployment policies.
"""
import argparse
import fcntl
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


def migrate_museum_directories(site, uid, gid):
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
                    raise ValueError('Unexpected Museum deployment lock')
                fcntl.flock(lock_fd,fcntl.LOCK_EX | fcntl.LOCK_NB)
                for fd in (site_fd,release_fd):
                    st=os.fstat(fd)
                    if st.st_uid not in (0,uid) or st.st_mode & 0o022:
                        raise ValueError('Unexpected Museum directory ownership')
                for fd in (lock_fd,release_fd,site_fd):
                    if os.fstat(fd).st_uid==0:
                        os.fchown(fd,uid,gid)
            finally:
                os.close(lock_fd)
        finally:
            os.close(release_fd)
    finally:
        os.close(site_fd)


def main():
    a=argparse.ArgumentParser(description=__doc__)
    target=a.add_mutually_exclusive_group(required=True)
    target.add_argument('--enable-privai-working-publication',action='store_const',const='privai',dest='book')
    target.add_argument('--enable-museum-working-publication',action='store_const',const='musee',dest='book')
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
    site=Path('/srv/www')/args.book
    descriptor={'origin_slug':args.book,'canonical_host':SITES[args.book]}
    expected={'schema':'cogentia.living-book-publication.owner-policy/v1','enabled':True,
              'target':'node:fracta2','authority':'node-owner-local-role','socket_gid':ubuntu.pw_gid,
              'books':{}}
    if os.path.lexists(POLICY):
        u.protected(POLICY,private=True)
        expected=json.loads(POLICY.read_bytes())
        if not owner.policy_valid(expected,ubuntu.pw_gid):
            raise ValueError('Existing publication policy is invalid')
    enrolled=expected['books'].get(args.book)
    if enrolled is not None and enrolled!=descriptor:
        raise ValueError('Existing publication target differs')
    expected['books'][args.book]=descriptor
    if not owner.policy_valid(expected,ubuntu.pw_gid):
        raise ValueError('Conflicting publication target')
    old=u.hashes(u.read_modules(BASE))
    new=u.hashes(u.read_modules(HERE))
    if old['broker.mjs'] not in (args.expected_old_broker,new['broker.mjs']) or old['service-deploy.mjs']!=args.expected_deploy or new['service-deploy.mjs']!=args.expected_deploy:
        raise ValueError('Installed broker pair differs from reviewed pair')
    for name in EXTRA:
        dest=BASE/name
        if os.path.lexists(dest):
            u.protected(dest)
            if dest.read_bytes()!=(HERE/name).read_bytes():raise ValueError('Existing publication worker differs')
    directories=(site,site/'releases')
    accepted_owners={0,www.pw_uid} if args.book=='musee' else {www.pw_uid}
    for path in directories:
        st=path.lstat()
        if not stat.S_ISDIR(st.st_mode) or st.st_uid not in accepted_owners or st.st_mode & 0o022:
            raise ValueError('Unexpected public site directory: '+str(path))
    active=(site/'current').resolve(strict=True)
    if not (site/'current').is_symlink() or active.parent!=site/'releases' or not active.is_dir():
        raise ValueError('Expected an existing active release')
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
    if enrolled is None:
        denied=probe({'op':'living-book.publish','book_id':args.book,'release':args.book+'-resources-'+'0'*64,
                      'expected_current':active.name,'receipt_sha256':'0'*64})
        if denied.get('error')!='owner_publication_delegation_required':
            raise ValueError('Unenrolled operation did not refuse')
    if args.book=='musee':
        migrate_museum_directories(site,www.pw_uid,www.pw_gid)
    if not POLICY.exists() or json.loads(POLICY.read_bytes())!=expected:
        u.install_file(POLICY,(json.dumps(expected,sort_keys=True,indent=2)+'\n').encode(),0o600)
    u.protected(POLICY,private=True)
    if json.loads(POLICY.read_bytes())!=expected:raise ValueError('Publication policy verification failed')
    print(json.dumps({'status':'PUBLICATION_OWNER_ENROLLED','books':[args.book],
                      'authority':'node-owner-local-role','policy':str(POLICY),'broker_sha256':new['broker.mjs']}))


if __name__=='__main__':main()
