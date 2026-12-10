#!/usr/bin/env python3
"""Owner-operated replacement of the two broker modules, with no new grant.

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
    require(current == before, 'installed_pair_changed_since_review')
    return 'upgrade'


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
            for unit in SERVICES}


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
            return
        except (ConnectionError, FileNotFoundError, TimeoutError):
            time.sleep(.25)
    raise RuntimeError('broker_readiness_timeout')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--check', action='store_true')
    action.add_argument('--apply', action='store_true')
    for arg in ('old-broker', 'old-deploy', 'new-broker', 'new-deploy'):
        parser.add_argument('--' + arg, required=True)
    args = parser.parse_args()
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
    run('/usr/bin/systemctl', 'is-active', UNIT)
    idle()
    receipt = {'schema': 'cogentia.broker-module-update/v1', 'old': current, 'new': new,
               'policy_sha256': before, 'decision': decision, 'applied': False}
    if args.check or decision == 'already_current':
        if decision == 'already_current':
            probe()
        print(json.dumps({**receipt, 'ok': True}))
        return
    backup = Path(tempfile.mkdtemp(prefix='broker-module-update.', dir=STATE))
    for name, mode in MODULES.items():
        install_file(backup / name, previous[name], mode)
    changed = False
    try:
        idle()
        run('/usr/bin/systemctl', 'stop', UNIT)
        idle()
        require(policies() == before, 'policy_changed_during_maintenance')
        read_modules(BASE, old)
        changed = True
        for name, mode in reversed(tuple(MODULES.items())):
            install_file(BASE / name, candidate[name], mode)
        run('/usr/bin/systemctl', 'start', UNIT)
        probe()
        read_modules(BASE, new)
        require(policies() == before, 'owner_policy_changed')
        require(service_state() == units, 'application_service_changed_during_maintenance')
    except Exception as exc:
        receipt.update(ok=False, error=str(exc), backup=str(backup), recovery='inspection_required')
        try:
            if changed:
                run('/usr/bin/systemctl', 'stop', UNIT)
                for name, mode in MODULES.items():
                    install_file(BASE / name, previous[name], mode)
            run('/usr/bin/systemctl', 'start', UNIT)
            require(hashes(read_modules(BASE)) == current, 'recovery_module_mismatch')
            require(policies() == before, 'recovery_policy_mismatch')
            receipt['recovery'] = 'previous_modules_restored' if changed else 'previous_modules_unchanged'
        finally:
            install_file(backup / 'receipt.json', (json.dumps(receipt, sort_keys=True) + '\n').encode(), 0o600)
        raise
    receipt.update(ok=True, applied=True, backup=str(backup), application_services=units)
    install_file(backup / 'receipt.json', (json.dumps(receipt, sort_keys=True) + '\n').encode(), 0o600)
    print(json.dumps(receipt, sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}))
        raise SystemExit(1)
