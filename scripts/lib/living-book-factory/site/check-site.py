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
    expected_links=[x["href"] for x in cfg["navigation"]]
    if cfg.get("assistant")=={"source_manifest":"living-book.yml"}:
        base="https://corpus.fractavolta.com/livres-vivants/cogentia"
        expected_links.extend(h for h in ["assistants.html",base,base+"/index"] if h not in expected_links)
    assert p.links==expected_links,file
    assert len(set(p.ids))==len(p.ids),file
    if file=="contribuer.html":assert "experimenter" in p.ids and "contrib-form" in p.ids
assert "25 décembre 2026" in (project/"site/index.html").read_text()
page=(project/"site/contribuer.html").read_text()
assert 'id="cogentia-waitlist"' in page
assert 'href="https://services.acorsica.org/waitlist?source=cogentia" rel="noreferrer"' in page
assert "Vous pouvez contribuer sans compte ni inscription." in page
assert "Il ne crée ni compte ni inscription automatique." in page
assert 'Ouvrir mon logiciel de messagerie' not in page
assert 'demander mon accord avant de transmettre mes coordonnées' in page
assert 'Avec mon IA —' not in (HERE/"render-living-book-homepage.py").read_text()
assert 'Avec votre IA —' in (HERE/"render-living-book-homepage.py").read_text()
assert 'avec votre agent personnel' in (HERE.parent/"assets/guide-page.html").read_text()
assert 'Préparer pour votre assistant' in (HERE.parent/"resource-projections.js").read_text()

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
    assert 'id="experimenter"' not in (site/"contribuer.html").read_text()
    assert "github.com/JeanHuguesRobert/cogentia" not in (site/"contribuer.html").read_text()
    assert 'id="cooperation"' in (site/"contribuer.html").read_text()
    assert 'href="https://services.acorsica.org/waitlist?source=other-book" rel="noreferrer"' in (site/"contribuer.html").read_text()
    assert "Il ne crée ni compte ni inscription automatique." in (site/"contribuer.html").read_text()
    assert 'mailto:institutmariani@gmail.com' not in (site/"contribuer.html").read_text()
    assert 'id="btn-email"' not in (site/"contribuer.html").read_text()
    assert not (site/"assistants.html").exists()
    # Retrofit the existing authored home without replacing its body.
    cfgpath=site/"homepage.json"
    original=cfgpath.read_text()
    authored=(site/"index.html").read_text()
    retrofit={"schema":"living-book-homepage/v2","name":"Other Book","canonical_base":"https://other.example",
              "navigation_only":True,"navigation":[{"label":"Avec votre IA","href":"assistants.html"}],
              "managed_navigation_pages":["index.html"],"assistant":{"source_manifest":"living-book.yml"}}
    cfgpath.write_text(json.dumps(retrofit))
    outputs=home.render(cfgpath)
    expanded={**retrofit,"navigation":[*retrofit["navigation"],{"label":"Corpus","href":"https://corpus.fractavolta.com/livres-vivants/other-book"},{"label":"Index analytique","href":"https://corpus.fractavolta.com/livres-vivants/other-book/index"}]}
    assert outputs[site/"index.html"]==home.project_navigation(expanded,"index.html",authored)
    assert "https://corpus.fractavolta.com/livres-vivants/other-book/index" in outputs[site/"assistants.html"]
    assert 'id="copy-prompt"' in outputs[site/"assistants.html"] and 'homepage.css' in outputs[site/"assistants.html"]
    assert 'Interroger le Guide' not in outputs[site/"assistants.html"]
    assert site/"guide.js" not in outputs
    cfgpath.write_text(json.dumps({**retrofit,"guide_client":"factory"}))
    with_client=home.render(cfgpath)
    assert with_client[site/"guide.js"]==(HERE.parent/"assets/guide-client.js").read_text()
    cfgpath.write_text(json.dumps(retrofit))
    for file,value in outputs.items(): file.write_text(value)
    assert home.render(cfgpath)==outputs
    cfgpath.write_text(original)
    # Opt-in audience is driven by the book identity, not an external tracker.
    cfg2=json.loads((site/"homepage.json").read_text())
    cfg2["audience"]={"source_manifest":"living-book.yml"}
    (site/"homepage.json").write_text(json.dumps(cfg2))
    manifest=dest/"living-book.yml"
    manifest.write_text(manifest.read_text().replace("  canonical_host: other.example", "  canonical_host: other.example\n  target_audience: 'Tous & lecteurs'"))
    rendered=home.render(site/"homepage.json")[site/"index.html"]
    assert 'id="audience"' in rendered and 'Tous &amp; lecteurs' in rendered
    assert 'value="https://other.example/"' in rendered
    assert '/.well-known/living-book-audience.json' in rendered
    assert 'Aucune mesure disponible' in rendered and 'navigator.share({url:link.value})' in rendered
    assert 'credentials:\'omit\'' in rendered
    assert 'capable.acorsica.org' not in rendered
    manifest.write_text(manifest.read_text().replace('other.example','wrong.example'))
    try: home.render(site/"homepage.json")
    except ValueError: pass
    else: raise AssertionError("Mismatched audience canonical origin accepted")

# Same index capability for a root magazine, nested site and standalone resources.
index=module("render-editorial-index")
a=index.source_anchor("projects/first/magazine/story.md")
b=index.source_anchor("projects/second/magazine/story.md")
template="Authored introduction\n  <!-- BEGIN GENERATED CURRENT MAGAZINE -->\n  <!-- END GENERATED CURRENT MAGAZINE -->\nArchives preserved"
reader={ "candidate.html": f"<section id='{a}'></section>",
         "book.html": f'<span id="{b}"></span>',
         "ressources/story.html": "<html><h1>Story</h1></html>" }
first=index.render_editorial_index(template,[("First & <story>","candidate.html#"+a)],reader,index_page="magazine.html")
assert 'href="candidate.html#'+a+'"' in first and "First &amp; &lt;story&gt;" in first
second=index.render_editorial_index(template,[("Second","book.html#"+b),("Resource","ressources/story.html")],reader,index_page="magazine/index.html")
assert 'href="../book.html#'+b+'"' in second and 'href="../ressources/story.html"' in second
assert second.startswith("Authored introduction") and second.endswith("Archives preserved")
assert index.render_editorial_index(second,[("Second","book.html#"+b),("Resource","ressources/story.html")],reader,index_page="magazine/index.html")==second
assert "../book.html" not in index.render_editorial_index(second,[("Resource","ressources/story.html")],reader,index_page="magazine/index.html")
for entries,pages in [
    ([("Missing","book.html#absent")],reader),
    ([("Duplicate","book.html#"+b)],{**reader,"book.html":reader["book.html"]*2}),
    ([("A","book.html#"+b),("B","book.html#"+b)],reader),
    ([("Missing","ressources/absent.html")],reader),
    ([("Unsafe","https://other.example/book.html")],reader),
    ([("Unsafe","../book.html")],reader),
]:
    try: index.render_editorial_index(template,entries,pages,index_page="magazine.html")
    except ValueError: pass
    else: raise AssertionError("Invalid editorial target accepted")
declaration={"schema":"living-book.editorial-indexes/v1","indexes":[
    {"page":"magazine/index.html","section":"magazine","target":"resource","region":"CURRENT MAGAZINE",
     "heading":"Magazine","list_id":"current-magazine-index","exclude_prefixes":["projects/second/archive/"]}]}
selected={"magazine":["projects/second/magazine/story.md","projects/second/archive/old.md"]}
pages={**reader,"magazine/index.html":template}
result=index.project_declared_indexes(declaration,selected,lambda p:"Story",pages,
    resources={"projects/second/magazine/story.md":"ressources/story.html"})
assert '../ressources/story.html' in result["magazine/index.html"]
assert index.project_declared_indexes(declaration,{"magazine":[]},lambda p:"Story",pages)["magazine/index.html"].count("<li>")==0
try: index.project_declared_indexes(declaration,selected,lambda p:"Story",pages)
except ValueError: pass
else: raise AssertionError("Undeclared resource admitted")
print("LIVING_BOOK_DECLARED_INDEX_TEST_PASS")
print("LIVING_BOOK_EDITORIAL_INDEX_TEST_PASS")
# Actual Cogentia consumer: staged composition, stable source identity, and
# detection of a missing target, without modifying its source site.
reader_indexes=module("render-reader-indexes")
cfg=json.loads((project/"site/editorial-indexes.json").read_text())
assert {(item["page"],item["section"]) for item in cfg["indexes"]}=={("magazine.html","magazine"),("annexes.html","annexes")}
expected=index.source_anchor("projects/cogentia/magazine/01-noel-2026.md")
magazine=(project/"site/magazine.html").read_text()
assert 'href="book.html#'+expected+'"' in magazine
assert 'href="book.html#chapitre-2"' not in magazine
assert "BEGIN_FEDERATED_FEED" in magazine
annexes=(project/"site/annexes.html").read_text()
assert 'data-editorial-surface="authored-evidence"' in annexes
annex_anchor=index.source_anchor("projects/cogentia/annexes/01-revue-interne-2026-12-28.md")
assert 'href="book.html#'+annex_anchor+'"' in annexes
with tempfile.TemporaryDirectory(prefix="lbf-reader-index-") as td:
    dest=Path(td)
    (dest/"magazine.html").write_text(magazine)
    (dest/"annexes.html").write_text(annexes)
    book=(project/"site/book.html").read_text()
    (dest/"book.html").write_text(book)
    assert reader_indexes.project_reader_indexes(project,dest)=={"magazine.html":magazine,"annexes.html":annexes}
    # Reordering the numbered chapters cannot change the stable index.
    (dest/"book.html").write_text(book.replace('id="chapitre-2"','id="chapitre-99"'))
    assert reader_indexes.project_reader_indexes(project,dest)=={"magazine.html":magazine,"annexes.html":annexes}
    (dest/"book.html").write_text(book.replace('id="'+expected+'"','id="absent"'))
    try: reader_indexes.project_reader_indexes(project,dest)
    except ValueError as exc: assert "target missing" in str(exc)
    else: raise AssertionError("Missing selected reader source accepted")
print("COGENTIA_READER_INDEX_REALITY_TEST_PASS")
print("LIVING_BOOK_FACTORY_SITE_TEST_PASS")
