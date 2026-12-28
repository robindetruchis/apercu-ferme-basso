#!/usr/bin/env python3
"""Write sitemap.xml, the list of pages to submit to Google in Search Console.

    python3 tools/sitemap.py    # also run at the end of tools/translate.py

Each page lists its versions in the other languages (hreflang), so Google shows
the right one. Left out: the search page and the old addresses that only redirect.
"""
from schema import ROOT, address

LANGS = {"fr": "", "es": "es/", "ca": "ca/", "en": "en/"}  # language: folder


def main():
    pages = [f.name for f in sorted(ROOT.glob("*.html"))
             if f.name != "recherche.html" and 'http-equiv="refresh"' not in f.read_text(encoding="utf8").lower()]
    urls = []
    for page in pages:
        versions = {lang: address(folder + page) for lang, folder in LANGS.items() if (ROOT / folder / page).exists()}
        links = "".join(f'  <xhtml:link rel="alternate" hreflang="{lang}" href="{url}"/>\n' for lang, url in versions.items())
        urls += [f"<url>\n  <loc>{url}</loc>\n{links}</url>\n" for url in versions.values()]
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + "".join(urls) + "</urlset>\n", encoding="utf8")
    print(f"sitemap.xml: {len(urls)} addresses")


if __name__ == "__main__":
    main()
