#!/usr/bin/env python3
"""Project only declared public working surfaces; never deploy or freeze."""
import argparse
from pathlib import Path
import subprocess
import sys

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    site=args.project.resolve()/"site"
    if not site.is_dir():
        parser.error("Expected a Living Book project with a site directory")
    steps=[("participation.json","render-living-book-participation.py"),
           ("homepage.json","render-living-book-homepage.py")]
    selected=[(site/config,Path(__file__).with_name(script)) for config,script in steps if (site/config).is_file()]
    if not selected:
        parser.error("No declared site surface configuration")
    for config,script in selected:
        subprocess.run([sys.executable,str(script),str(config),*(["--check"] if args.check else [])],check=True)
    print("LIVING_BOOK_SITE_"+("CHECK" if args.check else "RENDER")+"_OK")

if __name__=="__main__":
    main()
