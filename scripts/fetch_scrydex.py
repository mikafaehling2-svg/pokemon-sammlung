"""Kartenlisten von scrydex.com für Sets, die TCGdex und das pokemontcg-Daten-Repo nicht
vollständig haben (Promos, Trainer-Kits, McDonald's, Energien).

Aufruf: python3 -I scripts/fetch_scrydex.py
Schreibt scripts/ptcg_extra/<scrydex-id>.json im Format des pokemontcg-Daten-Repos
(number, name, images.large). Langsam und einmalig: eine Seite pro Set, 2 s Pause.
"""
import html
import json
import os
import re
import time
import urllib.request

SETS = {
    "mep": "mega-evolution-black-star-promos", "svp": "scarlet-violet-black-star-promos",
    "sve": "scarlet-violet-energies", "mee": "mega-evolution-energies",
    "mcd23": "mcdonalds-collection-2023", "mcd24": "mcdonalds-collection-2024",
    "wb1": "pok-card-creator-pack", "miscp": "miscellaneous",
    "me55c": "30th-celebration-classic-collection", "cel25c": "celebrations-classic-collection",
    "swshp": "swsh-black-star-promos",
    "tk3a": "dp-trainer-kit-manaphy", "tk3b": "dp-trainer-kit-lucario",
    "tk4a": "hgss-trainer-kit-raichu", "tk4b": "hgss-trainer-kit-gyarados",
    "tk5a": "bw-trainer-kit-zoroark", "tk5b": "bw-trainer-kit-excadrill",
    "tk6a": "xy-trainer-kit-sylveon", "tk6b": "xy-trainer-kit-noivern",
    "tk7a": "xy-trainer-kit-wigglytuff", "tk7b": "xy-trainer-kit-bisharp",
    "tk8a": "xy-trainer-kit-latios", "tk8b": "xy-trainer-kit-latias",
    "tk9a": "xy-trainer-kit-suicune", "tk9b": "xy-trainer-kit-pikachu-libre",
    "tk10a": "sm-trainer-kit-lycanroc", "tk10b": "sm-trainer-kit-alolan-raichu",
}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ptcg_extra")
ITEM = re.compile(
    r'href="/pokemon/cards/[^/"]+/([^?"]+)[^"]*"[^>]*>.*?'
    r'<span class="text-white font-bold[^"]*">([^<]+)</span>', re.S)


def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    for sid, slug in SETS.items():
        if only and sid not in only:
            continue
        cards = {}
        for pg in range(1, 10):
            url = f"https://scrydex.com/pokemon/expansions/{slug}/{sid}" + (f"?page={pg}" if pg > 1 else "")
            req = urllib.request.Request(url, headers={"User-Agent": "pokemon-sammlung-katalog"})
            page = urllib.request.urlopen(req, timeout=60).read().decode("utf-8")
            for cid, name in ITEM.findall(page):
                num = cid.split("-", 1)[1]
                cards.setdefault(cid, {
                    "id": cid, "number": num.strip(), "name": html.unescape(name.strip()),
                    "images": {"large": f"https://images.scrydex.com/pokemon/{cid}/large"},
                })
            if f"page={pg + 1}" not in page:
                break
            time.sleep(2)
        old = []
        path = os.path.join(OUT, f"{sid}.json")
        if os.path.exists(path):
            old = json.load(open(path))
        merged = {c["id"]: c for c in old}
        merged.update(cards)
        json.dump(list(merged.values()), open(path, "w"), ensure_ascii=False, separators=(",", ":"))
        print(sid, len(cards))
        time.sleep(2)


if __name__ == "__main__":
    import sys
    main(sys.argv[1:])
