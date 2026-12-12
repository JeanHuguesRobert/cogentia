import importlib.util
import contextlib
import io
import json
from unittest.mock import patch
import os
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('upgrade', Path(__file__).with_name('update-service-deploy.py'))
upgrade = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upgrade)


class UpgradeTests(unittest.TestCase):
    def test_exact_pair_or_already_current(self):
        old = {'broker.mjs': 'a', 'service-deploy.mjs': 'b'}
        new = {'broker.mjs': 'c', 'service-deploy.mjs': 'd'}
        self.assertEqual(upgrade.transition(old, old, new), 'upgrade')
        self.assertEqual(upgrade.transition(new, old, new), 'already_current')
        self.assertEqual(upgrade.transition({'broker.mjs':'a','service-deploy.mjs':'d'},old,new),'forward_repair')
        with self.assertRaisesRegex(RuntimeError, 'installed_pair_changed'):
            upgrade.transition({'broker.mjs':'unknown','service-deploy.mjs':'d'},old,new)

    def test_exact_bytes_and_no_symlink_or_writable_source(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = {n: n.encode() for n in upgrade.MODULES}
            expected = upgrade.hashes(data)
            for name, value in data.items():
                (root / name).write_bytes(value)
                (root / name).chmod(0o600)
            self.assertEqual(upgrade.read_modules(root, expected, uid=os.getuid()), data)
            first = root / 'broker.mjs'
            first.write_bytes(b'wrong')
            with self.assertRaisesRegex(RuntimeError, 'module_hash_mismatch'):
                upgrade.read_modules(root, expected, uid=os.getuid())
            first.write_bytes(data[first.name])
            first.chmod(0o666)
            with self.assertRaisesRegex(RuntimeError, 'unprotected_path'):
                upgrade.read_modules(root, expected, uid=os.getuid())
            first.unlink()
            first.symlink_to(root / 'service-deploy.mjs')
            with self.assertRaisesRegex(RuntimeError, 'unprotected_path'):
                upgrade.read_modules(root, expected, uid=os.getuid())

    def test_listening_socket_is_not_active_peer(self):
        self.assertFalse(upgrade.active_peers('u_str LISTEN 0 511 /run/cogentia-super/broker.sock 123 * 0'))
        self.assertTrue(upgrade.active_peers('u_str ESTAB 0 0 /run/cogentia-super/broker.sock 123 * 456'))
        self.assertFalse(upgrade.active_peers('u_str ESTAB 0 0 /run/other.sock 123 * 456'))


    def scenario(self, action, *, failed_probe=False, busy=False, already=False):
        # All files and command adapters are isolated fixtures. No root calls.
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base, state, parent = root / 'installed', root / 'state', root / 'stage'
            source = parent / 'super'
            for path in (base, state, parent, source):
                path.mkdir(mode=0o700)
            script = source / 'update-service-deploy.py'
            script.write_bytes(b'fixture')
            old = {n: ('old:' + n).encode() for n in upgrade.MODULES}
            new = {n: ('new:' + n).encode() for n in upgrade.MODULES}
            initial = new if already else old
            for name in upgrade.MODULES:
                (base / name).write_bytes(initial[name])
                (source / name).write_bytes(new[name])
            policy_bytes = {n: ('existing:' + n).encode() for n in upgrade.POLICIES}
            for name, value in policy_bytes.items():
                (state / name).write_bytes(value)
                (state / name).chmod(0o600)
            calls = []
            real_protected = upgrade.protected
            def local_protected(path, **kw):
                kw["uid"] = os.getuid()
                return real_protected(path, **kw)
            def run(*args):
                if args[:2] == ('/usr/bin/systemctl', 'is-active'):
                    return 'active'
                if args[:2] in [('/usr/bin/systemctl', 'start'), ('/usr/bin/systemctl', 'stop')]:
                    calls.append(args[1:]); return ''
                if args[:2] == ('/usr/local/bin/node', '--check'):
                    return ''
                raise AssertionError(args)
            def probe():
                calls.append(('probe',))
                if failed_probe:
                    raise RuntimeError('fixture_probe_failed')
            def idle():
                if busy:
                    raise RuntimeError('broker_has_connected_callers')
            def install(path, data, mode):
                assert path.is_relative_to(root)
                path.write_bytes(data); path.chmod(mode)
            args = ['update', action, '--old-broker', upgrade.digest(old['broker.mjs']),
                    '--old-deploy', upgrade.digest(old['service-deploy.mjs']),
                    '--new-broker', upgrade.digest(new['broker.mjs']),
                    '--new-deploy', upgrade.digest(new['service-deploy.mjs'])]
            output = io.StringIO()
            with patch.multiple(upgrade, BASE=base, STATE=state, __file__=str(script),
                    protected=local_protected, run=run, idle=idle, probe=probe,
                    install_file=install, service_state=lambda: {'service': 'same'}), \
                    patch.object(upgrade.os, 'geteuid', return_value=0), \
                    patch.object(upgrade.socket, 'gethostname', return_value='fracta2'), \
                    patch('sys.argv', args), contextlib.redirect_stdout(output):
                if busy or failed_probe:
                    with self.assertRaises(RuntimeError): upgrade.main()
                else:
                    upgrade.main()
            self.assertEqual({n: (state / n).read_bytes() for n in policy_bytes}, policy_bytes)
            installed = {n: (base / n).read_bytes() for n in old}
            records = [json.loads(p.read_text()) for p in state.glob('broker-module-update.*/receipt.json')]
            return calls, installed == new, records, json.loads(output.getvalue()) if output.getvalue() else None

    def test_check_is_non_effectful(self):
        calls, changed, records, result = self.scenario('--check')
        self.assertEqual(calls, [])
        self.assertFalse(changed)
        self.assertEqual(records, [])
        self.assertFalse(result['applied'])

    def test_upgrade_preserves_policies_and_other_services(self):
        calls, changed, records, result = self.scenario('--apply')
        self.assertEqual(calls, [('stop', upgrade.UNIT), ('start', upgrade.UNIT), ('probe',)])
        self.assertTrue(changed)
        self.assertTrue(result['applied'])
        self.assertEqual(records, [result])

    def test_probe_failure_preserves_new_pair_for_forward_repair(self):
        calls, changed, records, _ = self.scenario('--apply', failed_probe=True)
        self.assertTrue(changed)
        self.assertEqual(calls,[('stop',upgrade.UNIT),('start',upgrade.UNIT),('probe',)])
        self.assertEqual(records[0]['recovery'],'forward_repair_required')
        self.assertFalse(records[0]['ok'])

    def test_busy_or_already_current_does_not_restart(self):
        calls, changed, records, _ = self.scenario('--apply', busy=True)
        self.assertEqual((calls, changed, records), ([], False, []))
        calls, changed, records, result = self.scenario('--apply', already=True)
        self.assertEqual(calls, [('probe',)])
        self.assertTrue(changed)
        self.assertEqual(records, [])
        self.assertFalse(result['applied'])

    def test_collection_opt_in_preserves_unrelated_policy_fields(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            value={'schema':'cogentia.service-deploy.owner-policy/v1','enabled':True,
                'service':'mcp-cogentia.service','target':'node:fracta2',
                'authority':'node-owner-local-role','socket_gid':123,'restart_enabled':False}
            for n in upgrade.POLICIES:
                (root/n).write_text(json.dumps(value if n==upgrade.POLICIES[0] else {'unrelated':n}))
                (root/n).chmod(0o600)
            real_protected=upgrade.protected
            def protected(path,**kw):
                kw['uid']=os.getuid()
                return real_protected(path,**kw)
            def install(path,data,mode):
                path.write_bytes(data);path.chmod(mode)
            with patch.multiple(upgrade,STATE=root,protected=protected,install_file=install),patch.object(upgrade.grp,'getgrnam',return_value=type('Group',(),{'gr_gid':123})()):
                before=upgrade.policies()
                self.assertTrue(upgrade.enable_collection(before))
                after=upgrade.policies()
                self.assertEqual(upgrade.collection_policy(),{**value,'collection_enabled':True})
                self.assertEqual({n:before[n] for n in upgrade.POLICIES[1:]},{n:after[n] for n in upgrade.POLICIES[1:]})
                self.assertFalse(upgrade.enable_collection(after))
                ona={**value,'service':upgrade.SERVICES[1]}
                (root/upgrade.POLICIES[1]).write_text(json.dumps(ona))
                before=upgrade.policies()
                self.assertTrue(upgrade.enable_collection(before,1))
                after=upgrade.policies()
                self.assertEqual(upgrade.collection_policy(1),{**ona,'collection_enabled':True})
                self.assertEqual({n:before[n] for i,n in enumerate(upgrade.POLICIES) if i!=1},
                                 {n:after[n] for i,n in enumerate(upgrade.POLICIES) if i!=1})
                self.assertFalse(upgrade.enable_collection(after,1))



if __name__ == '__main__':
    unittest.main()
