#!/usr/bin/env python3
"""Compose integrated-reader navigation from the canonical working selection."""
import argparse
import importlib.util
import json
from pathlib import Path
import subprocess
import yaml

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("editorial_index",HERE/"render-editorial-index.py")
index=importlib.util.module_from_spec(spec);spec.loader.exec_module(index)

def project_reader_indexes(project, site=None):
    project=project.resolve()
    site=site.resolve() if site else project/"site"
    config_path=project/"site/editorial-indexes.json"
    if not config_path.is_file():
        return {}
    cfg=json.loads(config_path.read_text())
    # Other target routes are composed by their own existing release adapters.
    declared=[item for item in cfg["indexes"] if item.get("target")=="reader" and item.get("reader")=="book.html"]
    if not declared:
        return {}
    if set(cfg)!={"schema","indexes"}:
        raise ValueError("Invalid integrated reader index declaration")
    root=Path(subprocess.check_output(["git","-C",str(project),"rev-parse","--show-toplevel"],text=True).strip()).resolve()
    manifest=next((project/n for n in ("living-book.yml","manifest.yml") if (project/n).is_file()))
    rel=yaml.safe_load(manifest.read_text())["projection"]["selection"]
    selected=(project/rel).resolve()
    if not selected.is_relative_to(project):
        raise ValueError("Selection outside project")
    data=yaml.safe_load(selected.read_text())
    if data.get("frozen") is not False or data.get("status") not in ("working","in_preparation"):
        raise ValueError("Expected unfrozen working selection")
    titles={}
    selection={}
    for section in ("chapters","magazine","cases","annexes"):
        values=data.get(section,[])
        if isinstance(values,str): values=[values]
        if not isinstance(values,list):
            raise ValueError("Invalid selection section")
        selection[section]=[]
        for value in values:
            if not isinstance(value,str) or any(x in ("",".","..") for x in value.split("/")):
                raise ValueError("Invalid selected source")
            source=((root if value.startswith(("projects/","research/")) else project)/value).resolve()
            if not source.is_relative_to(project) and not (data.get("source_scope")=="corpus-public" and source.is_relative_to(root/"research")):
                raise ValueError("Source outside admitted project or research")
            key=source.relative_to(root).as_posix()
            index.source_anchor(key)
            raw=source.read_text()
            if not raw.startswith("---\n"):
                raise ValueError("Expected public source metadata")
            _,sep,_=raw[4:].partition("\n---")
            meta=yaml.safe_load(raw[4:].split("\n---",1)[0]) if sep else {}
            if meta.get("visibility")!="public" or not isinstance(meta.get("title"),str) or not meta["title"].strip():
                raise ValueError("Expected explicitly public titled source: "+key)
            if key in titles:
                raise ValueError("Duplicate selected source: "+key)
            titles[key]=meta["title"]
            selection[section].append(key)
    pages={"book.html":(site/"book.html").read_text()}
    for item in declared:
        page=index.page_path(item["page"])
        if page=="book.html":
            raise ValueError("Cannot overwrite reader")
        pages[page]=(site/page).read_text()
    return index.project_declared_indexes({"schema":cfg["schema"],"indexes":declared},selection,titles.__getitem__,pages)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("--site-dir",type=Path)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    site=args.site_dir or args.project/"site"
    outputs=project_reader_indexes(args.project,site)
    for name,content in outputs.items():
        page=site/name
        if page.read_text()!=content:
            if args.check: raise ValueError("Stale editorial index: "+name)
            page.write_text(content)
    print("LIVING_BOOK_READER_INDEX_"+("CHECK" if args.check else "RENDER")+"_OK",len(outputs))

if __name__=="__main__":
    main()
