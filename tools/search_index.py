#!/usr/bin/env python3
"""Write es/, ca/ and en/ recherche-index.js, the search data of the translated pages.

    python3 tools/search_index.py    # also run at the end of tools/translate.py

Each French search card (assets/recherche-index.js) gets its texts from tools/translations.json
and its words from the translated page. tools/search_words.json holds, for each language, what
assets/recherche.js reads instead of its French lists (common words, synonyms, word endings, phrases)
and the translation of the main French keywords of the cards ("pluie": rainy day, "enfant"...).
"""
import json
import re
import unicodedata
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["es", "ca", "en"]
VOID = {"img", "br", "input", "meta", "link", "hr", "source", "wbr"}


class Sections(HTMLParser):
    """Text of every element that has an id."""

    def __init__(self, page):
        super().__init__()
        self.open, self.text = [], {}
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        if tag not in VOID:
            self.open.append((tag, dict(attrs).get("id")))

    def handle_endtag(self, tag):
        if tag in (name for name, _ in self.open):
            while self.open.pop()[0] != tag:
                pass

    def handle_data(self, data):
        if not any(tag in ("script", "style") for tag, _ in self.open):
            for _, name in self.open:
                if name:
                    self.text[name] = self.text.get(name, "") + " " + data


def words(text, empty):
    """Distinct words of a text, without accents and common words."""
    plain = unicodedata.normalize("NFD", text.lower()).encode("ascii", "ignore").decode()
    return " ".join(dict.fromkeys(w for w in re.findall(r"[a-z]{2,}", plain) if w not in empty))


def main():
    source = (ROOT / "assets/recherche-index.js").read_text(encoding="utf8")
    cards = json.loads(source.removeprefix("window.RECHERCHE=").strip().rstrip(";"))
    strings = json.loads((ROOT / "tools/translations.json").read_text(encoding="utf8"))
    vocabulary = json.loads((ROOT / "tools/search_words.json").read_text(encoding="utf8"))
    for n, lang in enumerate(LANGS):
        empty, pages, found = set(vocabulary[lang]["empty"].split()), {}, []
        for card in cards:
            name, _, anchor = card["u"].partition("#")
            if name not in pages:
                pages[name] = Sections((ROOT / lang / name).read_text(encoding="utf8")).text
            new = card | {"k": " ".join(k for fr, k in vocabulary[lang]["keywords"].items() if re.search(rf"\b{fr}\b", card["k"]))}
            for part in ("t", "d", "c", "i"):  # title, description, category, distance
                if part in card and strings.get(card[part]):
                    new[part] = strings[card[part]][n]
            if card["x"]:  # answers about the stay have no text of their own
                new["x"] = words(pages[name][anchor or "contenu"], empty)
            found.append(new)
        data = f"window.RECHERCHE={json.dumps(found, ensure_ascii=False, separators=(',', ':'))};\n"
        data += f"window.RECHERCHE_MOTS={json.dumps({k: v for k, v in vocabulary[lang].items() if k != "keywords"}, ensure_ascii=False)};\n"
        (ROOT / lang / "recherche-index.js").write_text(data, encoding="utf8")
    print(f"search index: {len(cards)} cards in {len(LANGS)} languages")


if __name__ == "__main__":
    main()
