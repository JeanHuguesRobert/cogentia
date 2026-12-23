#!/usr/bin/env python3
"""Prepare a flat release package from a reviewed candidate. No publication or freeze effect."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys

SPEC = importlib.util.spec_from_file_location('candidate_review', Path(__file__).with_name('review-candidate.py'))
R = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(R)
SHA = re.compile(r'[0-9a-f]{40}')
HEX = re.compile(r'[0-9a-f]{64}')
BASE_CHECKS = {'candidate_receipt','identity','date','rendered_file_digests','chapter_inventory','html_epub_identity','pdf_chapter_inventory','pdf_page_geometry','pdf_identity'}
TRACT_CHECKS = {'tract_identity','tract_file_digests','qr_decoded','tract_pdf_identity'}


def git(repo, *args):
    return subprocess.check_output(['git','-C',str(repo),*args],stderr=subprocess.PIPE)


def verify_commit(repo, commit):
    if not SHA.fullmatch(commit) or git(repo,'cat-file','-t',commit).strip()!=b'commit':
        raise ValueError('full Git commit required')


def verify_inputs(repo, commit, inputs):
    verify_commit(repo,commit)
    if not isinstance(inputs,dict) or not inputs:
        raise ValueError('missing render input inventory')
    for name, sha in inputs.items():
        p=PurePosixPath(name)
        if p.is_absolute() or '..' in p.parts or p.as_posix()!=name or not HEX.fullmatch(sha):
            raise ValueError(f'invalid input: {name}')
        data=git(repo,'show',f'{commit}:{name}')
        if hashlib.sha256(data).hexdigest()!=sha:
            raise ValueError(f'source commit differs from rendered input: {name}')


def info(data):
    return {'size':len(data),'sha256':hashlib.sha256(data).hexdigest()}


def json_bytes(value):
    return (json.dumps(value,ensure_ascii=False,indent=2,sort_keys=True)+'\n').encode()


def prepare(candidate, review_path, source_repo, source_commit, factory_commit, out):
    candidate=Path(candidate).resolve(strict=True)
    out=Path(out).absolute()
    if out.exists() or out.is_symlink() or candidate in out.resolve().parents:
        raise ValueError('output must be a new directory outside the candidate')
    receipt_bytes=R.checked_file(candidate,'receipt.json').read_bytes()
    receipt=json.loads(receipt_bytes)
    review_bytes=Path(review_path).read_bytes()
    review=json.loads(review_bytes)
    ident=receipt['edition_identity']; code=ident['code']; date=receipt['edition_date']
    if receipt.get('schema')!='living-book.final-candidate/v1' or receipt.get('status')!='final-candidate-non-frozen' or receipt.get('frozen') is not False:
        raise ValueError('a dated final candidate is required')
    if (review.get('schema')!='living-book.candidate-review/v1' or review.get('status')!='PASS' or review.get('errors')!=[] or review.get('grants_authority') is not False or review.get('receipt_sha256')!=info(receipt_bytes)['sha256'] or review.get('identity')!=ident or review.get('edition_date')!=date):
        raise ValueError('passing review of these exact candidate bytes required')
    checks=review.get('checks',{})
    required=BASE_CHECKS | (TRACT_CHECKS if receipt.get('tract_model') else set())
    if not required<=checks.keys() or any(not isinstance(x,dict) or x.get('ok') is not True for x in checks.values()):
        raise ValueError('review checks missing or unsuccessful')
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*',ident['book_id']) or not re.fullmatch(r'n[1-9][0-9]*',ident['edition']) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',date):
        raise ValueError('invalid edition identity for release tag')
    if ident['book_id']!=receipt['book_id'] or ident.get('state')!='preparing':
        raise ValueError('inconsistent preparation identity')
    verify_inputs(source_repo,source_commit,receipt['inputs'])
    verify_commit(Path(__file__).resolve().parents[3],factory_commit)
    # Copy exactly the reviewed bytes, not a second render. Rehash captured bytes
    # before writing; this closes the ordinary review-to-copy stale-input gap.
    assets={'render-receipt.json':receipt_bytes,'review-evidence.json':review_bytes}
    def capture(root,name,expected):
        data=R.checked_file(root,name).read_bytes()
        if info(data)!=expected:
            raise ValueError(f'artifact changed since review: {name}')
        assets[name]=data
    if review.get('files')!=receipt['files'] or set(receipt['files'])!=set(R.BOOK_FILES):
        raise ValueError('book inventory differs from review')
    for name, expected in review['files'].items():
        capture(candidate/'site',name,expected)
    if model:=receipt.get('tract_model'):
        expected=review.get('tract_files',{})
        if set(expected)!=set((*R.TRACT_FILES,'tract.json')) or any(expected[k]!=model['files'][k] for k in R.TRACT_FILES):
            raise ValueError('tract inventory differs from review')
        for name, value in expected.items():
            capture(candidate/'projections',name,value)
        if json.loads(assets['tract.json'])!=model:
            raise ValueError('tract model differs from render receipt')
    tag=f"living-book/{ident['book_id']}/{date}-v{ident['edition'][1:]}"
    manifest={'schema':'living-book.freeze-manifest/v1','book_id':ident['book_id'],'edition':ident['edition'],'edition_id':ident['edition_id'],'code':code,'edition_date':date,'source_commit':source_commit,'factory_commit':factory_commit,'release_tag':tag,'status':'candidate-reviewed','frozen':False,'grants_authority':False,'files':{name:info(data) for name,data in sorted(assets.items())},'review':{'evidence':'review-evidence.json','receipt_sha256':info(review_bytes)['sha256'],'mechanical':'PASS','visual_judgment':review.get('visual_judgment'),'content_parity':review.get('content_parity')},'provenance':{'source_inputs':'verified_against_git_commit','source_input_count':len(receipt['inputs']),'factory_commit':'declared_existing_commit_not_execution_attestation'}}
    assets['freeze-manifest.json']=json_bytes(manifest)
    # The destination is exclusively created; a previously prepared package is
    # never overwritten. Remove only our incomplete output if writing fails.
    out.mkdir()
    try:
        for name,data in sorted(assets.items()):
            with (out/name).open('xb') as f: f.write(data)
        for name,data in assets.items():
            if info((out/name).read_bytes())!=info(data):
                raise ValueError(f'output verification failed: {name}')
    except BaseException:
        shutil.rmtree(out)
        raise
    return {'schema':'living-book.freeze-preparation/v1','status':'PREPARED_NOT_FROZEN','grants_authority':False,'edition_id':ident['edition_id'],'code':code,'release_tag':tag,'manifest_sha256':info(assets['freeze-manifest.json'])['sha256'],'asset_count':len(assets),'source_input_count':len(receipt['inputs']),'out':str(out)}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('candidate',type=Path); p.add_argument('--review',required=True,type=Path); p.add_argument('--source-repo',required=True,type=Path); p.add_argument('--source-commit',required=True); p.add_argument('--factory-commit',required=True); p.add_argument('--out',required=True,type=Path)
    a=p.parse_args()
    try:
        result=prepare(a.candidate,a.review,a.source_repo,a.source_commit,a.factory_commit,a.out)
    except Exception as e:
        print(json.dumps({'status':'FAIL','grants_authority':False,'error':str(e)},ensure_ascii=False));return 1
    print(json.dumps(result,ensure_ascii=False,indent=2));return 0

if __name__=='__main__':
    sys.exit(main())
