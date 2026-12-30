#!/usr/bin/env python3
"""Render optional static Living Book orientation pages from declared content.

All routes are relative to the book's root, except explicitly external HTTPS
links. A book without an assistant or detail pages needs no such outputs.
"""
import argparse
from html import escape
import json
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.parse import urlsplit

CSS = Path(__file__).with_name("living-book-homepage.css")


def e(value):
    return escape(str(value), quote=True)


def target(value, page="index.html"):
    if not isinstance(value, str) or not value:
        raise ValueError("Missing link target")
    p = urlsplit(value)
    if p.scheme == "https" and p.netloc and not p.username and not p.password:
        return value
    if p.scheme or p.netloc or value.startswith("/") or not re.fullmatch(r"[A-Za-z0-9_./#-]+", value) or any(x in (".", "..") for x in p.path.split("/")):
        raise ValueError("Unsupported link target: " + value)
    if value.startswith("#"):
        return value
    return "../" * (len(PurePosixPath(page).parts)-1) + value


def anchor(item, css_class="", page="index.html", arrow=False, current=False):
    css = f' class="{e(css_class)}"' if css_class else ""
    route = target(item["href"], page)
    ext = ' target="_blank" rel="noopener noreferrer"' if route.startswith("https://") else ""
    here = ' aria-current="page"' if current else ""
    mark = '<span aria-hidden="true"> ↗</span>' if arrow else ""
    return f'<a{css} href="{e(route)}"{ext}{here}>{e(item["label"])}{mark}</a>'


def is_current(route, page):
    p = urlsplit(route)
    return not p.scheme and not p.fragment and (p.path + "index.html" if p.path.endswith("/") else p.path) == page


def links(items, page="index.html"):
    return " · ".join(anchor(item, page=page) for item in items)


def navigation(cfg,page):
    nav = list(cfg["navigation"])
    community = cfg.get("community", {})
    if community.get("enabled"):
        nav.append({"label": community.get("label", "Communauté"), "href": community["url"]})
    links=[]
    for item in nav:
        link=anchor(item,page=page,current=is_current(item["href"],page))
        if page=="guide.html" and item["href"]==cfg.get("situated_base"):
            link=link.replace("<a ", '<a id="situated-corpus" ',1)
        links.append(link)
    return "".join(links)


def project_navigation(cfg,page,html):
    """Replace only the explicitly marked principal menu; preserve all other bytes."""
    if not re.fullmatch(r"[a-z0-9-]+\.html",page) or page in ("book.html","n1.html","candidate.html"):
        raise ValueError("Not a managed working page: "+page)
    pattern=r'(<nav aria-label="Navigation principale">)[\s\S]*?(</nav>)'
    result,n=re.subn(pattern,lambda m:m[1]+navigation(cfg,page)+m[2],html)
    if n!=1:
        raise ValueError("Expected exactly one primary navigation: "+page)
    return result


def layout(cfg, title, description, content, page="index.html"):
    base = cfg["canonical_base"]
    canonical_path = page.removesuffix("index.html") if page.endswith("index.html") else page
    canonical = base + "/" + canonical_path
    prefix = "../" * (len(PurePosixPath(page).parts)-1)
    nav_html = navigation(cfg,page)
    community = cfg.get("community", {})
    footer = cfg.get("footer", {})
    footer_links = list(footer.get("links", []))
    if community.get("enabled"):
        footer_links.append({"label":community.get("label","Communauté"),"href":community["url"]})
    tagline = " · " + e(footer["text"]) if footer.get("text") else ""
    name = e(cfg["name"])
    preview = ""
    if page == "index.html" and cfg.get("share_image"):
        image = cfg["share_image"]
        if not image["url"].startswith("https://") or not image["alt"].strip():
            raise ValueError("Expected HTTPS share image and alternative text")
        preview = f'<meta property="og:image" content="{e(target(image["url"]))}">\n<meta property="og:image:alt" content="{e(image["alt"])}">\n'

    return f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="canonical" href="{e(canonical)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{e(canonical)}">
{preview}<link rel="stylesheet" href="{prefix}styles.css">
<link rel="stylesheet" href="{prefix}homepage.css">
</head>
<body class="living-book-landing">
<a class="skip" href="#contenu">Aller au contenu principal</a>
<header class="site landing-nav">
 <p class="mark"><a href="{prefix}index.html">{name}</a></p>
 <nav aria-label="Navigation principale">{nav_html}</nav>
</header>
<main id="contenu" class="landing-main">{content}</main>
<footer class="landing-footer">
 <p><strong>{name}</strong>{tagline}</p>
 <p>{links(footer_links,page)}</p>
</footer>
</body>
</html>
'''


def cards(items):
    return "".join(f'<article><h3>{e(p["title"])}</h3><p>{e(p["text"])}</p></article>' for p in items)


def heading(data, id):
    return f'<p class="eyebrow">{e(data["eyebrow"])}</p><h2 id="{id}">{e(data["title"])}</h2>'


def audience(cfg):
    """Optional neutral public observation, independent of immutable book releases."""
    a=cfg.get("audience")
    if not a:
        return ""
    book_id=e(a["book_id"])
    url=e(cfg["canonical_base"]+"/")
    readers=" · ".join(e(x) for x in a["target_audience"])
    return f'''<section id="audience" aria-labelledby="audience-title" data-book-id="{book_id}">
 <h2 id="audience-title">Audience du Livre Vivant</h2>
 <h3>Public visé</h3><p>{readers}</p>
 <h3>Audience observée</h3>
 <p id="audience-status" role="status">Aucune mesure disponible pour le moment.</p>
 <dl class="principle-grid"><div><dt>Accès aux pages</dt><dd id="audience-pages">—</dd></div><div><dt>Requêtes PDF</dt><dd id="audience-pdf">—</dd></div><div><dt>Requêtes EPUB</dt><dd id="audience-epub">—</dd></div></dl>
 <p>Requêtes HTTP, non lecteurs uniques. Les robots peuvent être compris dans ces mesures.</p>
 <h3>Lien du Livre Vivant</h3>
 <p><label for="audience-link">Adresse canonique</label> <input id="audience-link" type="url" readonly value="{url}"></p>
 <div class="action-row"><button type="button" class="action-secondary" id="audience-copy">Copier le lien</button><button type="button" class="action-secondary" id="audience-share" hidden>Partager</button></div>
 <p id="audience-share-status" role="status" aria-live="polite"></p>
</section>
<script>
(() => {{
 const el=id=>document.getElementById(id);
 const link=el('audience-link');
 const status=el('audience-share-status');
 el('audience-copy').addEventListener('click',async()=>{{
  try {{await navigator.clipboard.writeText(link.value);status.textContent='Lien copié.';}}
  catch {{link.focus();link.select();status.textContent='Lien sélectionné ; vous pouvez le copier.';}}
 }});
 if(typeof navigator.share==='function'){{
  const button=el('audience-share');button.hidden=false;
  button.addEventListener('click',async()=>{{try{{await navigator.share({{url:link.value}});}}catch{{}}}});
 }}
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 fetch('/.well-known/living-book-audience.json',{{cache:'no-store',credentials:'omit',redirect:'error'}}).then(r=>{{if(!r.ok)throw Error();return r.json();}}).then(x=>{{
  if(x.schema!=='living-book.audience/v1'||x.book_id!==el('audience').dataset.bookId||x.canonical_url!==link.value||!['observed','partial'].includes(x.state)||!Number.isFinite(Date.parse(x.observed_from))||!Number.isFinite(Date.parse(x.observed_until))||!Number.isFinite(Date.parse(x.generated_at))||Date.parse(x.observed_until)<Date.parse(x.observed_from)||Date.parse(x.generated_at)<Date.parse(x.observed_until)||Date.parse(x.generated_at)>Date.now()+60000||Date.now()-Date.parse(x.generated_at)>900000||!['pages','pdf','epub'].every(k=>valid(x.counts?.[k])))return;
  for(const k of ['pages','pdf','epub'])el('audience-'+k).textContent=x.counts[k].toLocaleString('fr-FR');
  el('audience-status').textContent='Période observée (UTC) : '+x.observed_from+' — '+x.observed_until+(x.state==='partial'?' · couverture partielle':'')+'.';
 }}).catch(()=>{{}});
}})();
</script>
'''


def home(cfg):
    actions = "".join(anchor(cfg[k], css, arrow=True) for k, css in
                      (("primary_action","action-primary"),("secondary_action","action-secondary")) if cfg.get(k))
    body = f'''
<section class="hero-panel" aria-labelledby="headline">
 <p class="eyebrow">{e(cfg["kicker"])}</p>
 <h1 id="headline">{e(cfg["headline"])}</h1>
 <p class="hero-lead">{e(cfg["lead"])}</p>
 <p class="hero-description">{e(cfg["introduction"])}</p>
 <div class="action-row">{actions}</div>
</section>
'''
    seen = {"headline", "explorer", "explorer-title", "comprendre", "comprendre-title", "contenu"}
    for panel in cfg.get("focus_panels", []):
        id = panel["id"]
        if not re.fullmatch(r"[a-z][a-z0-9-]*", id) or id in seen or id+"-title" in seen:
            raise ValueError("Invalid or duplicate focus panel ID")
        seen.update((id,id+"-title"))
        actions = anchor(panel["action"],"action-primary",arrow=True) if panel.get("action") else ""
        if panel.get("source"):
            actions += anchor(panel["source"],"subtle-link")
        body += f'''<section class="focus-panel" id="{id}" aria-labelledby="{id}-title">
 <div>{heading(panel,id+"-title")}<p>{e(panel["text"])}</p></div>
 <div class="focus-actions">{actions}</div>
</section>
'''
    if cfg.get("paths"):
        paths = "".join(f'''<article class="journey-card"><span class="journey-index">{e(p.get("number",f"{i:02}"))}</span>
<h3>{e(p["title"])}</h3><p>{e(p["description"])}</p>
{anchor(p,"card-action",arrow=True)}</article>''' for i,p in enumerate(cfg["paths"],1))
        h = cfg["paths_heading"]
        body += f'''<section id="explorer" aria-labelledby="explorer-title">
 {heading(h,"explorer-title")}<p>{e(h.get("text",""))}</p>
 <div class="journey-grid">{paths}</div>
</section>
'''
    if cfg.get("principles"):
        h = cfg["principles_heading"]
        body += f'''<section id="comprendre" aria-labelledby="comprendre-title">
 {heading(h,"comprendre-title")}
 <div class="principle-grid">{cards(cfg["principles"])}</div>
 <p class="reading-link">Pour approfondir : {links(h.get("links",[]))}</p>
</section>
'''
    return layout(cfg,cfg["name"]+" — "+cfg["headline"],cfg["lead"],body+audience(cfg))


def manifest_assistant(cfg, site):
    """Default independent-reader context, using the existing book identity."""
    import yaml
    m = yaml.safe_load((site.parent/"living-book.yml").read_text(encoding="utf-8"))
    book = m["book"]
    if m.get("schema") != "living-book/v1" or book["id"] != site.parent.name or cfg["canonical_base"] != "https://"+book["canonical_host"]:
        raise ValueError("Assistant manifest identity mismatch")
    base = cfg["canonical_base"]
    situated = "https://corpus.fractavolta.com/livres-vivants/"+book["id"]
    prompt = (f"Je souhaite explorer le Livre Vivant {book['title']}.\n"
              f"Finalité : {book.get('description','')}\n"
              f"Site : {base}/\nLivre : {base}/book.html\n"
              f"Corpus situé : {situated}\nIndex analytique : {situated}/index\n"
              f"Navigation : {situated}/llms.txt\nRecherche : {situated}/search?q= (ajoutez les termes de recherche)\n"
              "Lisez les sources accessibles, citez les passages utiles et distinguez faits, interprétations, propositions et inconnus. "
              "Signalez les documents inaccessibles ; ne prétendez pas les avoir lus. "
              "Aidez-moi à choisir une question ou proposez trois pistes de lecture.")
    result = {"headline":"Explorer avec votre IA", "lead":"Mobilisez votre assistant habituel pour explorer le Livre et ses sources.",
              "prompt":prompt,"providers":[{"label":name,"href":url} for name,url in [
                  ("ChatGPT","https://chatgpt.com/"),("Claude","https://claude.ai/"),("Gemini","https://gemini.google.com/"),("Grok","https://grok.com/")]]}
    if m.get("editorial",{}).get("guide") is True:
        result["guide"]={"label":"Interroger le Guide","href":"guide.html"}
    return result


def expand_manifest_assistant(cfg, site):
    if cfg.get("assistant") == {"source_manifest":"living-book.yml"}:
        cfg["assistant"] = manifest_assistant(cfg, site)
        cfg["situated_base"] = "https://corpus.fractavolta.com/livres-vivants/"+site.parent.name
        for label,href in [("Avec votre IA","assistants.html"),("Corpus",cfg["situated_base"]),("Index analytique",cfg["situated_base"]+"/index")]:
            if not any(item["href"]==href for item in cfg["navigation"]):
                cfg["navigation"].append({"label":label,"href":href})
    return cfg


def assistants(cfg):
    a=cfg["assistant"]
    providers="".join(anchor(p,"provider-link",arrow=True) for p in a["providers"])
    guide = f'Vous préférez un dialogue sur place ? {anchor(a["guide"])}. Ou ' if a.get("guide") else ""
    body=f'''
<section class="inner-page">
 <p class="eyebrow">{e(a.get("eyebrow","ASSISTANCE À LA LECTURE"))}</p>
 <h1>{e(a["headline"])}</h1><p class="hero-lead">{e(a["lead"])}</p>
 <ol class="steps"><li>Choisissez l'assistant que vous utilisez habituellement.</li>
 <li>Copiez ce contexte dans votre conversation.</li>
 <li>Choisissez votre question, demandez des sources et faites-vous votre propre opinion.</li></ol>
 <div class="provider-list">{providers}<a class="provider-link" href="#contexte">Autre assistant</a></div>
 <div id="contexte" class="prompt-panel">
 <label for="prompt">Contexte à transmettre à votre assistant</label>
 <textarea id="prompt" rows="17" readonly>{e(a["prompt"])}</textarea>
 <button type="button" class="action-primary copy-button" id="copy-prompt">Copier le contexte</button>
 <span id="copy-status" role="status" aria-live="polite"></span>
 <p class="prompt-help">Le texte peut aussi être sélectionné et copié manuellement. Aucun dialogue n'est transmis par ce site.</p>
 </div>
 <p class="reading-link">{guide}<a href="index.html">retourner à l'accueil</a>.</p>
</section>
<script>
(() => {{
  const button = document.getElementById('copy-prompt');
  const box = document.getElementById('prompt');
  const status = document.getElementById('copy-status');
  button.addEventListener('click', async () => {{
    try {{
      await navigator.clipboard.writeText(box.value);
      status.textContent = 'Contexte copié. Vous pouvez le coller dans votre assistant.';
    }} catch (_) {{
      box.focus(); box.select();
      status.textContent = 'Texte sélectionné : copiez-le avec Ctrl+C (ou le menu du navigateur).';
    }}
  }});
}})();
</script>
'''
    return layout(cfg,"Avec votre IA — "+cfg["name"],a["lead"],body,"assistants.html")


def paragraphs(items):
    return "".join(f"<p>{e(text)}</p>" for text in items)


def detail(cfg, data):
    page=data["path"]
    body=f'''<section class="inner-page">
 <p class="eyebrow">{e(data["eyebrow"])}</p>
 <h1>{e(data["title"])}</h1><p class="hero-lead">{e(data["lead"])}</p>
'''
    for section in data.get("sections",[]):
        body+=f'<h2>{e(section["title"])}</h2>'+paragraphs(section.get("paragraphs",[]))
        if section.get("cards"):
            body+=f'<div class="principle-grid">{cards(section["cards"])}</div>'
    c=data.get("callout")
    if c:
        body+=f'''<div class="focus-panel"><div><p class="eyebrow">{e(c["eyebrow"])}</p><h2>{e(c["title"])}</h2>
{paragraphs(c.get("paragraphs",[]))}</div><div class="focus-actions">
{anchor(c["action"],"action-primary",page,arrow=True) if c.get("action") else ""}
{"".join(anchor(item,"subtle-link",page) for item in c.get("links",[]))}
</div></div>'''
    for region in data.get("editorial_index_regions", []):
        if not isinstance(region, str) or not re.fullmatch(r"[A-Z][A-Z0-9 ]*", region):
            raise ValueError("Invalid editorial index region")
        body += f'  <!-- BEGIN GENERATED {region} -->\n  <!-- END GENERATED {region} -->\n'
    body+=f'<p class="reading-link">{links(data.get("reading_links",[]),page)}</p></section>'
    return layout(cfg,data["title"]+" — "+cfg["name"],data["lead"],body,page)


def render(config_path):
    def unique(items):
        result={}
        for key,value in items:
            if key in result:
                raise ValueError("Duplicate homepage configuration key: "+key)
            result[key]=value
        return result
    cfg=json.loads(config_path.read_text(encoding="utf-8"), object_pairs_hook=unique)
    if cfg.get("schema")!="living-book-homepage/v2":
        raise ValueError("Unsupported homepage schema")
    base=cfg.get("canonical_base","")
    if not re.fullmatch(r"https://[a-z0-9.-]+",base):
        raise ValueError("canonical_base must identify an HTTPS origin")
    site=config_path.parent
    if cfg.get("audience") is not None:
        import yaml
        opt=cfg["audience"]
        if not isinstance(opt,dict) or set(opt)!={"source_manifest"} or opt["source_manifest"] != "living-book.yml" or cfg.get("navigation_only"):
            raise ValueError("Invalid audience declaration")
        m=yaml.safe_load((site.parent/opt["source_manifest"]).read_text(encoding="utf-8"))
        b=m["book"]
        readers=b.get("target_audience")
        if isinstance(readers,str): readers=[readers]
        if m.get("schema")!="living-book/v1" or b.get("id")!=site.parent.name or not re.fullmatch(r"[a-z0-9][a-z0-9-]*",b["id"]) or base!="https://"+b["canonical_host"] or not isinstance(readers,list) or not readers or len(readers)>16 or not all(isinstance(x,str) and 0<len(x.strip())<=300 for x in readers):
            raise ValueError("Invalid audience identity or intended readership")
        cfg["audience"]={"book_id":b["id"],"target_audience":readers}
    expand_manifest_assistant(cfg, site)
    if cfg.get("navigation_only") is True:
        if cfg.get("detail_pages"):
            raise ValueError("Navigation-only mode cannot generate detail pages")
        outputs={"homepage.css":CSS.read_text(encoding="utf-8")} if cfg.get("assistant") else {}
    else:
        outputs={"index.html":home(cfg),"homepage.css":CSS.read_text(encoding="utf-8")}
    if cfg.get("assistant"):
        outputs["assistants.html"]=assistants(cfg)
    if cfg.get("guide_client") == "factory":
        outputs["guide.js"]=(Path(__file__).parent.parent/"assets/guide-client.js").read_text(encoding="utf-8")
    for data in cfg.get("detail_pages",[]):
        page=data["path"]
        if not re.fullmatch(r"[a-z0-9-]+/index\.html",page) or page.split("/")[0] in ("editions","ressources") or page in outputs:
            raise ValueError("Invalid or duplicate detail page path")
        outputs[page]=detail(cfg,data)
    for page in cfg.get("managed_navigation_pages",[]):
        if page in outputs or not re.fullmatch(r"[a-z0-9-]+\.html",page) or page in ("book.html","n1.html","candidate.html"):
            raise ValueError("Invalid managed page: "+page)
        outputs[page]=project_navigation(cfg,page,(site/page).read_text(encoding="utf-8"))
    return {site/name:content for name,content in outputs.items()}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config",type=Path,help="Path to homepage.json")
    parser.add_argument("--check",action="store_true",help="Verify committed outputs match their sources")
    args=parser.parse_args()
    outputs=render(args.config.resolve())
    mismatches=[]
    for path,content in outputs.items():
        if args.check:
            if not path.is_file() or path.read_text(encoding="utf-8")!=content:
                mismatches.append(str(path))
        else:
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(content,encoding="utf-8")
            print("RENDER",path)
    if mismatches:
        print("OUT_OF_DATE",*mismatches,sep="\n",file=sys.stderr)
        return 1
    print("HOMEPAGE_CHECK_OK" if args.check else "HOMEPAGE_RENDER_OK")
    return 0


if __name__=="__main__":
    sys.exit(main())
