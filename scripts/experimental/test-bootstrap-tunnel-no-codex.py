#!/usr/bin/env python3
"""Local Reality Test for #370, using the existing tunnel-client binary.

No production profile, API key, tunnel identifier, Codex home or live shell
listener is used. The dev proxy provides its own in-memory control plane.
It intentionally cannot qualify the hosted control plane or remote clients.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request


def require(condition, label):
    if not condition:
        raise RuntimeError(label)


def rpc(url, method, params=None, *, auth=None, request_id=1):
    body = {'jsonrpc': '2.0', 'id': request_id, 'method': method}
    if params is not None:
        body['params'] = params
    headers = {'Content-Type': 'application/json',
               'Accept': 'application/json, text/event-stream'}
    if auth:
        headers['Authorization'] = 'Bearer ' + auth
    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers)
    try:
        # Only local URLs and no proxy inherited from the operator.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(request, timeout=8) as response:
            data = response.read(1024 * 1024).decode()
            content_type = response.headers.get('Content-Type', '')
            status = response.status
    except urllib.error.HTTPError as error:
        return error.code, {}
    if 'text/event-stream' in content_type:
        data = next(line[6:] for line in data.splitlines() if line.startswith('data: '))
    return status, json.loads(data) if data else {}


def stop(process):
    if process is None or process.poll() is not None:
        return
    os.killpg(process.pid, signal.SIGTERM)
    try:
        process.wait(5)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.wait(5)


def launch(args, env, log, cwd):
    with log.open('wb') as stream:
        return subprocess.Popen(args, env=env, cwd=cwd,
                                stdout=stream, stderr=stream, start_new_session=True)


def wait_for(predicate, seconds, process, label):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        require(process.poll() is None, label + ':process_exited')
        try:
            if predicate():
                return
        except (OSError, ValueError):
            pass
        time.sleep(.1)
    raise RuntimeError(label + ':timeout')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tunnel-client', required=True, type=Path)
    parser.add_argument('--expected-sha256', required=True)
    parser.add_argument('--node', default='/usr/local/bin/node')
    args = parser.parse_args()
    binary = args.tunnel_client.resolve(strict=True)
    with binary.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    require(digest == args.expected_sha256, 'unexpected_tunnel_binary')
    require(os.geteuid() != 0, 'unprivileged_fixture_required')
    shell = Path(__file__).with_name('jhn-shell-mcp.mjs').resolve(strict=True)
    results = {'schema': 'cogentia.bootstrap-no-codex-test/v1',
               'tunnel_binary_sha256': digest,
               'environment': 'local_in_memory_control_plane',
               'production_credentials': False, 'checks': []}
    with tempfile.TemporaryDirectory(prefix='bootstrap-no-codex-') as name:
        d = Path(name)
        os.chmod(d, 0o700)
        token = secrets.token_hex(32)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        upstream = f'http://127.0.0.1:{port}/mcp'
        env = {'PATH': '/usr/bin:/bin:/usr/local/bin', 'HOME': name, 'LANG': 'C.UTF-8',
               'JHN_SHELL_MCP_TOKEN': token, 'JHN_SHELL_MCP_PORT': str(port),
               'JHN_SHELL_MCP_CWD': name, 'JHN_SHELL_MCP_AUDIT': str(d / 'audit.jsonl'),
               'TUNNEL_CLIENT_CODEX_APP_SERVER_CMD': '/usr/bin/false'}
        profile = d / 'profile.yaml'
        # Fixture credential only, generated for this disposable listener.
        profile.write_text('config_version: 1\nmcp:\n  server_urls:\n    - url: ' + upstream +
                           '\n  extra_headers:\n    Authorization: Bearer ' + token +
                           '\n  discovery_extra_headers:\n    Authorization: Bearer ' + token + '\n')
        profile.chmod(0o600)
        server = proxy = None
        try:
            server = launch([args.node, str(shell)], env, d / 'server.log', d)
            wait_for(lambda: rpc(upstream, 'ping', auth=token)[0] == 200,
                     6, server, 'upstream')
            require(rpc(upstream, 'ping')[0] == 401, 'unauthenticated_upstream_not_refused')
            results['checks'].append('upstream_auth_401')
            proxy = launch([str(binary), 'dev', 'proxy', '--backend', 'go',
                            '--profile-file', str(profile), '--health-listen-addr', '127.0.0.1:0',
                            '--url-file', str(d / 'proxy.json'), '--duration', '45s',
                            '--readiness-timeout', '12s'], env, d / 'proxy.log', d)
            def connection_ready():
                return json.loads((d / 'proxy.json').read_text()).get('mcp_url')
            wait_for(connection_ready, 16, proxy, 'proxy')
            url = connection_ready()
            require(url.startswith('http://127.0.0.1:'), 'nonlocal_proxy')
            status, response = rpc(url, 'initialize', {
                'protocolVersion': '2025-03-26', 'capabilities': {},
                'clientInfo': {'name': 'bootstrap-fixture', 'version': '1'}})
            require(status == 200 and 'result' in response, 'initialize_failed')
            results['checks'].append('initialize')
            status, response = rpc(url, 'tools/list', request_id=2)
            require(status == 200 and response['result']['tools'][0]['name'] == 'shell_exec',
                    'catalogue_mismatch')
            results['checks'].append('tools_list')
            status, response = rpc(url, 'tools/call', {'name': 'shell_exec',
                'arguments': {'command': 'printf BOOTSTRAP_WITHOUT_CODEX'}}, request_id=3)
            require(status == 200 and not response['result']['isError'], 'diagnostic_failed')
            result = json.loads(response['result']['content'][0]['text'])
            require(result['stdout'] == 'BOOTSTRAP_WITHOUT_CODEX' and result['exit_code'] == 0
                    and result['identity']['uid'] == os.getuid(), 'diagnostic_mismatch')
            results['checks'].append('diagnostic_nonroot')
            _, denied = rpc(url, 'tools/call', {'name': 'shell_exec',
                'arguments': {'command': 'id -u', 'execution_mode': 'super'}}, request_id=4)
            require(denied.get('error', {}).get('code') == -32602 or
                    denied.get('result', {}).get('isError') is True, 'super_not_refused')
            results['checks'].append('super_without_cop_refused')
            audit = [json.loads(line) for line in (d / 'audit.jsonl').read_text().splitlines()]
            require(len(audit) == 2 and audit[0]['event'] == 'started'
                    and audit[1]['event'] == 'finished'
                    and audit[0]['id'] == audit[1]['id'] == result['invocation_id'],
                    'audit_not_correlated')
            results['checks'].append('audit_correlated')
            tree = subprocess.check_output(['pstree', '-p', str(proxy.pid)], text=True)
            require('codex(' not in tree, 'unexpected_codex_child')
            results['checks'].append('no_codex_child')
            results['invocation_id'] = result['invocation_id']
        finally:
            stop(proxy)
            stop(server)
    print(json.dumps({**results, 'ok': True}, sort_keys=True))


if __name__ == '__main__':
    main()
