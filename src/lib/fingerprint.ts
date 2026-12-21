/**
 * Kamera-Scan per Bilderkennung: Fingerabdruck des Kamerabildes mit denen aller Katalogkarten vergleichen.
 * Das Verfahren muss genau zu scripts/build_fingerprints.py passen.
 */
const W = 63
const H = 88

type Db = { ids: string[]; dims: number; scale: number; data: Int8Array }
let dbPromise: Promise<Db> | null = null

export function loadFingerprints(): Promise<Db> {
  if (!dbPromise) {
    const base = import.meta.env.BASE_URL + 'data/'
    dbPromise = Promise.all([fetch(base + 'fp.json').then((r) => r.json()), fetch(base + 'fp.bin').then((r) => r.arrayBuffer())]).then(
      ([meta, buf]: [{ ids: string[]; dims: number; scale: number }, ArrayBuffer]) => ({ ids: meta.ids, dims: meta.dims, scale: meta.scale, data: new Int8Array(buf) }),
    )
    dbPromise.catch(() => (dbPromise = null))
  }
  return dbPromise
}

let work: HTMLCanvasElement | null = null

/** Bildausschnitt als 63x88-Raster (RGB, Mittel aus 4x4 Pixeln) */
function raster(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): Float32Array {
  if (!work) {
    work = document.createElement('canvas')
    work.width = W * 4
    work.height = H * 4
  }
  const ctx = work.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, W * 4, H * 4)
  const px = ctx.getImageData(0, 0, W * 4, H * 4).data
  const a = new Float32Array(W * H * 3)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0
        for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) s += px[((y * 4 + dy) * W * 4 + x * 4 + dx) * 4 + c]
        a[(y * W + x) * 3 + c] = s / 16
      }
  return a
}

/** Mittelwerte eines Rasters gx×gy im Bereich x0..x1, y0..y1 für Kanal c (c = -1: Helligkeit) */
function blocks(a: Float32Array, x0: number, x1: number, y0: number, y1: number, gx: number, gy: number, c: number) {
  const ww = x1 - x0
  const hh = y1 - y0
  const out: number[] = []
  for (let j = 0; j < gy; j++)
    for (let i = 0; i < gx; i++) {
      const ya = Math.floor((j * hh) / gy)
      const yb = Math.floor(((j + 1) * hh) / gy)
      const xa = Math.floor((i * ww) / gx)
      const xb = Math.floor(((i + 1) * ww) / gx)
      let s = 0
      let n = 0
      for (let y = y0 + ya; y < y0 + yb; y++)
        for (let x = x0 + xa; x < x0 + xb; x++) {
          const k = (y * W + x) * 3
          s += c < 0 ? (a[k] + a[k + 1] + a[k + 2]) / 3 : a[k + c]
          n++
        }
      out.push(s / n)
    }
  return out
}

function zn(v: number[]) {
  const m = v.reduce((p, x) => p + x, 0) / v.length
  const sd = Math.sqrt(v.reduce((p, x) => p + (x - m) ** 2, 0) / v.length) + 1e-6
  return v.map((x) => (x - m) / sd)
}

/** Fingerabdruck eines Bildausschnitts (Einheitsvektor) */
export function fingerprint(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): Float32Array {
  const a = raster(src, sx, sy, sw, sh)
  const v = [
    ...zn(blocks(a, 5, 58, 9, 46, 12, 8, 0)),
    ...zn(blocks(a, 5, 58, 9, 46, 12, 8, 1)),
    ...zn(blocks(a, 5, 58, 9, 46, 12, 8, 2)),
    ...zn(blocks(a, 0, W, 0, H, 6, 8, -1)).map((x) => x * 0.7),
  ]
  const n = Math.sqrt(v.reduce((p, x) => p + x * x, 0))
  return Float32Array.from(v, (x) => x / n)
}

function scoreAll(db: Db, q: Float32Array, out: Float32Array) {
  const { data, dims } = db
  const n = db.ids.length
  for (let i = 0, o = 0; i < n; i++, o += dims) {
    let s = 0
    for (let d = 0; d < dims; d++) s += data[o + d] * q[d]
    out[i] = s / db.scale
  }
}

function scoreSome(db: Db, q: Float32Array, idx: number[], out: Float32Array) {
  const { data, dims } = db
  for (const i of idx) {
    let s = 0
    const o = i * dims
    for (let d = 0; d < dims; d++) s += data[o + d] * q[d]
    out[i] = Math.max(out[i], s / db.scale)
  }
}

function topK(sc: Float32Array, k: number) {
  const idx = Array.from({ length: sc.length }, (_, i) => i)
  // Teilsortierung reicht, aber 21k Einträge sortieren dauert nur Millisekunden
  return idx.sort((a, b) => sc[b] - sc[a]).slice(0, k)
}

export type Match = { id: string; score: number }
export type Rect = { x: number; y: number; w: number; h: number }

/**
 * Beste Treffer für einen Ausschnitt, in dem ungefähr die Karte liegt.
 * Prüft leicht verschobene/skalierte Varianten, weil die Karte selten exakt im Rahmen sitzt.
 */
export function matchRect(db: Db, src: CanvasImageSource, r: Rect, srcW: number, srcH: number, k = 12): Match[] {
  const n = db.ids.length
  const sc = new Float32Array(n)
  const tmp = new Float32Array(n)
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  // Karte füllt den Rahmen selten ganz: erst drei Größen grob gegen alle Karten
  const cand = new Set<number>()
  let bestS = 1
  let bestV = -1
  for (const s of [1, 0.88, 0.76]) {
    scoreAll(db, fingerprint(src, cx - (r.w * s) / 2, cy - (r.h * s) / 2, r.w * s, r.h * s), tmp)
    const top = topK(tmp, 200)
    if (tmp[top[0]] > bestV) {
      bestV = tmp[top[0]]
      bestS = s
    }
    for (const i of top) {
      cand.add(i)
      sc[i] = Math.max(sc[i], tmp[i])
    }
  }
  const idx = [...cand]
  // dann um die beste Größe herum verschieben und skalieren
  for (const f of [0.94, 1, 1.06])
    for (const dx of [-0.05, 0, 0.05])
      for (const dy of [-0.05, 0, 0.05]) {
        if (f === 1 && dx === 0 && dy === 0) continue
        const w = r.w * bestS * f
        const h = r.h * bestS * f
        const x = cx + dx * r.w - w / 2
        const y = cy + dy * r.h - h / 2
        if (x < -w * 0.1 || y < -h * 0.1 || x + w > srcW + w * 0.1 || y + h > srcH + h * 0.1) continue
        scoreSome(db, fingerprint(src, x, y, w, h), idx, sc)
      }
  return idx
    .sort((a, b) => sc[b] - sc[a])
    .slice(0, k)
    .map((i) => ({ id: db.ids[i], score: sc[i] }))
}

/** Foto: Karte an verschiedenen Stellen und Größen suchen, dann den besten Ausschnitt genau prüfen */
export function matchPhoto(db: Db, img: HTMLImageElement | HTMLCanvasElement, iw: number, ih: number): Match[] {
  const ratio = W / H
  let best: { s: number; r: Rect } | null = null
  const sc = new Float32Array(db.ids.length)
  for (const f of [1, 0.85, 0.7, 0.55, 0.4]) {
    let h = ih * f
    let w = h * ratio
    if (w > iw) {
      w = iw * f
      h = w / ratio
    }
    const steps = f >= 0.99 ? 1 : 3
    for (let yi = 0; yi < steps; yi++)
      for (let xi = 0; xi < steps; xi++) {
        const x = steps === 1 ? (iw - w) / 2 : ((iw - w) * xi) / (steps - 1)
        const y = steps === 1 ? (ih - h) / 2 : ((ih - h) * yi) / (steps - 1)
        scoreAll(db, fingerprint(img, x, y, w, h), sc)
        let m = 0
        for (let i = 0; i < sc.length; i++) if (sc[i] > m) m = sc[i]
        if (!best || m > best.s) best = { s: m, r: { x, y, w, h } }
      }
  }
  return best ? matchRect(db, img, best.r, iw, ih) : []
}

/** Ab diesem Wert gilt ein Treffer als Karte; Treffer innerhalb von GROUP gelten als gleich gut (z. B. DE/EN, Neuauflagen). */
export const MIN_SCORE = 0.72
export const GROUP = 0.05
/** Abstand zur nächstbesten anderen Karte – sonst ist es eher keine Karte (z. B. Tisch, Hand, einfarbige Fläche) */
export const MARGIN = 0.12

/** Sichere Treffergruppe (eine Karte oder gleich aussehende Neuauflagen) oder null */
export function confident(m: Match[]): string[] | null {
  if (!m.length || m[0].score < MIN_SCORE) return null
  const g = m.filter((x) => x.score >= m[0].score - GROUP)
  if (g.length >= m.length) return null
  if (m[g.length].score > m[0].score - MARGIN) return null
  return g.map((x) => x.id)
}
