"""Cardmarket-Links für Karten, bei denen TCGdex dieselbe Cardmarket-Produkt-ID mehreren Karten zuordnet.

Aufruf: python3 -I scripts/fix_cardmarket.py <data-ordner> <prices.json>

TCGdex verknüpft manchmal zwei verschiedene Karten (z. B. Ampharos HS 14 und HS 105) mit
derselben Cardmarket-Seite. Dann stimmen Preis und Link für mindestens eine davon nicht.
Diese Karten bekommen in der App keinen Preis. Den richtigen Link holen wir über die
Weiterleitung von pokemontcg.io (prices.pokemontcg.io/cardmarket/<id>) und speichern ihn in
<data-ordner>/cm_links.json als {karten_id: cardmarket_url}. Bereits gefundene Links bleiben erhalten.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

# TCGdex-Set -> pokemontcg.io-Set, wo die IDs abweichen
SET_MAP = {"cel25cc": "cel25c", "hgssp": "hsp", "2021swsh": "mcd21", "2022swsh": "mcd22", "2016xy": "mcd16",
           "2017sm": "mcd17", "2018sm": "mcd18", "2019sm": "mcd19", "2023sv": "mcd23", "2024sv": "mcd24", "30th-c": "me55c"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


opener = urllib.request.build_opener(NoRedirect)
opener.addheaders = [("User-Agent", "Mozilla/5.0 (compatible; sammel-app)")]


def ptcg_ids(cid):
    sid, num = cid.rsplit("-", 1)
    if sid in SET_MAP:
        p = SET_MAP[sid]
    else:
        m = re.match(r"^([a-z]+)0*(\d+)(\.5)?([a-z]*)$", sid)
        p = (m.group(1) + m.group(2) + ("pt5" if m.group(3) else "") + m.group(4)) if m else sid
    n = num.lstrip("0") or "0"
    return [f"{p}-{n}", f"{p}-{num}"] if n != num else [f"{p}-{n}"]


def slug(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def find(job):
    cid, en = job
    for pid in ptcg_ids(cid):
        for i in range(2):
            try:
                opener.open(f"https://prices.pokemontcg.io/cardmarket/{pid}", timeout=10)
                break
            except urllib.error.HTTPError as e:
                loc = e.headers.get("Location") or ""
                if e.code in (301, 302) and "/Singles/" in loc:
                    # Name muss im Cardmarket-Pfad vorkommen, sonst lieber keinen Link
                    last = loc.split("?")[0].rstrip("/").rsplit("/", 1)[-1]
                    if slug(en.split(" ")[0]) in slug(last):
                        return cid, loc.split("?")[0].replace("cardmarket.com/en/", "www.cardmarket.com/de/") + "?minCondition=2"
                    return cid, None
                if e.code == 404:
                    break
                time.sleep(1 + i)
            except Exception:
                time.sleep(1 + i)
    return cid, None


def ambiguous(prices):
    by = defaultdict(list)
    for cid, row in prices.items():
        if row and row[6]:
            by[row[6]].append(cid)
    return sorted(c for v in by.values() if len(v) > 1 for c in v)


def main(data_dir, prices_f):
    data = json.load(open(prices_f))
    prices = data["p"]
    names = {}
    for f in os.listdir(os.path.join(data_dir, "cards")):
        for c in json.load(open(os.path.join(data_dir, "cards", f), encoding="utf-8")):
            names[c["id"]] = c.get("en") or c["name"]
    out_f = os.path.join(data_dir, "cm_links.json")
    links = json.load(open(out_f)) if os.path.exists(out_f) else {}
    amb = data.get("amb") or ambiguous(prices)
    todo = [(c, names.get(c, "")) for c in amb if c not in links]
    limit = int(os.environ.get("LIMIT", "0")) or len(todo)
    todo = todo[:limit]
    done = 0
    with ThreadPoolExecutor(16) as ex:
        for cid, url in ex.map(find, todo):
            done += 1
            if url:
                links[cid] = url
            if done % 100 == 0:
                json.dump(dict(sorted(links.items())), open(out_f, "w"), indent=0, ensure_ascii=False)
                print(done, len(links), flush=True)
    json.dump(dict(sorted(links.items())), open(out_f, "w"), indent=0, ensure_ascii=False)
    print(f"{len(todo)} geprüft, {len(links)} Links gespeichert")


if __name__ == "__main__":
    main(*sys.argv[1:3])
