"""Bild-Fingerabdrücke aller Katalogkarten für den Kamera-Scan.

Für jede Karte mit Bild wird ein kleiner Vektor berechnet (Farbraster des Bildbereichs + Helligkeitsraster
der ganzen Karte, normiert). Der Browser rechnet für das Kamerabild denselben Vektor (src/lib/fingerprint.ts)
und sucht die ähnlichste Karte. Ergebnis: public/data/fp.bin (int8) und public/data/fp.json (Karten-IDs).

Aufruf: python3 -I scripts/build_fingerprints.py public/data [bildordner]
Nur neue Karten werden geladen und berechnet; vorhandene Fingerabdrücke bleiben.
"""
import glob
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

VERSION = 1
W, H = 63, 88  # Karte in Millimetern
SCALE = 400  # float -> int8


def blocks(a, x0, x1, y0, y1, gx, gy):
    sub = a[y0:y1, x0:x1]
    hh, ww = sub.shape[:2]
    out = np.zeros((gy, gx, sub.shape[2]), np.float32)
    for j in range(gy):
        for i in range(gx):
            out[j, i] = sub[j * hh // gy:(j + 1) * hh // gy, i * ww // gx:(i + 1) * ww // gx].reshape(-1, sub.shape[2]).mean(0)
    return out


def zn(v):
    v = v - v.mean()
    return v / (v.std() + 1e-6)


def desc(im):
    """Muss genau zu fingerprint.ts passen."""
    a = np.asarray(im.convert('RGB').resize((W * 4, H * 4), Image.BILINEAR), dtype=np.float32)
    a = a.reshape(H, 4, W, 4, 3).mean((1, 3))  # 4x4-Mittel wie im Browser
    art = blocks(a, 5, 58, 9, 46, 12, 8)
    art = np.concatenate([zn(art[..., c].ravel()) for c in range(3)])
    full = zn(blocks(a.mean(2, keepdims=True), 0, W, 0, H, 6, 8).ravel())
    v = np.concatenate([art, full * 0.7])
    return v / np.linalg.norm(v)


def url_of(img):
    if img.startswith('t:'):
        return f'https://assets.tcgdex.net/{img[2:]}/low.webp'
    return img[2:].replace('_hires.png', '.png')


def fetch(job):
    cid, url, path = job
    if os.path.exists(path):
        return True
    for a in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'pokemon-sammlung-katalog'})
            data = urllib.request.urlopen(req, timeout=30).read()
            with open(path, 'wb') as f:
                f.write(data)
            return True
        except Exception:
            time.sleep(2 * (a + 1))
    print('Bild fehlt:', cid, url, flush=True)
    return False


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'public/data'
    cache = sys.argv[2] if len(sys.argv) > 2 else '/tmp/fpimg'
    os.makedirs(cache, exist_ok=True)
    cards = []
    for f in sorted(glob.glob(os.path.join(out, 'cards', '*.json'))):
        d = json.load(open(f))
        for c in d if isinstance(d, list) else d['cards']:
            if c.get('img'):
                cards.append((c['id'], c['img']))

    old = {}
    meta_path, bin_path = os.path.join(out, 'fp.json'), os.path.join(out, 'fp.bin')
    if os.path.exists(meta_path) and os.path.exists(bin_path):
        meta = json.load(open(meta_path))
        if meta.get('v') == VERSION:
            arr = np.fromfile(bin_path, np.int8).reshape(len(meta['ids']), meta['dims'])
            old = {i: (img, arr[k]) for k, (i, img) in enumerate(zip(meta['ids'], meta['imgs']))}

    todo = [(cid, img) for cid, img in cards if cid not in old or old[cid][0] != img]
    print(f'{len(cards)} Karten mit Bild, {len(todo)} neu zu berechnen', flush=True)
    jobs = [(cid, url_of(img), os.path.join(cache, cid.replace('/', '_'))) for cid, img in todo]
    with ThreadPoolExecutor(12) as ex:
        list(ex.map(fetch, [j for j in jobs if 'tcgdex' in j[1]]))
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(fetch, [j for j in jobs if 'tcgdex' not in j[1]]))

    new = {}
    for cid, url, path in jobs:
        try:
            v = desc(Image.open(path))
        except Exception as e:
            print('Kein Fingerabdruck:', cid, e, flush=True)
            continue
        new[cid] = np.clip(np.round(v * SCALE), -127, 127).astype(np.int8)

    ids, imgs, rows = [], [], []
    for cid, img in cards:
        v = new.get(cid)
        if v is None and cid in old and old[cid][0] == img:
            v = old[cid][1]
        if v is None:
            continue
        ids.append(cid)
        imgs.append(img)
        rows.append(v)
    arr = np.stack(rows)
    arr.tofile(bin_path)
    json.dump({'v': VERSION, 'dims': int(arr.shape[1]), 'scale': SCALE, 'ids': ids, 'imgs': imgs}, open(meta_path, 'w'), separators=(',', ':'))
    print(f'{len(ids)} Fingerabdrücke geschrieben ({arr.nbytes // 1024} KB)')


if __name__ == '__main__':
    main()
