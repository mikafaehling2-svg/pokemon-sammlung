"""Varianten jeder Karte (Normal, Reverse Holo, Holo, 1. Edition) für die Master-Set-Ansicht.

Aufruf: python3 -I scripts/build_variants.py public/data
Schreibt public/data/variants.json: {karten_id: "nrhf"-Buchstaben}. Bereits bekannte Karten werden übernommen.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.tcgdex.net/v2/{}/cards/{}"
LETTERS = [("normal", "n"), ("reverse", "r"), ("holo", "h"), ("firstEdition", "f")]


def fetch(job):
    cid, lang = job
    for i in range(3):
        try:
            with urllib.request.urlopen(API.format(lang, urllib.request.quote(cid)), timeout=30) as r:
                v = json.load(r).get("variants") or {}
            return cid, "".join(ch for k, ch in LETTERS if v.get(k))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                break
            time.sleep(1 + i)
        except Exception:
            time.sleep(1 + i)
    if lang != "en":
        return fetch((cid, "en"))
    return cid, None


def main(data_dir):
    out_f = os.path.join(data_dir, "variants.json")
    old = json.load(open(out_f)) if os.path.exists(out_f) else {}
    jobs = []
    for s in json.load(open(os.path.join(data_dir, "sets.json"), encoding="utf-8")):
        for c in json.load(open(os.path.join(data_dir, "cards", s["id"] + ".json"), encoding="utf-8")):
            if c["id"] not in old:
                jobs.append((c["id"], s["lang"]))
    print(f"{len(jobs)} Karten abzufragen", flush=True)
    res = dict(old)
    with ThreadPoolExecutor(16) as ex:
        for cid, v in ex.map(fetch, jobs):
            if v:
                res[cid] = v
    json.dump(res, open(out_f, "w"), separators=(",", ":"), sort_keys=True)
    print(f"{len(res)} Karten mit Varianten")


if __name__ == "__main__":
    main(sys.argv[1])
