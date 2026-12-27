#!/usr/bin/env python3
"""Project explicit book/campaign relations; no network, registrar or side effects beyond the declared working page."""
import argparse
import html
import json
from pathlib import Path
import re

BASE = 'https://services.acorsica.org/3code'
UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\Z')
SLUG = re.compile(r'[a-z0-9][a-z0-9-]*\Z')
CATALOG = re.compile(r'projects/[a-z0-9][a-z0-9-]*/data/campaigns\.json\Z')
MARKER = '<!-- living-book:campaigns -->'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_json(path):
    def unique(pairs):
        d = {}
        for k, v in pairs:
            require(k not in d, 'Duplicate JSON key')
            d[k] = v
        return d
    return json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=unique)


def matches(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def string(value):
    return isinstance(value, str) and bool(value.strip())


def safe(root, rel):
    path = root / rel
    require(path.resolve() == path and path.is_file(), 'Missing or indirect campaign input: '+str(rel))
    return path


def render(project):
    project = project.resolve(strict=True)
    root = project.parent.parent
    require(project.parent.name == 'projects' and matches(SLUG, project.name), 'Expected projects/<book>')
    cfg = read_json(safe(project, 'projections/campaign-bindings.json'))
    require(isinstance(cfg, dict) and {'schema','book_id','catalog','surface','groups'} <= set(cfg) <= {'schema','book_id','catalog','surface','groups','presentations'}, 'Invalid campaign binding fields')
    require(cfg['schema'] == 'living-book.campaign-bindings/v1' and cfg['book_id'] == project.name, 'Invalid book identity')
    require(matches(CATALOG, cfg['catalog']), 'Invalid campaign catalog path')
    require(cfg['surface'] in ('site/campaigns.html','web/campaigns.html'), 'Invalid working surface')
    cat = read_json(safe(root, cfg['catalog']))
    require(isinstance(cat,dict) and set(cat)=={'schema','updated_at','service_base','campaigns'}, 'Invalid catalog fields')
    require(cat['schema']=='living-book.campaign-catalog/v1' and cat['service_base']==BASE, 'Invalid catalog schema or service')
    require(matches(re.compile(r'\d{4}-\d{2}-\d{2}\Z'),cat['updated_at']), 'Invalid catalog date')
    require(isinstance(cat['campaigns'],list), 'Invalid catalog campaigns')
    campaigns, ids, slugs = {}, set(), set()
    def identity(value):
        require(matches(UUID,value) and value not in ids, 'Invalid or duplicate service identity')
        ids.add(value)
    for c in cat['campaigns']:
        require(isinstance(c,dict) and set(c)=={'id','slug','title','goal','description','service_id','missions'}, 'Invalid campaign fields')
        identity(c['service_id'])
        require(matches(SLUG,c['slug']) and c['slug'] not in slugs, 'Invalid or duplicate campaign slug')
        slugs.add(c['slug'])
        require(all(string(c[k]) for k in ('id','title','goal','description')) and isinstance(c['missions'],list), 'Invalid campaign content')
        for m in c['missions']:
            require(isinstance(m,dict) and set(m)=={'id','service_id','title','description'}, 'Invalid mission fields')
            identity(m['service_id'])
            require(all(string(m[k]) for k in ('id','title','description')), 'Invalid mission content')
        campaigns[c['service_id']] = c
    require(isinstance(cfg['groups'],list) and cfg['groups'], 'No campaign groups')
    presentations = cfg.get('presentations', {})
    require(isinstance(presentations, dict), 'Invalid presentations')
    for cid, variant in presentations.items():
        require(cid in campaigns and isinstance(variant,dict) and set(variant) <= {'title','intro','missions'}, 'Invalid campaign presentation')
        require(all(string(v) for k,v in variant.items() if k != 'missions'), 'Invalid campaign presentation text')
        local = variant.get('missions', {})
        require(isinstance(local,dict), 'Invalid mission presentations')
        allowed = {m['service_id'] for m in campaigns[cid]['missions']}
        for mid, text in local.items():
            require(mid in allowed and isinstance(text,dict) and set(text) <= {'title','intro'} and all(string(v) for v in text.values()), 'Invalid mission presentation')
    groups, used, anchors = [], set(), set()
    esc=html.escape
    count=0
    for g in cfg['groups']:
        require(isinstance(g,dict) and set(g)=={'id','title','campaigns'}, 'Invalid campaign group')
        require(matches(SLUG,g['id']) and g['id'] not in anchors and g['id'] not in slugs and string(g['title']), 'Invalid group identity')
        anchors.add(g['id'])
        require(isinstance(g['campaigns'],list) and g['campaigns'], 'Empty campaign group')
        articles=[]
        for cid in g['campaigns']:
            require(matches(UUID,cid) and cid in campaigns and cid not in used, 'Unknown or duplicate campaign binding')
            used.add(cid);c=campaigns[cid];count+=len(c['missions']);url=BASE+'/campaign/'+cid
            variant=presentations.get(cid,{})
            def intro(v):
                return '<p class="editorial-context">'+esc(v['intro'])+'</p>' if 'intro' in v else ''
            def label(v, canonical):
                return esc(v.get('title',canonical))
            def canonical_label(v, canonical):
                return '<p class="muted">Intitulé commun : '+esc(canonical)+'</p>' if v.get('title',canonical)!=canonical else ''
            missions=[]
            for m in c['missions']:
                v=variant.get('missions',{}).get(m['service_id'],{})
                missions.append(f'<div class="result"><h4>{label(v,m["title"])}</h4>{canonical_label(v,m["title"])}{intro(v)}<p>{esc(m["description"])}</p><p><a class="button" href="{url}?mission_id={m["service_id"]}">Créer un exemplaire pour cette mission</a></p></div>')
            articles.append(f'<article class="card" id="{esc(c["slug"])}"><p class="muted">{esc(c["id"])}</p><h3>{label(variant,c["title"])}</h3>{canonical_label(variant,c["title"])}{intro(variant)}<p>{esc(c["goal"])}</p><p>{esc(c["description"])}</p><p><a href="{url}">Ouvrir cette campagne dans le service contributif</a></p><h4>Choisir une mission</h4>'+ '\n'.join(missions)+'</article>')
        groups.append(f'<section id="{g["id"]}"><h2>{esc(g["title"])}</h2>'+ '\n'.join(articles)+'</section>')
    require(set(presentations) <= used, 'Presentation outside selected campaigns')
    fragment=f'<p class="muted">Liaisons documentées au {esc(cat["updated_at"])} : {len(used)} campagne(s), {count} mission(s). État de participation à consulter dans le service ; aucun accomplissement présumé.</p>'+''.join(groups)
    template=safe(project,'projections/campaigns.template.html').read_text(encoding='utf-8')
    require(template.count(MARKER)==1,'Expected one campaign marker')
    dest=project/cfg['surface']
    require(dest.resolve()==dest and dest.parent.is_dir(), 'Invalid destination')
    return dest, template.replace(MARKER,fragment), len(used), count


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project',type=Path)
    parser.add_argument('--check',action='store_true')
    a=parser.parse_args();dest,expected,c,m=render(a.project)
    if a.check:
        require(dest.read_text(encoding='utf-8')==expected,'Campaign projection out of date')
    else:
        dest.write_text(expected,encoding='utf-8')
    print(f'LIVING_BOOK_CAMPAIGNS_{"CHECK" if a.check else "RENDER"}_OK {a.project.name}: {c} campaigns, {m} missions')

if __name__=='__main__':
    main()
