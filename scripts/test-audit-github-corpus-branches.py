#!/usr/bin/env python3
"""Unit test for current-tree comparison, no GitHub access."""
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import os
import tempfile
spec=spec_from_file_location('github_branch_audit',Path(__file__).parent/'ops/audit-github-corpus-branches.py')
module=module_from_spec(spec);spec.loader.exec_module(module)
current={"tree":[{"type":"blob","path":"same.md","sha":"a"},
                 {"type":"blob","path":"changed.md","sha":"b"},
                 {"type":"tree","path":"docs","sha":"c"}]}
historical={"tree":[{"type":"blob","path":"same.md","sha":"a"},
                    {"type":"blob","path":"changed.md","sha":"old"},
                    {"type":"blob","path":"unique.md","sha":"d"}]}
result=module.tree_diff(current,historical)
assert result["complete"] and result["old_only"]==["unique.md"]
assert result["changed"]==["changed.md"] and result["same_blobs"]==1
assert not module.tree_diff({"truncated":True},historical)["complete"]
with tempfile.TemporaryDirectory(prefix="gh-branch-audit-") as tmp:
 path=Path(tmp)/"state.json"
 module.write_private(path,{"test":"ok"})
 assert os.stat(path).st_mode & 0o077 == 0
 assert '"ok"' in path.read_text()
print("GITHUB_BRANCH_AUDIT_PASS: exact blob comparison, incomplete trees and private receipt")
