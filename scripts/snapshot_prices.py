"""Preis-Schnappschuss aller Karten im Katalog.

Aufruf: python3 -I scripts/snapshot_prices.py <data-ordner> <ausgabe.json>

Holt für jede Karte die Cardmarket-Preise von api.tcgdex.net und schreibt
{"upd": zeit, "p": {karten_id: [trend, ab, avg30, trend_rev, ab_rev, avg30_rev, idProduct]}}.
"rev" = Reverse Holo. Fehlende Werte sind null.
"amb": Karten, deren Cardmarket-ID TCGdex mehreren Karten gibt (kein Preis, Link aus cm_links.json).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.tcgdex.net/v2/{}/cards/{}"


def r2(v):
    return round(float(v), 2) if isinstance(v, (int, float)) and v > 0 else None


def one(job):
    """Preis in der Set-Sprache; fehlt er dort (z. B. neue Promos nur auf Englisch bei TCGdex), englisch versuchen."""
    cid, lang = job
    got = fetch(cid, lang)
    if got[1] is None and lang != "en":
        got = fetch(cid, "en")
    return got


def fetch(cid, lang):
    for i in range(3):
        try:
            with urllib.request.urlopen(API.format(lang, urllib.request.quote(cid)), timeout=30) as r:
                d = json.load(r)
            cm = (d.get("pricing") or {}).get("cardmarket") or {}
            if not cm:
                return cid, None
            row = [r2(cm.get("trend")) or r2(cm.get("avg")), r2(cm.get("low")), r2(cm.get("avg30")),
                   r2(cm.get("trend-holo")), r2(cm.get("low-holo")), r2(cm.get("avg30-holo")), cm.get("idProduct")]
            return cid, row if any(row[:6]) else None
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return cid, None
            time.sleep(1 + i)
        except Exception:
            time.sleep(1 + i)
    return cid, None


def main(data_dir, out_f):
    sets = json.load(open(os.path.join(data_dir, "sets.json"), encoding="utf-8"))
    jobs = []
    for s in sets:
        for c in json.load(open(os.path.join(data_dir, "cards", s["id"] + ".json"), encoding="utf-8")):
            jobs.append((c["id"], s["lang"]))
    t0 = time.time()
    out = {}
    with ThreadPoolExecutor(16) as ex:
        for cid, row in ex.map(one, jobs):
            if row:
                out[cid] = row
    # Gleiche Cardmarket-Produkt-ID bei mehreren Karten: Zuordnung von TCGdex unsicher, Preis weglassen
    by = {}
    for cid, row in out.items():
        if row[6]:
            by.setdefault(row[6], []).append(cid)
    amb = sorted(c for v in by.values() if len(v) > 1 for c in v)
    for c in amb:
        del out[c]
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    os.makedirs(os.path.dirname(out_f) or ".", exist_ok=True)
    with open(out_f, "w", encoding="utf-8") as f:
        json.dump({"upd": stamp, "p": out, "amb": amb}, f, separators=(",", ":"))
    print(f"{len(jobs)} Karten, {len(out)} mit Preis, {len(amb)} unsicher, {time.time() - t0:.0f} s")
    if len(out) < len(jobs) * 0.5:
        sys.exit("Zu wenige Preise – TCGdex vermutlich gestört, Schnappschuss verworfen.")


if __name__ == "__main__":
    main(*sys.argv[1:3])
