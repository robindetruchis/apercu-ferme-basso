#!/usr/bin/env python3
"""Write the schema.org data (JSON-LD) in the head of every page that needs it.

    python3 tools/schema.py    # also run at the end of tools/translate.py

- home pages: the farm (LodgingBusiness)
- gîte pages: the gîte (Accommodation)
- pages with a breadcrumb: the same breadcrumb (BreadcrumbList)

Everything is read from the visible page, so the data cannot say something else.
Only the constants below are typed here; they are also shown on the Contact and gîte pages.
"""
import html
import json
import re
from pathlib import Path
from posixpath import normpath

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://www.gite-ferme-pyrenees.com/"
FARM_ID = SITE + "#ferme"
FARM = {
    "@type": "LodgingBusiness",
    "@id": FARM_ID,
    "name": "Ferme Basso",
    "url": SITE,
    "telephone": "+33677753334",
    "address": {
        "@type": "PostalAddress",
        "streetAddress": "Chemin Dedella",
        "postalCode": "66210",
        "addressLocality": "Planès",
        "addressCountry": "FR",
    },
    "geo": {"@type": "GeoCoordinates", "latitude": 42.49378, "longitude": 2.14155},
    "checkinTime": "16:00",
    "checkoutTime": "10:00",
    "availableLanguage": ["fr", "es", "ca"],
}
BLOCK = re.compile(r'<script type="application/ld\+json">.*?</script>\n?', re.S)


def text(fragment):
    """Plain text of an HTML fragment."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", fragment))).strip()


def address(path):
    """Final address of a page or file, given its path from the root."""
    return SITE + re.sub(r"(^|/)index\.html$", r"\1", path)


def attribute(tag, name):
    return html.unescape(re.search(rf'\b{name}="([^"]*)"', tag).group(1))


def description(page):
    return attribute(re.search(r'<meta\b[^>]*name="description"[^>]*>', page).group(0), "content")


def banner_photo(page, folder):
    tag = re.search(r'<section class="hero[^>]*>\s*(<img\b[^>]*>)', page).group(1)
    return address(normpath(folder + attribute(tag, "src")))


def farm(page, folder):
    gites = [{"@type": "Accommodation", "@id": gite_id(n), "name": f"Gîte {n}",
              "url": address(f"{folder}gite-{n}.html")} for n in range(1, 6)]
    return FARM | {"description": description(page), "image": banner_photo(page, folder), "containsPlace": gites}


def gite_id(number):
    return f"{SITE}gite-{number}.html#gite"


def gite(page, folder, number):
    # Figures under the introduction: people ("6 à 8"), surface ("70 m²"), bedrooms.
    figures = re.findall(r"<li><b>(.*?)</b>", re.search(r'<ul class="faits">.*?</ul>', page, re.S).group(0))
    people, surface, bedrooms = ([int(n) for n in re.findall(r"\d+", f)] for f in figures)
    return {
        "@type": "Accommodation",
        "@id": gite_id(number),
        "name": f"Gîte {number}, Ferme Basso",
        "url": address(f"{folder}gite-{number}.html"),
        "description": description(page),
        "image": banner_photo(page, folder),
        "occupancy": {"@type": "QuantitativeValue", "maxValue": people[-1]},
        "floorSize": {"@type": "QuantitativeValue", "value": surface[0], "unitCode": "MTK"},
        "numberOfBedrooms": bedrooms[0],
        "containedInPlace": {k: FARM[k] for k in ("@type", "@id", "name", "url", "telephone", "address")},
    }


def breadcrumb(nav, path, folder):
    steps = [(text(name), normpath(folder + href)) for href, name in
             re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', nav, re.S)]
    steps.append((text(re.search(r'aria-current="page">(.*?)</span>', nav, re.S).group(1)), path))
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i, "name": name, "item": address(target)}
        for i, (name, target) in enumerate(steps, 1)]}


def data(page, path):
    folder, name = path.rpartition("/")[0], path.rpartition("/")[2]
    folder += "/" if folder else ""
    found = []
    if name == "index.html":
        found.append(farm(page, folder))
    if number := re.fullmatch(r"gite-(\d)\.html", name):
        found.append(gite(page, folder, int(number.group(1))))
    if nav := re.search(r'<nav\b[^>]*class="fil"[^>]*>.*?</nav>', page, re.S):
        found.append(breadcrumb(nav.group(0), path, folder))
    return found


def main():
    count = 0
    for f in sorted([*ROOT.glob("*.html"), *ROOT.glob("??/*.html")]):
        old = f.read_text(encoding="utf8")
        page = BLOCK.sub("", old)
        found = data(page, f.relative_to(ROOT).as_posix())
        if found:
            block = json.dumps({"@context": "https://schema.org", "@graph": found}, ensure_ascii=False)
            page = page.replace("</head>", f'<script type="application/ld+json">{block}</script>\n</head>', 1)
            count += 1
        if page != old:
            f.write_text(page, encoding="utf8")
    print(f"schema.org data on {count} pages")


if __name__ == "__main__":
    main()
