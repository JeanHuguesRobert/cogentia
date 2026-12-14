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
