"""Prüft alle Ersatzbilder (u:...) im Katalog und repariert defekte Links.

Aufruf nach build_catalog.py: python3 -I scripts/verify_images.py public/data
- pokemontcg.io-Bild fehlt -> gleiche Karte bei images.scrydex.com versuchen
- auch das fehlt -> Bild entfernen (die App zeigt dann „Noch kein Bild“)
Geprüfte URLs merkt sich scripts/bildpruefung_url.json.
"""
import glob
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bildpruefung_url.json")
UA = {"User-Agent": "pokemon-sammlung-katalog"}
PLACEHOLDER_SIZES = {"275368", "12781"}  # Kartenrückseite, leeres Logo


def ok(url):
    for t in range(6):
        try:
            req = urllib.request.Request(url, method="HEAD", headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                # scrydex liefert für unbekannte Karten eine Kartenrückseite (immer gleich groß)
                if "scrydex" in url and r.headers.get("Content-Length") in PLACEHOLDER_SIZES:
                    return False
                return r.status == 200
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
            time.sleep(3 * (t + 1))  # 403/429: zu schnell, kurz warten
        except Exception:
            time.sleep(3)
    return True  # im Zweifel behalten


def scrydex_alt(url):
    m = re.match(r"https://images\.pokemontcg\.io/([^/]+)/([^_/]+)_hires\.png$", url)
    return f"https://images.scrydex.com/pokemon/{m.group(1)}-{m.group(2)}/large" if m else None


def main(out):
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}

    def check(urls):
        todo = sorted({u for u in urls if not cache.get(u)})
        with ThreadPoolExecutor(3) as ex:
            for u, r in zip(todo, ex.map(ok, todo)):
                cache[u] = r
        json.dump(cache, open(CACHE, "w"), separators=(",", ":"), sort_keys=True)

    files = sorted(glob.glob(os.path.join(out, "cards", "*.json")))
    data = {f: json.load(open(f)) for f in files}
    urls = [c["img"][2:] for cs in data.values() for c in cs if c.get("img", "").startswith("u:")]
    check(urls)
    alts = [scrydex_alt(u) for u in urls if not cache[u]]
    check([a for a in alts if a])

    fixed = removed = 0
    for f, cs in data.items():
        changed = False
        for c in cs:
            img = c.get("img", "")
            if img.startswith("u:") and not cache[img[2:]]:
                alt = scrydex_alt(img[2:])
                if alt and cache.get(alt):
                    c["img"] = "u:" + alt
                    fixed += 1
                else:
                    del c["img"]
                    removed += 1
                changed = True
        if changed:
            json.dump(cs, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    # Set-Logos mit voller URL prüfen
    sp = os.path.join(out, "sets.json")
    sets = json.load(open(sp))
    logos = [x["logo"] for x in sets if x.get("logo", "").startswith("http")] + [x["logoAlt"] for x in sets if x.get("logoAlt")]
    check(logos)
    bad_logos = 0
    for x in sets:
        for k in ("logo", "logoAlt"):
            if x.get(k, "").startswith("http") and not cache[x[k]]:
                del x[k]
                bad_logos += 1
    json.dump(sets, open(sp, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(logos)} Logos geprüft, {bad_logos} entfernt")
    print(f"{len(urls)} Ersatzbilder geprüft: {fixed} repariert, {removed} entfernt")


if __name__ == "__main__":
    main(sys.argv[1])
