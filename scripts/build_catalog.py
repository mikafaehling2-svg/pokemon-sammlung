"""Kartenkatalog für die App bauen.

Aufruf: python3 -I scripts/build_catalog.py public/data && python3 -I scripts/verify_images.py public/data
(vorher bei Bedarf: python3 -I scripts/fetch_scrydex.py für Promos, Trainer-Kits usw.)

Quellen:
  - TCGdex (api.tcgdex.net): alle Sets und Karten, deutsch wo vorhanden, sonst englisch.
  - Pokémon TCG Data (github.com/PokemonTCG/pokemon-tcg-data): Hi-Res-Bilder als
    Lückenfüller für Karten, die bei TCGdex in keiner Sprache ein Bild haben.

Bildreihenfolge je Karte: TCGdex deutsch -> TCGdex englisch -> pokemontcg.io.
Ausgabe:
  sets.json            Liste aller Sets, neueste zuerst
  cards/<set>.json     Karten eines Sets
  search.json          kompakter Suchindex über alle Karten
  report.json          Zahlen zur Bildabdeckung
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

TCGDEX = "https://api.tcgdex.net/v2/"
PTCG = "https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/"


# Einzelne Karten, die in keiner Liste stehen: Bild direkt angeben (geprüft am 21.12.2026)
EXTRA_IMAGES = {
    # Yellow A Alternate: Turnier-Alternativen mit gelbem „A“ aus verschiedenen XY-Sets
    "xya-24a": "https://images.scrydex.com/pokemon/xy4-24a/large",
    "xya-28a": "https://images.scrydex.com/pokemon/g1-28a/large",
    "xya-54a": "https://images.scrydex.com/pokemon/xy10-54a/large",
    "xya-55a": "https://images.scrydex.com/pokemon/xy3-55a/large",
    "xya-92a": "https://images.scrydex.com/pokemon/xy6-92a/large",
    "xya-107a": "https://images.scrydex.com/pokemon/xy9-107a/large",
}


# TCGdex-Set -> pokemontcg.io-Sets, wo Datum und Name nicht passen
MANUAL = {
    "2016xy": ["mcd16"], "2017sm": ["mcd17"], "2018sm": ["mcd18"], "2019sm": ["mcd19"],
    "2021swsh": ["mcd21"], "2022swsh": ["mcd22"], "hgssp": ["hsp"], "bwp": ["bwp"],
    "cel25cc": ["cel25c"], "exu": ["ex10"], "tk-ex-latia": ["tk1a"], "tk-ex-latio": ["tk1b"],
    "tk-ex-p": ["tk2a"], "tk-ex-m": ["tk2b"],
    "svp": ["svp"], "sve": ["sve"], "30th-c": ["me55c"],
    # Sets aus scripts/ptcg_extra (von scrydex.com, siehe fetch_scrydex.py):
    "mep": ["mep"], "mee": ["mee"], "2023sv": ["mcd23"], "2024sv": ["mcd24"], "ex5.5": ["wb1"],
    "swshp": ["swshp"], "tk-dp-m": ["tk3a"], "tk-dp-l": ["tk3b"],
    "tk-hs-r": ["tk4a"], "tk-hs-g": ["tk4b"], "tk-bw-z": ["tk5a"], "tk-bw-e": ["tk5b"],
    "tk-xy-sy": ["tk6a"], "tk-xy-n": ["tk6b"], "tk-xy-w": ["tk7a"], "tk-xy-b": ["tk7b"],
    "tk-xy-latio": ["tk8a"], "tk-xy-latia": ["tk8b"], "tk-xy-su": ["tk9a"], "tk-xy-p": ["tk9b"],
    "tk-sm-l": ["tk10a"], "tk-sm-r": ["tk10b"], "miscp": ["miscp"],
    # Kein passendes Set (gleiches Datum, aber andere Karten):
    "xya": [],
}


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(2 + i * 2)
        except Exception:
            time.sleep(2 + i * 2)
    return None


CHECK_CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bildpruefung.json")


def head_ok(path):
    """Gibt es die Bilddatei wirklich? TCGdex nennt manchmal Bilder, die fehlen."""
    url = f"https://assets.tcgdex.net/{path}/low.webp"
    for i in range(3):
        try:
            req = urllib.request.Request(url, method="HEAD")
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status == 200
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
            time.sleep(1 + i)
        except Exception:
            time.sleep(1 + i)
    return True  # im Zweifel behalten


def check_images(paths):
    """Prüft alle TCGdex-Bildpfade. Vorhandene merkt sich der Cache, fehlende werden jedes Mal neu geprüft."""
    cache = {}
    if os.path.exists(CHECK_CACHE):
        cache = json.load(open(CHECK_CACHE))
    todo = [p for p in paths if not cache.get(p)]
    with ThreadPoolExecutor(16) as ex:
        for p, ok in zip(todo, ex.map(head_ok, todo)):
            cache[p] = ok
    json.dump(cache, open(CHECK_CACHE, "w"), separators=(",", ":"), sort_keys=True)
    print(f"Bilder geprüft: {len(todo)} neu, {sum(1 for p in paths if not cache[p])} fehlen bei TCGdex")
    return cache


def tset(job):
    lang, sid = job
    return lang, sid, get(f"{TCGDEX}{lang}/sets/{sid}")


def norm_num(s):
    s = str(s).strip().upper()
    m = re.match(r"^([A-Z\-]*?)0*(\d+)([A-Z]*)$", s)
    return f"{m.group(1)}{m.group(2)}{m.group(3)}" if m else s


def norm_name(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower()).removeprefix("basic")


def main(out):
    os.makedirs(os.path.join(out, "cards"), exist_ok=True)

    de_ids = {s["id"] for s in get(TCGDEX + "de/sets") or []}
    en_ids = [s["id"] for s in get(TCGDEX + "en/sets") or []]
    all_ids = sorted(set(en_ids) | de_ids)
    jobs = [(l, s) for s in all_ids for l in ("de", "en")]
    with ThreadPoolExecutor(10) as ex:
        res = list(ex.map(tset, jobs))
    data = {}
    for lang, sid, d in res:
        if d and d.get("cards"):
            data.setdefault(sid, {})[lang] = d

    paths = sorted({c["image"].split("assets.tcgdex.net/", 1)[1]
                    for langs in data.values() for d in langs.values()
                    for c in d["cards"] if c.get("image")})
    exists = check_images(paths)

    def has_img(c):
        return bool(c and c.get("image") and exists.get(c["image"].split("assets.tcgdex.net/", 1)[1], True))

    # Pokémon TCG Data als Bild-Lückenfüller
    psets = get(PTCG + "sets/en.json") or []
    by_date = {}
    for p in psets:
        by_date.setdefault(p.get("releaseDate", "").replace("/", "-"), []).append(p)
    pcards_cache = {}
    plists = {}

    def pcards(pid):
        if pid not in pcards_cache:
            cards = get(f"{PTCG}cards/en/{pid}.json") or []
            # Ergänzung aus der pokemontcg.io-API (dort teils mehr Karten als im Daten-Repo)
            extra = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ptcg_extra", f"{pid}.json")
            if os.path.exists(extra):
                cards = cards + json.load(open(extra))
            pcards_cache[pid] = {}
            plists[pid] = list({c.get("id") or c["number"]: c for c in cards}.values())
            for c in cards:
                pcards_cache[pid].setdefault(norm_num(c["number"]), c)
        return pcards_cache[pid]

    pby_id = {p["id"]: p for p in psets}

    def match_psets(sid, en_set):
        """Passende pokemontcg.io-Sets: feste Zuordnung, sonst gleiches Datum oder gleicher Name."""
        if sid in MANUAL:
            return [pby_id.get(i, {"id": i}) for i in MANUAL[sid]]
        date = en_set.get("releaseDate", "")
        name = norm_name(en_set.get("name"))
        cands = by_date.get(date, [])
        good = [p for p in cands if norm_name(p["name"]) == name or name in norm_name(p["name"]) or norm_name(p["name"]) in name]
        # Nur bei passendem Namen: ein anderes Set vom selben Tag hätte falsche Bilder.
        return good or [p for p in psets if norm_name(p["name"]) == name]

    def set_images(sid, base, en):
        """Logo und Symbol: TCGdex deutsch -> TCGdex englisch -> pokemontcg.io (volle URL)."""
        out = {}
        for key in ("logo", "symbol"):
            for src in (base, en):
                if src and src.get(key):
                    out[key] = src[key].split("assets.tcgdex.net/", 1)[1]
                    break
            else:
                for p in match_psets(sid, en or base)[:1]:
                    url = (p.get("images") or {}).get(key)
                    if key == "logo":
                        # eigenes Logo des Sets (auch für Galerien, Promos, Trainer-Kits)
                        url = f"https://images.scrydex.com/pokemon/{p['id']}-logo/logo"
                    if url:
                        out[key] = url
        # Zweite Quelle, falls die TCGdex-Datei fehlt (z. B. xy3, hgss3, basep)
        if out.get("logo") and not out["logo"].startswith("http"):
            for p in match_psets(sid, en or base)[:1]:
                url = (p.get("images") or {}).get("logo")
                if url:
                    out["logoAlt"] = url
        if not out.get("logo"):
            # Kein eigenes Logo: Logo der Serie (z. B. XY für Yellow A Alternate)
            ser_id = ((base or {}).get("serie") or {}).get("id")
            if ser_id:
                if ser_id not in serie_logos:
                    serie_logos[ser_id] = (get(f"{TCGDEX}en/series/{ser_id}") or {}).get("logo")
                if serie_logos[ser_id]:
                    out["logo"] = serie_logos[ser_id].split("assets.tcgdex.net/", 1)[1]
        return out

    serie_logos = {}
    sets, search = [], []
    stats = {"karten": 0, "de": 0, "en": 0, "ptcg": 0, "ohne": 0}
    missing = []
    for sid, langs in data.items():
        base = langs.get("de") or langs["en"]
        en = langs.get("en")
        ser = (base.get("serie") or {})
        if ser.get("id") == "tcgp":
            continue
        en_cards = {c["localId"]: c for c in (en or {}).get("cards", [])}
        de_cards = {c["localId"]: c for c in (langs.get("de") or {}).get("cards", [])}
        order = list(de_cards) + [k for k in en_cards if k not in de_cards]
        pc = None
        cards = []
        for lid in order:
            d, e = de_cards.get(lid), en_cards.get(lid)
            name = (d or e)["name"]
            img = None
            if has_img(d):
                img = "t:" + d["image"].split("assets.tcgdex.net/", 1)[1]
                stats["de"] += 1
            elif has_img(e):
                img = "t:" + e["image"].split("assets.tcgdex.net/", 1)[1]
                stats["en"] += 1
            elif f"{sid}-{lid}" in EXTRA_IMAGES:
                img = "u:" + EXTRA_IMAGES[f"{sid}-{lid}"]
                stats["ptcg"] += 1
            else:
                if pc is None:
                    pc = {}
                    pnames = {}
                    for p in match_psets(sid, en or base):
                        for k, v in pcards(p["id"]).items():
                            pc.setdefault(k, v)
                        for v in plists.get(p["id"], []):
                            pnames.setdefault(norm_name(v["name"]), []).append(v)
                ename = norm_name((e or d)["name"])
                hit = pc.get(norm_num(urllib.parse.unquote(lid)))
                if hit and e and norm_name(hit["name"]) != ename:
                    # Gleiche Nummer, anderer Name: andere Karte. Lieber kein Bild als ein falsches.
                    hit = pnames[ename][0] if len(pnames.get(ename, [])) == 1 else None
                if not hit and len(pnames.get(ename, [])) == 1:
                    hit = pnames[ename][0]
                if not hit and len(pnames.get(ename, [])) > 1:
                    # Gleicher Name mehrfach (z. B. LEGENDE-Hälften): in Nummernreihenfolge zuordnen,
                    # aber nur, wenn das Set genauso viele Karten mit diesem Namen hat.
                    same = [k for k in order if norm_name(((en_cards.get(k) or de_cards.get(k)) or {}).get("name")) == ename]
                    cands = sorted(pnames[ename], key=lambda v: (len(v["number"]), v["number"]))
                    if len(same) == len(cands):
                        hit = cands[same.index(lid)]
                if not hit and ename:
                    # z. B. "Palkia" -> "Palkia LV.X": nur wenn genau eine Karte passt
                    near = [v for k, vs in pnames.items() if k.startswith(ename) for v in vs]
                    if len(near) == 1:
                        hit = near[0]
                if hit and hit.get("images", {}).get("large"):
                    img = "u:" + hit["images"]["large"]
                    stats["ptcg"] += 1
                else:
                    stats["ohne"] += 1
                    missing.append(f"{sid}-{lid} {name}")
            card = {"id": f"{sid}-{lid}", "n": lid, "name": name}
            if d and e and e["name"] != d["name"]:
                card["en"] = e["name"]
            if img:
                card["img"] = img
            cards.append(card)
            search.append([card["id"], name, lid] + ([card["en"]] if "en" in card else []))
        stats["karten"] += len(cards)
        cc = base.get("cardCount") or {}
        sets.append({
            "id": sid,
            "name": base["name"],
            "enName": (en or {}).get("name", base["name"]),
            "abbr": (base.get("abbreviation") or {}).get("official", ""),
            "serie": ser.get("id", ""),
            "serieName": ser.get("name", ""),
            "date": base.get("releaseDate", ""),
            "official": cc.get("official", 0),
            "total": len(cards),
            "lang": "de" if "de" in langs else "en",
            **set_images(sid, base, en),
        })
        with open(os.path.join(out, "cards", sid + ".json"), "w", encoding="utf-8") as f:
            json.dump(cards, f, ensure_ascii=False, separators=(",", ":"))

    sets.sort(key=lambda s: (s["date"], s["id"]), reverse=True)
    with open(os.path.join(out, "sets.json"), "w", encoding="utf-8") as f:
        json.dump(sets, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out, "search.json"), "w", encoding="utf-8") as f:
        json.dump(search, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out, "report.json"), "w", encoding="utf-8") as f:
        json.dump({"stand": time.strftime("%Y-%m-%d"), "sets": len(sets), **stats, "fehlend": missing}, f, ensure_ascii=False, indent=1)
    print(len(sets), "Sets", stats)


if __name__ == "__main__":
    main(sys.argv[1])
