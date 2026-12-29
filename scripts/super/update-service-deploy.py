#!/usr/bin/env python3
"""Owner-operated forward update of the two broker modules.
An explicit --enable-collection or --enable-ona-collection enrolls only the
selected bounded source-release collector. --enable-daemon-restart enrolls
the separate restart-only daemon descriptor, not deployment or collection.
--enable-civic-restart enrolls the existing civic service in the same mechanism.

Use a reviewed root-private stage. The owner pauses callers during the short
maintenance window: the historical broker has no atomic drain API.
"""
import argparse
import hashlib
import grp
import json
import os
from pathlib import Path
import socket
import stat
import subprocess
import tempfile
import time

BASE = Path('/usr/local/libexec/cogentia-super')
STATE = Path('/var/lib/cogentia-super')
SOCKET = Path('/run/cogentia-super/broker.sock')
UNIT = 'cogentia-super.service'
MODULES = {'broker.mjs': 0o755, 'service-deploy.mjs': 0o644}
POLICIES = ('service-deploy-policy.json', 'service-deploy-ona-policy.json',
            'service-deploy-consent-policy.json')
SERVICES = ('mcp-cogentia.service', 'operium-node-agent.service', 'cogentia-jhn-consent.service')
DAEMON = 'cogentia.service'
DAEMON_DROP = Path('/etc/systemd/system/cogentia.service.d/zz-delegated-restart.conf')
DAEMON_POLICY = 'service-deploy-daemon-policy.json'
DAEMON_COMMAND = '/usr/local/bin/node /srv/cogentia/repos/cogentia/scripts/cogentia.js daemon --host 127.0.0.1 --port 8790'
DAEMON_CONFIG = ('[Service]\nWorkingDirectory=/var/lib/cogentia\nExecStart=\nExecStart=' + DAEMON_COMMAND +
                 '\nNoNewPrivileges=yes\nCapabilityBoundingSet=\nAmbientCapabilities=\n').encode()
CIVIC = 'pertitellu-fracta-preview.service'
CIVIC_DROP = Path('/etc/systemd/system/pertitellu-fracta-preview.service.d/zz-delegated-restart.conf')
CIVIC_POLICY = 'service-deploy-civic-policy.json'
CIVIC_CWD = '/srv/cogentia/repos/inseme/apps/platform/fracta'
CIVIC_COMMAND = '/usr/local/bin/node ' + CIVIC_CWD + '/pertitellu-server.ts'
CIVIC_CONFIG = ('[Service]\nWorkingDirectory=' + CIVIC_CWD + '\nExecStart=\nExecStart=' + CIVIC_COMMAND +
                '\nNoNewPrivileges=yes\nCapabilityBoundingSet=\nAmbientCapabilities=\n').encode()
DAEMON_HOOKS = ('ExecCondition', 'ExecStartPre', 'ExecStartPost', 'ExecReload', 'ExecStop', 'ExecStopPost')



def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def protected(path, *, directory=False, private=False, uid=0):
    st = path.lstat()
    require((stat.S_ISDIR(st.st_mode) if directory else stat.S_ISREG(st.st_mode))
            and st.st_uid == uid and not st.st_mode & (0o077 if private else 0o022),
            'unprotected_path:' + str(path))
    return st


def read_modules(directory, expected=None, uid=0):
    result = {}
    for name in MODULES:
        path = directory / name
        protected(path, uid=uid)
        data = path.read_bytes()
        require(len(data) <= 1024 * 1024, 'module_too_large:' + name)
        if expected is not None:
            require(digest(data) == expected[name], 'module_hash_mismatch:' + name)
        result[name] = data
    return result


def hashes(modules):
    return {name: digest(data) for name, data in modules.items()}


def transition(current, before, after):
    if current == after:
        return 'already_current'
    require(set(current)==set(before)==set(after) and all(current[n] in (before[n],after[n]) for n in current), 'installed_pair_changed_since_review')
    return 'upgrade' if current==before else 'forward_repair'


def active_peers(output):
    return any(str(SOCKET) in line and 'ESTAB' in line.split() for line in output.splitlines())


def run(*args):
    return subprocess.check_output(args, text=True, timeout=100).strip()


def policies():
    result = {}
    for name in POLICIES:
        path = STATE / name
        protected(path, private=True)
        result[name] = digest(path.read_bytes())
    return result


def idle():
    require(not os.path.lexists(STATE / 'service-deploy-receipts/active.lock'), 'deployment_requires_reconciliation')
    require(not active_peers(run('/usr/bin/ss', '-xanH')), 'broker_has_connected_callers')
    pid = int(run('/usr/bin/systemctl', 'show', UNIT, '-p', 'MainPID', '--value'))
    if pid:
        group = run('/usr/bin/systemctl', 'show', UNIT, '-p', 'ControlGroup', '--value')
        require(group == '/system.slice/' + UNIT, 'unexpected_broker_cgroup')
        members = (Path('/sys/fs/cgroup') / group.lstrip('/') / 'cgroup.procs').read_text().split()
        require(set(members) == {str(pid)}, 'broker_has_running_children')


def service_state():
    return {unit: run('/usr/bin/systemctl', 'show', unit, '-p', 'MainPID', '-p', 'WorkingDirectory')
            for unit in (*SERVICES, DAEMON)}


def install_file(path, data, mode):
    fd, temp = tempfile.mkstemp(prefix='.broker-update-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temp, mode)
        os.chown(temp, 0, 0)
        os.replace(temp, path)
        fd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def probe():
    # Invalid fixed service: proves the new route exists without dispatching.
    for _ in range(20):
        try:
            st = SOCKET.lstat()
            parent = SOCKET.parent.lstat()
            gid = grp.getgrnam('ubuntu').gr_gid
            require(stat.S_ISSOCK(st.st_mode) and st.st_uid == 0 and st.st_gid == gid
                    and stat.S_IMODE(st.st_mode) == 0o660 and stat.S_ISDIR(parent.st_mode)
                    and parent.st_uid == 0 and parent.st_gid == gid and stat.S_IMODE(parent.st_mode) == 0o750,
                    'unexpected_socket_identity')
            with socket.socket(socket.AF_UNIX) as conn:
                conn.settimeout(3)
                conn.connect(str(SOCKET))
                conn.sendall(b'{"op":"service.restart","service":"invalid.service","request_id":"upgrade-probe"}\n')
                with conn.makefile('rb') as reply:
                    response = json.loads(reply.readline(65536))
            require(response.get('error') == 'invalid_deployment_request' and response.get('executed') is False,
                    'new_restart_route_not_observed')
            with socket.socket(socket.AF_UNIX) as conn:
                conn.settimeout(3)
                conn.connect(str(SOCKET))
                conn.sendall(b'{"op":"service.collect","service":"invalid.service","request_id":"upgrade-probe"}\n')
                with conn.makefile('rb') as reply:
                    response = json.loads(reply.readline(65536))
            require(response.get('error') == 'invalid_deployment_request' and response.get('executed') is False,
                    'new_collection_route_not_observed')
            return
        except (ConnectionError, FileNotFoundError, TimeoutError):
            time.sleep(.25)
    raise RuntimeError('broker_readiness_timeout')


def collection_policy(index=0):
    require(index in (0,1),'unsupported_collection_policy')
    p=STATE/POLICIES[index]
    protected(p,private=True)
    value=json.loads(p.read_bytes())
    require(value.get('schema')=='cogentia.service-deploy.owner-policy/v1'
            and value.get('enabled') is True and value.get('service')==SERVICES[index]
            and value.get('target')=='node:fracta2' and value.get('authority')=='node-owner-local-role'
            and value.get('socket_gid')==grp.getgrnam('ubuntu').gr_gid
            and isinstance(value.get('collection_enabled',False),bool),
            'unexpected_collection_owner_policy')
    return value


def enable_collection(before,index=0):
    require(policies()==before,'owner_policy_changed')
    value=collection_policy(index)
    if value.get('collection_enabled') is True:return False
    value['collection_enabled']=True
    install_file(STATE/POLICIES[index],(json.dumps(value,sort_keys=True,indent=2)+'\n').encode(),0o600)
    require(collection_policy(index)==value,'collection_policy_verification_failed')
    after=policies()
    require(all(after[n]==before[n] for i,n in enumerate(POLICIES) if i!=index),'unrelated_policy_changed')
    return True


def daemon_state(service=DAEMON):
    props = ('User', 'Group', 'SupplementaryGroups', 'NoNewPrivileges', 'CapabilityBoundingSet',
             'AmbientCapabilities', 'WorkingDirectory', 'ExecStart', 'ExecStartEx', 'ActiveState', 'MainPID',
             'FragmentPath', 'DropInPaths', *DAEMON_HOOKS, *(k+'Ex' for k in DAEMON_HOOKS))
    output = run('/usr/bin/systemctl', 'show', service, '--all', *(v for k in props for v in ('-p', k)))
    return dict(line.split('=', 1) for line in output.splitlines())


def restart_spec(service):
    require(service in (DAEMON, CIVIC), 'unsupported_restart_service')
    return ((DAEMON_DROP, DAEMON_POLICY, '/var/lib/cogentia', DAEMON_COMMAND, DAEMON_CONFIG)
            if service == DAEMON else (CIVIC_DROP, CIVIC_POLICY, CIVIC_CWD, CIVIC_COMMAND, CIVIC_CONFIG))


def validate_daemon_state(value, hardened=False, service=DAEMON):
    _, _, cwd, command, _ = restart_spec(service)
    prefix = '{ path=/usr/local/bin/node ; argv[]=' + command
    require(value.get('User') == 'ubuntu' and value.get('Group') in ('', 'ubuntu')
            and not value.get('SupplementaryGroups') and value.get('AmbientCapabilities') == ''
            and value.get('WorkingDirectory') == cwd
            and value.get('NoNewPrivileges') == 'yes'
            and value.get('ExecStart', '').startswith(prefix+' ; ')
            and value.get('ExecStartEx', '').startswith(prefix+' ; flags= ; ')
            and ' ; {' not in value['ExecStart'] and ' ; {' not in value['ExecStartEx']
            and not any(value.get(k) or value.get(k+'Ex') for k in DAEMON_HOOKS)
            and (not hardened or value.get('CapabilityBoundingSet') == ''), 'unexpected_daemon_unit')
    require(value.get('ActiveState') == 'active' and value.get('MainPID','').isdigit()
            and int(value['MainPID']) > 0, 'daemon_not_stably_active')
    require(value.get('FragmentPath') == '/etc/systemd/system/' + service, 'unexpected_daemon_fragment')


def daemon_enrollment_preflight(service=DAEMON):
    drop, policy_name, _, _, config = restart_spec(service)
    before = daemon_state() if service == DAEMON else daemon_state(service)
    validate_daemon_state(before, service=service)
    protected(drop.parent.parent, directory=True)
    if drop.parent.exists():
        protected(drop.parent, directory=True)
    for name in [before['FragmentPath'], *before.get('DropInPaths','').split()]:
        file = Path(name)
        protected(file)
        protected(file.parent, directory=True)
    if os.path.lexists(drop):
        protected(drop)
        require(drop.read_bytes() == config, 'existing_daemon_dropin_differs')
    gid = grp.getgrnam('ubuntu').gr_gid
    require(gid > 0, 'unexpected_socket_gid')
    value = {'schema':'cogentia.service-deploy.owner-policy/v1','enabled':True,'restart_enabled':True,
             'service':service,'target':'node:fracta2','authority':'node-owner-local-role','socket_gid':gid}
    policy = STATE / policy_name
    if os.path.lexists(policy):
        protected(policy, private=True)
        require(json.loads(policy.read_bytes()) == value, 'existing_daemon_policy_differs')
        require(os.path.lexists(drop), 'missing_daemon_dropin')
        validate_daemon_state(before, hardened=True, service=service)
    return before, value


def probe_daemon_denied(service=DAEMON):
    with socket.socket(socket.AF_UNIX) as conn:
        conn.settimeout(3)
        conn.connect(str(SOCKET))
        conn.sendall((json.dumps({'op':'service.restart','service':service,'request_id':'restart-enrollment-denied'})+'\n').encode())
        with conn.makefile('rb') as reply:
            response = json.loads(reply.readline(65536))
    require(response.get('error') == 'owner_delegation_required' and response.get('executed') is False,
            'daemon_restart_not_denied_before_enrollment')


def enable_daemon_restart(before_policies, service=DAEMON):
    require(policies() == before_policies, 'owner_policy_changed')
    drop, policy_name, _, _, config = restart_spec(service)
    before, value = daemon_enrollment_preflight() if service == DAEMON else daemon_enrollment_preflight(service)
    policy = STATE / policy_name
    if os.path.lexists(policy):
        return {'changed':False,'policy_sha256':digest(policy.read_bytes()),'pid':before['MainPID']}
    if service == DAEMON: probe_daemon_denied()
    else: probe_daemon_denied(service)
    idle()
    if not drop.parent.exists():
        drop.parent.mkdir(mode=0o755)
    if not os.path.lexists(drop):
        install_file(drop, config, 0o644)
    # Reload definitions only; the actual restart remains the existing broker act.
    run('/usr/bin/systemctl','daemon-reload')
    after = daemon_state() if service == DAEMON else daemon_state(service)
    validate_daemon_state(after, hardened=True, service=service)
    require(after['MainPID'] == before['MainPID'], 'daemon_restarted_during_enrollment')
    require(str(drop) in after['DropInPaths'].split() and drop.read_bytes() == config,
            'daemon_dropin_not_effective')
    require(policies() == before_policies and not os.path.lexists(policy), 'owner_policy_changed')
    install_file(policy,(json.dumps(value,sort_keys=True,indent=2)+'\n').encode(),0o600)
    protected(policy, private=True)
    require(json.loads(policy.read_bytes()) == value and policies() == before_policies, 'daemon_policy_verification_failed')
    return {'changed':True,'policy_sha256':digest(policy.read_bytes()),'pid':before['MainPID']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--check', action='store_true')
    action.add_argument('--apply', action='store_true')
    for arg in ('old-broker', 'old-deploy', 'new-broker', 'new-deploy'):
        parser.add_argument('--' + arg, required=True)
    collection=parser.add_mutually_exclusive_group()
    collection.add_argument('--enable-collection',action='store_true')
    collection.add_argument('--enable-ona-collection',action='store_true')
    collection.add_argument('--enable-daemon-restart',action='store_true')
    collection.add_argument('--enable-civic-restart',action='store_true')
    args = parser.parse_args()
    collection_index=0 if args.enable_collection else 1 if args.enable_ona_collection else None
    require(os.geteuid() == 0 and socket.gethostname().split('.')[0] == 'fracta2', 'owner_on_fracta2_required')
    src = Path(__file__).absolute().parent
    protected(src, directory=True, private=True)
    protected(src.parent, directory=True, private=True)
    protected(Path(__file__).absolute())
    protected(BASE, directory=True)
    protected(STATE, directory=True, private=True)
    old = dict(zip(MODULES, (args.old_broker, args.old_deploy)))
    new = dict(zip(MODULES, (args.new_broker, args.new_deploy)))
    candidate = read_modules(src, new)
    for name in MODULES:
        run('/usr/local/bin/node', '--check', str(src / name))
    previous = read_modules(BASE)
    current = hashes(previous)
    decision = transition(current, old, new)
    before = policies()
    units = service_state()
    try:
        running = run('/usr/bin/systemctl', 'is-active', UNIT)=='active'
    except subprocess.CalledProcessError as e:
        require(e.returncode==3 and decision in ('already_current','forward_repair','upgrade'),
                'unexpected_broker_state')
        running=False
    idle()
    if collection_index is not None:
        collection_policy(collection_index)
    if args.enable_daemon_restart:
        daemon_enrollment_preflight()
    if args.enable_civic_restart:
        daemon_enrollment_preflight(CIVIC)
    receipt = {'schema': 'cogentia.broker-module-update/v1', 'old': current, 'new': new,
               'policy_sha256': before, 'decision': decision, 'applied': False,
               'collection_requested':collection_index is not None,
               'collection_target':SERVICES[collection_index] if collection_index is not None else None,
               'daemon_restart_requested':args.enable_daemon_restart, 'civic_restart_requested':args.enable_civic_restart}
    if args.check:
        if decision=='already_current' and running:probe()
        print(json.dumps({**receipt,'ok':True}))
        return
    if decision=='already_current' and running and collection_index is None and not args.enable_daemon_restart and not args.enable_civic_restart:
        probe()
        print(json.dumps({**receipt,'ok':True}))
        return
    journal=Path(tempfile.mkdtemp(prefix='broker-module-update.',dir=STATE))/'receipt.json'
    receipt['receipt']=str(journal)
    def record():
        install_file(journal,(json.dumps(receipt,sort_keys=True)+'\n').encode(),0o600)
    record()
    try:
        if decision!='already_current' or not running:
            idle()
            if running:run('/usr/bin/systemctl','stop',UNIT)
            idle()
            require(policies()==before,'policy_changed_during_maintenance')
            require(hashes(read_modules(BASE))==current,'installed_pair_changed_during_maintenance')
            for name,mode in reversed(tuple(MODULES.items())):
                if current[name]!=new[name]:install_file(BASE/name,candidate[name],mode)
            run('/usr/bin/systemctl','start',UNIT)
        probe()
        read_modules(BASE,new)
        require(policies()==before,'owner_policy_changed')
        require(service_state()==units,'application_service_changed_during_maintenance')
        if collection_index is not None:
            idle()
            receipt['collection_policy_changed']=enable_collection(before,collection_index)
        if args.enable_daemon_restart:
            idle()
            receipt['daemon_restart_enrollment']=enable_daemon_restart(before)
        if args.enable_civic_restart:
            idle()
            receipt['civic_restart_enrollment']=enable_daemon_restart(before,CIVIC)
        receipt.update(ok=True,applied=decision!='already_current' or not running,
                       policy_after_sha256=policies(),application_services=units)
        record()
        print(json.dumps(receipt,sort_keys=True))
    except Exception as exc:
        # Keep the actual pair for forward repair; do not reinstall old code.
        receipt.update(ok=False,error=str(exc),recovery='forward_repair_required',
                       observed_modules=hashes(read_modules(BASE)),policy_after_sha256=policies())
        record()
        raise


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}))
        raise SystemExit(1)
