#!/usr/bin/env python3
"""Regression against the actual Cogentia project and an external consumer."""
import importlib.util
import json
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys
import tempfile
import shutil

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
def module(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
home=module("render-living-book-homepage")
part=module("render-living-book-participation")
project=ROOT/"projects/cogentia"
subprocess.run([sys.executable,str(HERE/"render-site.py"),str(project),"--check"],check=True)
class Nav(HTMLParser):
    def __init__(self):
        super().__init__();self.in_nav=False;self.links=[];self.ids=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if "id" in a:self.ids.append(a["id"])
        if tag=="nav" and a.get("aria-label")=="Navigation principale":self.in_nav=True
        if tag=="a" and self.in_nav:self.links.append(a["href"])
    def handle_endtag(self,tag):
        if tag=="nav":self.in_nav=False
cfg=json.loads((project/"site/homepage.json").read_text())
for file in cfg["managed_navigation_pages"]:
    p=Nav();p.feed((project/"site"/file).read_text())
    assert p.links==[x["href"] for x in cfg["navigation"]],file
    assert len(set(p.ids))==len(p.ids),file
    if file=="contribuer.html":assert "experimenter" in p.ids and "contrib-form" in p.ids
assert "25 décembre 2026" in (project/"site/index.html").read_text()
assert "Liste d’attente en préparation" in (project/"site/contribuer.html").read_text()
page=(project/"site/contribuer.html").read_text()
for expected in ('Construisons ensemble la suite','data-contribution-kind="Rencontre"','data-contribution-kind="Coopération"','id="meet"','mailto:institutmariani@gmail.com','id="btn-email"','encodeURIComponent'):
    assert expected in page,expected
with tempfile.TemporaryDirectory(prefix="lbf-site-consumer-") as td:
    dest=Path(td)/"other-book";site=dest/"site";site.mkdir(parents=True)
    (dest/"living-book.yml").write_text("""schema: living-book/v1
book:
  id: other-book
  title: Other Book
  canonical_host: other.example
institution:
  publisher: Other Editor
  editorial_director: Other Director
  license: CC BY-SA 4.0
editorial:
  contributions: true
""")
    (site/"homepage.json").write_text(json.dumps({"schema":"living-book-homepage/v2","name":"Other Book","canonical_base":"https://other.example","kicker":"Livre Vivant","headline":"Other Book","lead":"Other research","introduction":"A distinct project","navigation":[{"label":"Accueil","href":"index.html"},{"label":"Mentions","href":"mentions.html"},{"label":"Contribuer","href":"contribuer.html"}]}))
    (site/"participation.json").write_text(json.dumps({"schema":"living-book.participation/v1","source_repository":"https://github.com/example/other","source_path":"projects/other-book","source_manifest":"living-book.yml"}))
    for mode in ([],["--check"]):
        subprocess.run([sys.executable,str(HERE/"render-site.py"),str(dest),*mode],check=True)
    assert "Other Editor" in (site/"mentions.html").read_text()
    assert "Cogentia" not in (site/"contribuer.html").read_text()
    assert 'id="cooperation"' in (site/"contribuer.html").read_text()
    assert 'mailto:institutmariani@gmail.com' not in (site/"contribuer.html").read_text()
    assert 'id="btn-email"' not in (site/"contribuer.html").read_text()
    assert not (site/"assistants.html").exists()
print("LIVING_BOOK_FACTORY_SITE_TEST_PASS")
