#!/usr/bin/env python3
"""Render institutional notices and an explicit, local contribution draft."""
import argparse
from html import escape
import importlib.util
import json
from pathlib import Path
import re
import sys
import yaml

spec = importlib.util.spec_from_file_location("homepage", Path(__file__).with_name("render-living-book-homepage.py"))
homepage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(homepage)
e = lambda x: escape(str(x), quote=True)


class UniqueLoader(yaml.SafeLoader):
    pass


def unique(items):
    result = {}
    for key, value in items:
        if not isinstance(key, str) or key in result:
            raise ValueError("Duplicate or invalid key")
        result[key] = value
    return result


def mapping(loader, node):
    return unique((loader.construct_object(k, deep=True), loader.construct_object(v, deep=True)) for k, v in node.value)


UniqueLoader.add_constructor("tag:yaml.org,2002:map", mapping)


def json_read(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique)


def source_path(value):
    if not isinstance(value, str) or not re.fullmatch(r"(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:md|yml|yaml)", value):
        raise ValueError("Invalid source document path")
    return value


def load(config_path):
    cfg = json_read(config_path)
    if cfg.get("schema") != "living-book.participation/v1":
        raise ValueError("Invalid participation schema")
    project = config_path.parent.parent
    repo = cfg["source_repository"]
    if not re.fullmatch(r"https://github\.com/[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+", repo):
        raise ValueError("Invalid public repository")
    if cfg["source_path"] != "projects/" + project.name:
        raise ValueError("Source path differs from project")
    name = source_path(cfg["source_manifest"])
    if name != "living-book.yml":
        raise ValueError("Expected canonical living-book.yml")
    manifest = yaml.load((project/name).read_text(encoding="utf-8"), Loader=UniqueLoader)
    if manifest.get("schema") != "living-book/v1" or manifest["book"]["id"] != project.name:
        raise ValueError("Manifest identity mismatch")
    home = homepage.expand_manifest_assistant(json_read(config_path.parent/"homepage.json"), config_path.parent)
    if home["canonical_base"] != "https://" + manifest["book"]["canonical_host"]:
        raise ValueError("Canonical host mismatch")
    if not all(isinstance(manifest["institution"].get(k), str) and manifest["institution"][k].strip()
               for k in ("publisher","editorial_director","license")):
        raise ValueError("Missing canonical institutional identity")
    if "source_issue" in cfg and (type(cfg["source_issue"]) is not int or cfg["source_issue"] < 1):
        raise ValueError("Invalid source issue")
    email=cfg.get("contact_email")
    if email is not None and (not isinstance(email,str) or not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}",email)):
        raise ValueError("Invalid contribution contact email")
    return cfg, manifest, home, project


def source(cfg, name):
    return cfg["source_repository"] + "/blob/main/" + cfg["source_path"] + "/" + source_path(name)


def link(label, url):
    return homepage.anchor({"label":label,"href":url})


def shell(home, page, title, description, body):
    name=e(home["name"])
    canonical=home["canonical_base"]+"/"+page
    return f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{name} — {e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="stylesheet" href="styles.css">
<link rel="canonical" href="{e(canonical)}">
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu principal</a>
<header class="site">
  <p class="mark"><a href="index.html">{name}</a></p>
  <nav aria-label="Navigation principale">{homepage.navigation(home,page)}</nav>
</header>
<main id="contenu">
{body}
</main>
<footer><p>{name} · Livre Vivant · <a href="mentions.html">Mentions et responsabilité éditoriale</a>.</p></footer>
</body>
</html>
'''


def mentions(cfg, manifest, home):
    institution=manifest["institution"]
    details=f'<p>{e(cfg["publisher_details"])}</p>' if cfg.get("publisher_details") else ""
    research=f'<p><strong>Unité de recherche :</strong> {e(institution["research_unit"])}</p>' if institution.get("research_unit") else ""
    notes="".join(f'<p>{e(note["text"])} {link("Source éditoriale",source(cfg,note["source"]))}.</p>' for note in cfg.get("institutional_notes",[]))
    license=e(institution["license"])
    if institution["license"]=="CC BY-SA 4.0":
        license=link("Creative Commons Attribution — Partage dans les mêmes conditions 4.0", "https://creativecommons.org/licenses/by-sa/4.0/deed.fr")
    guide=f'<p><strong>Guide conversationnel :</strong> {e(cfg["guide_privacy"])}</p>' if cfg.get("guide_privacy") else ""
    privacy="".join(f"<p>{e(note)}</p>" for note in cfg.get("privacy_notes",[]))
    hosting=f'<h2>Hébergement</h2><p>{e(cfg["hosting"])}</p>' if cfg.get("hosting") else ""
    repository=link("Corpus public",cfg["source_repository"]+"/tree/main/"+cfg["source_path"])
    issue=(" · "+link("Paquet cognitif",cfg["source_repository"]+"/issues/"+str(cfg["source_issue"]))) if cfg.get("source_issue") else ""
    body=f'''<h1>Mentions et responsabilité éditoriale</h1>
<p>Ce site est une projection publique de travail d'un Livre Vivant ; les éditions gelées sont identifiées séparément.</p>
<h2>Éditeur et direction éditoriale</h2>
<p><strong>Éditeur :</strong> {e(institution["publisher"])}</p>{details}{research}
<p><strong>Direction éditoriale :</strong> {e(institution["editorial_director"])}</p>
{notes}
<p>Les informations d'identité proviennent du {link("manifeste canonique",source(cfg,cfg["source_manifest"]))}.</p>
<h2>Licence</h2>
<p>{license}.</p>
<h2>Vie privée et contribution</h2>
<p>Le formulaire de contribution prépare un brouillon local. Il ne soumet pas automatiquement de données. Le contributeur choisit de copier son texte et de le transmettre par le canal qu'il sélectionne.</p>
{privacy}{guide}{hosting}
<p>{repository}{issue}.</p>
'''
    return shell(home,"mentions.html","Mentions et responsabilité éditoriale","Éditeur, licence, responsabilité et confidentialité du Livre Vivant.",body)


FORM_SCRIPT = r"""
<script>
(() => {
  const form=document.getElementById('contrib-form');
  const field=id=>document.getElementById(id);
  const target=field('target-case');
  const selected=new URLSearchParams(location.search).get('case');
  if (selected && Array.from(target.options).some(o=>o.value===selected)) target.value=selected;
  const mail=field('btn-email');
  for(const a of document.querySelectorAll('[data-contribution-kind]')) {
    a.addEventListener('click',()=>{field('kind').value=a.dataset.contributionKind;});
  }
  form.addEventListener('submit', event=>{
    event.preventDefault();
    const parts=[
      '### Contribution au Livre Vivant '+form.dataset.book,
      '', '- **Nature :** '+field('kind').value,
      '- **Cible :** '+target.value,
      '- **Référence précise :** '+(field('reference').value||'Non renseignée'),
      '- **Auteur :** '+(field('author-info').value||'Non renseigné'),
      '- **Source / preuve :** '+(field('trace-evidence').value||'Non renseignée'),
      '- **Confiance :** '+field('confidence').value,
      '- **Mise en relation souhaitée :** '+(field('meet').checked?'Oui, me proposer une rencontre ; demander mon accord avant de transmettre mes coordonnées.':'Non demandée'),
      '', '#### Observation', field('observation').value,
      '', '#### Correction ou suite proposée', field('proposed-effect').value||'À examiner',
      '', '---', 'Préparé depuis '+form.dataset.origin+'/contribuer.html'
    ];
    field('formatted-text').value=parts.join('\n');
    if(mail) mail.href='mailto:'+form.dataset.email+'?subject='+encodeURIComponent('Contribution au Livre Vivant '+form.dataset.book)+'&body='+encodeURIComponent(field('formatted-text').value);
    field('preview-section').hidden=false;
    field('formatted-text').focus();
  });
  field('btn-copy').addEventListener('click',async ()=>{
    const text=field('formatted-text');
    try { await navigator.clipboard.writeText(text.value); field('copy-status').textContent='Brouillon copié.'; }
    catch (_) { text.focus(); text.select(); field('copy-status').textContent='Texte sélectionné : copiez-le manuellement.'; }
  });
})();
</script>
"""


def contribution(cfg, manifest, home):
    options='<option value="GENERAL">Observation générale sur le Livre</option>'
    seen={"GENERAL"}
    for group in cfg.get("groups",[]):
        options+=f'<optgroup label="{e(group["label"])}">'
        for item in group["options"]:
            value=item["value"]
            if value in seen or not re.fullmatch(r"[a-zA-Z0-9_-]+",value):
                raise ValueError("Invalid or duplicate contribution target")
            seen.add(value)
            options+=f'<option value="{e(value)}">{e(item["label"])}</option>'
        options+='</optgroup>'
    protocol=f'<p>{link("Protocole éditorial de contribution",source(cfg,cfg["contribution_source"]))}.</p>' if cfg.get("contribution_source") else ""
    issue=cfg["source_repository"]+"/issues/new"
    intro=cfg.get("contribution_intro",{})
    sections=[]
    seen_sections={"cooperation","meet","btn-email"}
    for section in intro.get("sections",[]):
        id=section["id"]
        if not re.fullmatch(r"[a-z][a-z0-9-]*",id) or id in seen_sections or id in ("contenu","preview-section","contrib-form"):
            raise ValueError("Invalid contribution section ID")
        seen_sections.add(id)
        content="".join(f"<p>{e(p)}</p>" for p in section.get("paragraphs",[]))
        if section.get("links"):
            content+="<p>"+homepage.links(section["links"])+".</p>"
        sections.append(f'<section id="{id}"><h2>{e(section["title"])}</h2>{content}</section>')
    extra="\n"+"".join(sections) if sections else ""
    title=intro.get("title","Corriger, contredire, contribuer")
    lead=intro.get("lead","Une correction, une contradiction, une source ou une proposition peut enrichir le Livre Vivant. Il n'est pas nécessaire d'approuver ses conclusions.")
    email=cfg.get("contact_email","")
    email_path=(f'<p>Sans compte GitHub : écrivez à <a href="mailto:{e(email)}">{e(email)}</a>. Indiquez le nom du Livre, votre question ou votre proposition. Vous pouvez aussi préparer votre message ci-dessous.</p>') if email else ""
    email_preview=(f'<p>Destinataire : <strong>{e(email)}</strong> · Objet : Contribution au Livre Vivant {e(home["name"])}</p><a id="btn-email" href="mailto:{e(email)}">Ouvrir votre logiciel de messagerie</a>') if email else ""
    cooperation=f'''<section id="cooperation" class="card">
<h2>Construisons ensemble la suite</h2>
<p>Ce Livre Vivant est un espace ouvert de connaissance et de coopération. Il n'est pas nécessaire de partager les convictions de ses initiateurs pour y participer.</p>
<ul><li><a href="index.html">Découvrir</a> — lire, comprendre et interroger.</li>
<li><a href="#contrib-form">Contribuer</a> — apporter une idée, une source, une expérience ou une objection.</li>
<li><a href="#contrib-form" data-contribution-kind="Rencontre">Rencontrer</a> — proposer une mise en relation autour d'une question commune.</li>
<li><a href="#contrib-form" data-contribution-kind="Coopération">Coopérer</a> — proposer une initiative ou un travail partagé.</li>
<li>Transmettre — partager l'adresse publique du Livre : <a href="{e(home["canonical_base"])}/">{e(home["canonical_base"])}/</a>.</li></ul>
<p>Une demande de rencontre n'est pas une rencontre réalisée. Les mises en relation sont volontaires ; toute transmission de coordonnées à d'autres personnes nécessite leur accord préalable.</p>
{email_path}</section>'''
    book_id=manifest["book"]["id"]
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,79}",book_id):
        raise ValueError("Invalid waitlist source identity")
    waitlist=f'''<section id="cogentia-waitlist" class="card">
<h2>Découvrir le futur pilote Cogentia Personal</h2>
<p>Vous pouvez contribuer sans compte ni inscription. Si vous souhaitez être informé de l’ouverture du pilote Cogentia Personal, rejoignez volontairement sa liste d’attente commune.</p>
<p><a href="https://services.acorsica.org/waitlist?source={e('corsica2038' if book_id=='2038' else book_id)}" rel="noreferrer">Rejoindre la file d’attente Cogentia</a></p>
<p>Ce lien ne transmet ni adresse électronique ni contenu de contribution. Il ne crée ni compte ni inscription automatique.</p>
</section>'''
    body=f'''<h1>{e(title)}</h1>
<p class="lede">{escape(lead, quote=False)}</p>{cooperation}{extra}{waitlist}
<p>Indiquez le passage, la question ou le document concerné. Les corrections documentées doivent laisser une trace de version ; une proposition n'est pas une décision adoptée.</p>
{protocol}
<form id="contrib-form" data-book="{e(home["name"])}" data-origin="{e(home["canonical_base"])}" data-email="{e(email)}">
<label for="kind">Nature de la contribution</label>
<select id="kind"><option>Correction</option><option>Contradiction</option><option>Source ou témoignage</option><option>Proposition</option><option>Question</option><option>Droit de réponse</option><option>Rencontre</option><option>Coopération</option></select>
<label for="target-case">Cible (facultative)</label>
<select id="target-case">{options}</select>
<label for="reference">Référence précise (page, chapitre, lien, citation)</label><input id="reference" type="text">
<label for="author-info">Nom / affiliation (facultatif)</label><input id="author-info" type="text">
<label for="trace-evidence">Source ou preuve (si disponible)</label><input id="trace-evidence" type="text">
<label for="confidence">Niveau de confiance</label><select id="confidence"><option>Non précisé</option><option>Certain</option><option>Probable</option><option>Hypothèse</option></select>
<label for="observation">Observation</label><textarea id="observation" rows="6" required></textarea>
<label for="proposed-effect">Correction ou suite proposée (facultatif)</label><textarea id="proposed-effect" rows="3"></textarea>
<p><input type="checkbox" id="meet"> <label for="meet">Je souhaite que l’équipe me propose une mise en relation ; demander mon accord avant de transmettre mes coordonnées.</label></p>
<button type="submit" class="action-btn">Préparer le brouillon</button>
</form>
<section id="preview-section" class="card" hidden>
<h2>Brouillon prêt à copier</h2>
<p>Aucune donnée du formulaire n'a été transmise. Vous pouvez relire, copier puis transmettre vous-même votre texte. Une issue GitHub est publique : n'y placez pas de données confidentielles.</p>
<textarea id="formatted-text" rows="10" readonly></textarea>
<button type="button" class="action-btn" id="btn-copy">Copier le brouillon</button>
<a id="btn-gh" href="{e(issue)}" target="_blank" rel="noopener noreferrer">Ouvrir une issue sur GitHub</a>
{email_preview}
<p id="copy-status" role="status"></p>
</section>
{FORM_SCRIPT}
'''
    return shell(home,"contribuer.html",title,"Préparer une correction ou contribution au Livre Vivant.",body)


def render(config_path):
    cfg,manifest,home,project=load(config_path)
    site=config_path.parent
    result={site/"mentions.html":mentions(cfg,manifest,home)}
    if manifest.get("editorial",{}).get("contributions") is True:
        result[site/"contribuer.html"]=contribution(cfg,manifest,home)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config",type=Path)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    outputs=render(args.config.resolve())
    for path,text in outputs.items():
        if args.check:
            if not path.is_file() or path.read_text(encoding="utf-8")!=text:
                raise ValueError("Outdated participation projection: "+str(path))
        else:
            path.write_text(text,encoding="utf-8")
    print("LIVING_BOOK_PARTICIPATION_"+("CHECK" if args.check else "RENDER")+"_OK")


if __name__=="__main__":
    main()
