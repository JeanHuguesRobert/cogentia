"""Pure projection of an admitted editorial selection into a public HTML index."""
from collections import Counter
import hashlib
from html import escape
from html.parser import HTMLParser
import posixpath
import re
from urllib.parse import urlsplit


def source_anchor(path):
    if (not isinstance(path, str) or not re.fullmatch(r"[A-Za-z0-9_./-]+\.md", path)
            or any(p in ("", ".", "..") for p in path.split("/"))):
        raise ValueError("Expected normalized corpus-relative Markdown path")
    return "source-" + hashlib.sha256(path.encode("utf-8")).hexdigest()[:12]


def page_path(path):
    if (not isinstance(path, str) or not re.fullmatch(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.html", path)):
        raise ValueError("Expected site-relative HTML route: " + str(path))
    return path


class Anchors(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids = Counter()
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.ids.update(v for k, v in attrs if k == "id" and v)


def render_editorial_index(template, entries, pages, *, index_page,
                           region="CURRENT MAGAZINE", heading="Chroniques du Magazine actuel",
                           list_id="current-magazine-index"):
    """Replace only the named generated region; preserve authored surroundings.

    entries: ordered (title, site-relative route[#id]) pairs.
    pages: mapping of site-relative routes to rendered HTML strings.
    All targets must exist and each referenced fragment must be unique.
    No discovery, publication, source promotion or filesystem write here.
    """
    page_path(index_page)
    if not re.fullmatch(r"[A-Z][A-Z0-9 ]*", region) or not re.fullmatch(r"[a-z][a-z0-9-]*", list_id):
        raise ValueError("Invalid generated editorial region")
    start = "  <!-- BEGIN GENERATED " + region + " -->"
    end = "  <!-- END GENERATED " + region + " -->"
    if template.count(start) != 1 or template.count(end) != 1:
        raise ValueError("Expected one generated editorial region")
    before, _, remaining = template.partition(start)
    _, sep, after = remaining.partition(end)
    if not sep:
        raise ValueError("Invalid generated editorial region order")
    rows, seen, anchors = [], set(), {}
    for title, route in entries:
        if not isinstance(title, str) or not title.strip() or not isinstance(route, str):
            raise ValueError("Missing editorial title or route")
        target = urlsplit(route)
        path = page_path(target.path)
        if target.scheme or target.netloc or target.query or route != path + ("#" + target.fragment if target.fragment else ""):
            raise ValueError("Invalid editorial route: " + route)
        if route in seen:
            raise ValueError("Duplicate editorial target: " + route)
        seen.add(route)
        if path not in pages or not isinstance(pages[path], str) or not pages[path].strip():
            raise ValueError("Editorial target missing: " + route)
        if target.fragment:
            if path not in anchors:
                anchors[path] = Anchors(pages[path]).ids
            if anchors[path][target.fragment] != 1:
                raise ValueError("Editorial target missing or duplicated: " + route)
        href = posixpath.relpath(path, posixpath.dirname(index_page) or ".")
        if target.fragment:
            href += "#" + target.fragment
        rows.append(f'    <li><a href="{escape(href, quote=True)}">{escape(title)}</a></li>')
    block = "\n".join([start, '  <h2>' + escape(heading) + '</h2>',
                       '  <ul id="' + list_id + '">', *rows, '  </ul>', end])
    return before + block + after

def project_declared_indexes(config, selection, title_of, pages, *, resources=None):
    """Project declared surfaces from one ordered selection and verified route map.

    Paths in selection are normalized corpus-relative source identifiers.
    No duplicate article lists or implicit source discovery in configuration.
    """
    if set(config) != {"schema", "indexes"} or config["schema"] != "living-book.editorial-indexes/v1":
        raise ValueError("Invalid editorial indexes schema")
    if not isinstance(config["indexes"], list) or not config["indexes"]:
        raise ValueError("Expected declared editorial indexes")
    outputs = {}
    regions = set()
    for item in config["indexes"]:
        required = {"page", "section", "target", "region", "heading", "list_id"}
        if not isinstance(item, dict) or not required <= set(item) or set(item) - required - {"reader", "exclude_prefixes"}:
            raise ValueError("Invalid editorial index declaration")
        page = page_path(item["page"])
        section = item["section"]
        if section not in ("chapters", "magazine", "cases", "annexes"):
            raise ValueError("Invalid editorial section")
        if page not in pages or (page, item["region"]) in regions:
            raise ValueError("Missing or duplicate editorial index surface")
        regions.add((page, item["region"]))
        prefixes = item.get("exclude_prefixes", [])
        if not isinstance(prefixes, list) or any(not isinstance(x, str) or not x.endswith("/") or not re.fullmatch(r"[A-Za-z0-9_/-]+/", x) or any(v in ("", ".", "..") for v in x[:-1].split("/")) for x in prefixes):
            raise ValueError("Invalid editorial exclusion prefix")
        sources = selection.get(section, [])
        if not isinstance(sources, list) or len(sources) != len(set(sources)):
            raise ValueError("Invalid or duplicate editorial selection")
        entries = []
        target = item["target"]
        if target == "reader":
            reader = page_path(item.get("reader"))
        elif target != "resource" or "reader" in item:
            raise ValueError("Invalid editorial target mode")
        for source in sources:
            fragment = source_anchor(source)
            if any(source.startswith(prefix) for prefix in prefixes):
                continue
            if target == "reader":
                route = reader + "#" + fragment
            else:
                if not resources or source not in resources:
                    raise ValueError("No admitted resource route for " + source)
                route = resources[source]
            entries.append((title_of(source), route))
        outputs[page] = render_editorial_index(
            outputs.get(page, pages[page]), entries, pages, index_page=page,
            region=item["region"], heading=item["heading"], list_id=item["list_id"])
    return outputs
