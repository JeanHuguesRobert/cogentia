#!/usr/bin/env python3
"""Read-only GitHub branch review: compare current HEAD trees, not merge-base diffs.

The private receipt contains repository names, branch names and paths.
No API mutation, checkout, clone, push, delete or merge is performed.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import quote

def gh(*args, timeout=40):
    output = subprocess.run(["gh", *args], capture_output=True, text=True, timeout=timeout)
    if output.returncode:
        raise RuntimeError(("gh " + " ".join(args[:2]) + ": " + output.stderr[:120]).strip())
    return json.loads(output.stdout)

def tree_diff(current, branch):
    """Only a real HEAD-to-HEAD blob comparison proves content presence."""
    if current.get("truncated") or branch.get("truncated"):
        return {"complete": False, "old_only": [], "changed": [], "same_blobs": 0}
    current_map = {x["path"]: x["sha"] for x in current.get("tree", [])
                   if x.get("type") == "blob"}
    branch_map = {x["path"]: x["sha"] for x in branch.get("tree", [])
                  if x.get("type") == "blob"}
    return {
        "complete": True,
        "old_only": sorted(set(branch_map) - set(current_map)),
        "changed": sorted(x for x in set(branch_map) & set(current_map)
                          if branch_map[x] != current_map[x]),
        "same_blobs": sum(branch_map[x] == current_map[x]
                          for x in set(branch_map) & set(current_map)),
    }

def inspect_repo(repo):
    owner, name = repo.split("/", 1)
    info = gh("api", "repos/" + repo)
    default = info.get("default_branch")
    if not default or info.get("empty"):
        return {"repo": repo, "status": "empty", "branches": []}
    branches = gh("api", "repos/" + repo + "/branches?per_page=100")
    if len(branches) == 100:
        return {"repo": repo, "status": "pagination_required", "branches": []}
    all_branches = [b for b in branches if not b["name"].startswith("dependabot/")]
    default_ref = next((b["commit"]["sha"] for b in all_branches
                        if b["name"] == default), None)
    if not default_ref:
        raise ValueError("default branch not found " + repo)
    main_tree = gh("api", "repos/" + repo + "/git/trees/" + default_ref + "?recursive=1")
    candidates = []
    for branch in all_branches:
        name = branch["name"]
        if name == default:
            continue
        status = gh("api", "repos/" + repo + "/compare/"
                    + quote(default, safe="") + "..." + quote(name, safe=""))
        child_tree = gh("api", "repos/" + repo + "/git/trees/"
                        + branch["commit"]["sha"] + "?recursive=1")
        candidate = {
            "name": name,
            "head": branch["commit"]["sha"],
            "ahead": status.get("ahead_by"),
            "behind": status.get("behind_by"),
            "compare_status": status.get("status"),
            **tree_diff(main_tree, child_tree),
        }
        candidates.append(candidate)
    return {"repo": repo, "status": "ok", "default": default,
            "default_head": default_ref, "branches": candidates}

def write_private(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".github-branch-audit-", dir=path.parent)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(data, stream, indent=2, ensure_ascii=False)
            stream.write("\n")
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--repo", action="append", default=[])
    p.add_argument("--owner", action="append", default=[])
    p.add_argument("--out", type=Path)
    p.add_argument("--workers", type=int, default=5)
    opts = p.parse_args()
    repositories = set(opts.repo)
    for owner in opts.owner:
        data = gh("repo", "list", owner, "--limit", "200",
                  "--json", "name,nameWithOwner,isArchived")
        repositories.update(x["nameWithOwner"] for x in data if not x["isArchived"])
    if not repositories:
        p.error("supply --repo or --owner")
    def safe(repo):
        try:
            return inspect_repo(repo)
        except Exception as exc:
            return {"repo":repo,"status":"ERROR","error":str(exc)[:160]}
    with ThreadPoolExecutor(max_workers=max(1,min(opts.workers,8))) as executor:
        reports = list(executor.map(safe, sorted(repositories)))
    totals = {
        "repositories": len(reports),
        "repositories_with_extra_branches": sum(bool(x.get("branches")) for x in reports),
        "extra_branches": sum(len(x.get("branches", [])) for x in reports),
        "branch_only_paths": sum(len(b["old_only"]) for x in reports
                                 for b in x.get("branches", [])),
        "branches_with_unmerged_commits": sum((b["ahead"] or 0)>0 for x in reports
                                               for b in x.get("branches", [])),
        "branches_with_missing_content": sum(bool(b["old_only"]) for x in reports
                                             for b in x.get("branches", [])),
        "incomplete": sum(x.get("status") != "ok" for x in reports)
                    + sum(not b["complete"] for x in reports
                          for b in x.get("branches", [])),
    }
    receipt = {
        "schema": "cogentia.github_branch_corpus_audit.v1",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "totals": totals,
        "repositories": reports,
    }
    if opts.out:
        write_private(opts.out, receipt)
    print(json.dumps({"schema":receipt["schema"],"checked_at":receipt["checked_at"],
                      "totals":totals},ensure_ascii=False))
    return 0 if totals["incomplete"] == 0 else 2

if __name__ == "__main__":
    raise SystemExit(main())
