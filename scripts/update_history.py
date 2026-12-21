"""Preisverlauf in Supabase fortschreiben.

Aufruf: SUPABASE_URL=… SUPABASE_SECRET_KEY=… python3 -I scripts/update_history.py <prices.json>

Schreibt für jede Karte, die in irgendeiner Sammlung oder Wunschliste steht,
den heutigen Preis in die Tabelle price_history (ein Eintrag pro Karte und Tag).
Der Secret Key umgeht die Zugriffsregeln und gehört nur in die GitHub-Secrets.
"""
import json
import os
import sys
import time
import urllib.request

URL = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/"
KEY = os.environ["SUPABASE_SECRET_KEY"]
HEAD = {"apikey": KEY, "Content-Type": "application/json"}


def req(method, path, body=None, extra=None):
    r = urllib.request.Request(URL + path, method=method, headers={**HEAD, **(extra or {})},
                               data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(r, timeout=60) as resp:
        txt = resp.read()
        return json.loads(txt) if txt else None


def card_ids(table):
    ids, start = set(), 0
    while True:
        rows = req("GET", f"{table}?select=card_id", extra={"Range": f"{start}-{start + 999}"})
        ids.update(r["card_id"] for r in rows)
        if len(rows) < 1000:
            return ids
        start += 1000


def main(prices_f):
    prices = json.load(open(prices_f, encoding="utf-8"))["p"]
    ids = card_ids("collection_items") | card_ids("wishlist_items")
    day = time.strftime("%Y-%m-%d", time.gmtime())
    rows = []
    for cid in sorted(ids):
        p = prices.get(cid)
        if not p:
            continue
        rows.append({"card_id": cid, "day": day, "trend": p[0], "low": p[1], "trend_rev": p[3], "low_rev": p[4]})
    for i in range(0, len(rows), 500):
        req("POST", "price_history?on_conflict=card_id,day", rows[i:i + 500],
            {"Prefer": "resolution=merge-duplicates,return=minimal"})
    print(f"{len(ids)} beobachtete Karten, {len(rows)} Preise für {day} geschrieben")


if __name__ == "__main__":
    main(sys.argv[1])
