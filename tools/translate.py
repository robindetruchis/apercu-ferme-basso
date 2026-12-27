#!/usr/bin/env python3
"""Build the es/, ca/ and en/ pages from the French ones.

The French pages at the root are the only source. Edit them, then run:

    python3 tools/translate.py            # write the translated pages
    python3 tools/translate.py --missing  # list French strings without translation

Translations live in tools/translations.json, keyed by the French text:
{"French text": ["es", "ca", "en"]}. A null value keeps the French text (names).
Inline tags are kept bare in keys (<a>, <b>); their attributes come from the page.
"""
import html
import json
import re
import sys
from pathlib import Path

import schema

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["es", "ca", "en"]
PAGES = ["index", "gites", "gite-1", "gite-2", "gite-3", "gite-4", "gite-5",
         "reservation", "infos-pratiques", "hiver", "contact"]
NAMES = {"fr": "Français", "es": "Español", "ca": "Català", "en": "English"}
CHOOSE = {"fr": "Choisir la langue", "es": "Elegir idioma", "ca": "Triar la llengua", "en": "Choose language"}

# Tags that belong to a sentence; any other tag ends the current text run.
INLINE = {"a", "b", "strong", "em", "i", "small", "span", "br"}
TOKEN = re.compile(r"(<!--.*?-->|<(?:script|style|svg|iframe)\b.*?</(?:script|style|svg|iframe)>|<[^>]+>)", re.S)
ATTRS = re.compile(r'\b(alt|aria-label|placeholder|content)=(["\'])(.*?)\2', re.S)
LETTER = re.compile(r"[^\W\d_]")
MEASURE = re.compile(r"[\d\s,]+ (?:m²|m|km)(?:, [\d ]+(?:h|min)(?: \d+)?)?")  # same in every language

# Blocks dropped from translated pages: they only lead to French content.
DROP = [
    r'<a\b[^>]*class="loupe[^>]*>.*?</a>',                       # site search (French index)
    r'<section class="alt-bg" id="livre-dor">.*?</section>',     # guest book, written in French
    r'<a href="#livre-dor">.*?</a>',
    r"<section class=\"alt-bg\"><div class=\"wrap\"><h2>D'autres idées</h2>.*?</section>",
]
# The activity menu becomes two links: the translated winter page and the French index.
MENU = '<a href="hiver.html">Neige et ski</a><a href="tourisme.html">Que faire</a>'

strings = json.loads((ROOT / "tools/translations.json").read_text(encoding="utf8"))
missing = {}


def translate(text, lang, page):
    """Translate one string, keeping the spaces around it."""
    key = re.sub(r"\s+", " ", html.unescape(text)).strip()
    words = re.sub(r"<[^>]+>", "", key)
    if key not in strings and (not LETTER.search(words) or MEASURE.fullmatch(words)):
        return text
    if key.startswith("Agrandir : "):  # photo buttons: "Enlarge: <caption>"
        return f'{translate("Agrandir", lang, page)}: {translate(key[11:], lang, page)}'
    if key not in strings:
        missing.setdefault(key, page)
        return text
    value = strings[key]
    if value is None:
        return text
    lead, trail = re.match(r"\s*", text).group(), re.search(r"\s*$", text).group()
    return lead + value[LANGS.index(lang)] + trail


def tag_name(tag):
    return re.match(r"</?\s*([\w-]+)", tag).group(1).lower()


def translate_run(run, lang, page):
    """Translate a sentence made of text and inline tags."""
    run = list(run)
    head, tail = [], []
    # Peel off outer tags and blanks so that keys stay short.
    while run and (not run[0].strip() or run[0].startswith("<") and not closes_inside(run)):
        head.append(run.pop(0))
    while run and (not run[-1].strip() or run[-1].startswith("<") and not opens_inside(run)):
        tail.insert(0, run.pop())
    if not run:
        return "".join(head + tail)
    opened, bare = {}, []
    for part in run:
        if not part.startswith("<"):
            bare.append(html.escape(html.unescape(part), quote=False))
        elif part.startswith("</"):
            bare.append(f"</{tag_name(part)}>")
        else:
            opened.setdefault(tag_name(part), []).append(part)
            bare.append(f"<{tag_name(part)}>")
    out = translate("".join(bare), lang, page)
    # Give each opening tag its attributes back, in order.
    out = re.sub(r"<([a-z]+)>", lambda m: opened[m.group(1)].pop(0) if opened.get(m.group(1)) else m.group(0), out)
    return "".join(head) + out + "".join(tail)


def last_mark(run):
    """Last non-blank part of the run."""
    return next((p for p in reversed(run) if p.strip()), "")


def closes_inside(run):
    """True when the first tag is closed before the last words of the run."""
    if run[0].startswith("</") or tag_name(run[0]) == "br":
        return False
    depth = 0
    for i, part in enumerate(run):
        if part.startswith("<") and tag_name(part) == tag_name(run[0]):
            depth += -1 if part.startswith("</") else 1
            if depth == 0:
                return any(p.strip() and not p.startswith("<") for p in run[i + 1:])
    return False


def opens_inside(run):
    """True when the last tag closes one opened after the start of the run."""
    if not run[-1].startswith("</"):
        return False
    depth = 0
    for i in range(len(run) - 1, -1, -1):
        part = run[i]
        if part.startswith("<") and tag_name(part) == tag_name(run[-1]):
            depth += 1 if part.startswith("</") else -1
            if depth == 0:
                return True
    return False


def translate_body(source, lang, page):
    out, run = [], []

    def flush():
        if run:
            out.append(translate_run(run, lang, page))
            run.clear()

    for part in TOKEN.split(source):
        if not part:
            continue
        is_tag = part.startswith("<")
        if is_tag and (part.startswith("<!") or tag_name(part) not in INLINE):
            flush()
            out.append(part)
            continue
        # "</b><span>": elements side by side are separate texts, not one sentence.
        if is_tag and not part.startswith("</") and last_mark(run).startswith("</"):
            flush()
        run.append(part)
    flush()
    return "".join(out)


def translate_attrs(source, lang, page):
    def tag(m):
        t = m.group(0)
        if t.startswith("<meta") and not re.search(r'(name="description"|property="og:(title|description)")', t):
            return t
        return ATTRS.sub(lambda a: f'{a[1]}="{html.escape(html.unescape(translate(a[3], lang, page)))}"', t)
    return re.sub(r"<[a-zA-Z][^>]*>", tag, source)


def link(m):
    """Keep links inside the language; send the others to the French page."""
    page, rest = m.group(1), m.group(2)
    if page in PAGES:
        return m.group(0)
    return f'href="../{page}.html{rest}" hreflang="fr"'


def switcher(lang, page):
    """Language menu, right after the booking button."""
    up = "" if lang == "fr" else "../"
    target = page if page in PAGES else "index"
    items = []
    for code, name in NAMES.items():
        href = f"{up}{page if code == lang else target}.html" if code == "fr" else f"{up}{code}/{target}.html"
        current = ' aria-current="true"' if code == lang else ""
        items.append(f'<a href="{href}" lang="{code}" hreflang="{code}"{current}>'
                     f'<img src="{up}assets/drapeaux/{code}.svg" alt="" width="24" height="16">{name}</a>')
    return (f'<div class="deroulant langues"><button type="button" class="deroulant-btn" aria-expanded="false" '
            f'aria-controls="menu-langues" aria-label="{CHOOSE[lang]}">'
            f'<img src="{up}assets/drapeaux/{lang}.svg" alt="" width="24" height="16">'
            f'<svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" '
            f'stroke="currentColor" stroke-width="1.6" fill="none"/></svg></button>'
            f'<div class="sous-menu" id="menu-langues">{"".join(items)}</div></div>')


SWITCHER = re.compile(r'<div class="deroulant langues">.*?</div></div>', re.S)


def build(page, lang):
    s = (ROOT / f"{page}.html").read_text(encoding="utf8")
    s = SWITCHER.sub("<!--langues-->", s)
    for pattern in DROP:
        s = re.sub(pattern, "", s, flags=re.S)
    menu = MENU.replace(f'"{page}.html"', f'"{page}.html" aria-current="page"')
    s = re.sub(r'<div class="deroulant">.*?</div></div>', menu, s, count=1, flags=re.S)
    s = s.replace('<html lang="fr">', f'<html lang="{lang}">')
    s = translate_attrs(translate_body(s, lang, page), lang, page)
    s = re.sub(r'(?<=[\s"])assets/', "../assets/", s)
    s = re.sub(r'(action|data-envoi)="envoi\.php"', r'\1="../envoi.php"', s)
    s = re.sub(r'href="([a-z0-9-]+)\.html([^"]*)"', link, s)
    s = s.replace('<script src="../assets/site.js">', '<script src="../assets/i18n.js"></script>\n<script src="../assets/site.js">')
    return s.replace("<!--langues-->", switcher(lang, page))


def main():
    # Refresh the language menu of the French pages.
    for f in sorted(ROOT.glob("*.html")):
        s = f.read_text(encoding="utf8")
        new = SWITCHER.sub(lambda _: switcher("fr", f.stem), s)
        if new != s and "--missing" not in sys.argv:
            f.write_text(new, encoding="utf8")
    pages = {(lang, page): build(page, lang) for lang in LANGS for page in PAGES}
    if missing:
        print(json.dumps(missing, ensure_ascii=False, indent=1))
        sys.exit(f"{len(missing)} strings without translation: nothing written")
    if "--missing" not in sys.argv:
        for (lang, page), s in pages.items():
            (ROOT / lang).mkdir(exist_ok=True)
            (ROOT / lang / f"{page}.html").write_text(s, encoding="utf8")
        print(f"{len(pages)} pages written")
        schema.main()


if __name__ == "__main__":
    main()
