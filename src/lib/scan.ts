/** Kamera-Scan: Text aus dem Code unten links lesen (Tesseract, läuft im Browser) und die Karte finden. */
import { norm, type SearchEntry, type SetInfo } from './data'

const STOP = new Set(['UND', 'DER', 'DIE', 'DAS', 'EIN', 'KP', 'HP', 'EX', 'GX', 'V', 'VMAX', 'VSTAR'])

export type ScanGuess = { abbr?: string; num?: string; total?: string; text: string; alts?: { num: string; total: string }[] }

/** Liest z. B. „G MEW 199/165“, „SVI 081/198“, „TG12/TG30“, „SWSH123“ oder „4/102“ aus dem OCR-Text. */
export function parseCode(raw: string, knownAbbr: Set<string>): ScanGuess {
  const text = raw
    .replace(/[|\\]/g, '/')
    .replace(/[“”"'`´]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const up = text.toUpperCase()
  let num: string | undefined
  let total: string | undefined
  // Nummer/Gesamt, auch mit Buchstaben-Präfix (TG12/TG30, GG01/GG70). Echte Ziffern sind Pflicht.
  const m = up.match(/\b([A-Z]{0,4}\d{1,3}[A-Z]?)\s*\/\s*([A-Z]{0,4}\d{2,3})\b/)
  if (m) {
    num = m[1]
    total = m[2].replace(/^[A-Z]+(?=\d)/, '')
  } else {
    const p = up.match(/\b(SWSH|SM|XY|BW|HGSS|DP|SVP|SV|MEP)\s?(\d{1,3})\b/)
    if (p) num = p[1] + p[2]
  }
  // Schrägstrich als 7, 1 oder I gelesen: „1997165“ -> 199/165
  const alts: { num: string; total: string }[] = []
  if (!num) {
    for (const tok of up.match(/\d[\dIL]{4,8}/g) ?? []) {
      const t = tok.replace(/[IL]/g, '1')
      for (let i = 1; i <= 3 && i < t.length - 2; i++) {
        if (!'71'.includes(t[i])) continue
        for (const len of [3, 2]) {
          const tot = t.slice(i + 1, i + 1 + len)
          if (tot.length === len) alts.push({ num: t.slice(0, i), total: tot })
        }
      }
    }
  }
  let abbr: string | undefined
  // Nur echt großgeschriebene Kürzel (keine Wörter aus dem Kartentext wie „und“/„Und“)
  for (const tok of text.split(/[^A-Za-z0-9.]+/)) {
    if (tok !== tok.toUpperCase() || STOP.has(tok)) continue
    // „SVIDE“ = SVI + Sprache DE, „GMEW“ = Regelzeichen G + MEW: auch ohne diese Zusätze prüfen
    const variants = [tok, tok.replace(/(DE|EN|FR|IT|ES)$/, ''), tok.slice(1), tok.slice(1).replace(/(DE|EN|FR|IT|ES|.)$/, ''), tok.replace(/.$/, '')]
    const hit = variants.find((v) => v.length >= 2 && v.length <= 6 && /[A-Z]/.test(v) && !STOP.has(v) && knownAbbr.has(norm(v)))
    if (hit) {
      abbr = hit
      break
    }
  }
  return { abbr, num, total, text, alts }
}

const normNum = (s: string) => norm(s).replace(/^([a-z]*)0+(\d)/, '$1$2')

function rank(g: { abbr?: string; num: string; total?: string }, index: SearchEntry[], setOf: Map<string, SetInfo>) {
  const n = normNum(g.num)
  return index
    .filter((e) => normNum(e[2]) === n)
    .map((e) => {
      const s = setOf.get(e[0].slice(0, e[0].lastIndexOf('-')))
      let sc = 0
      if (s && g.abbr && norm(s.abbr) === norm(g.abbr)) sc += 10
      if (s && g.total && (String(s.official) === String(+g.total) || String(s.total) === String(+g.total))) sc += 5
      if (s?.lang === 'de') sc += 1
      return [sc, e] as const
    })
    .sort((a, b) => b[0] - a[0])
}

/** Passende Karten zum gelesenen Code, beste zuerst */
export function matchCode(g: ScanGuess, index: SearchEntry[], sets: SetInfo[]): SearchEntry[] {
  return matchScored(g, index, sets).entries
}

/** Wie matchCode, dazu wie sicher der Treffer ist: strong = Set-Kürzel oder Gesamtzahl passen */
export function matchScored(g: ScanGuess, index: SearchEntry[], sets: SetInfo[]): { entries: SearchEntry[]; strong: boolean } {
  const setOf = new Map(sets.map((s) => [s.id, s]))
  let ranked: (readonly [number, SearchEntry])[] = []
  if (g.num) ranked = rank({ abbr: g.abbr, num: g.num, total: g.total }, index, setOf)
  else {
    // unsichere Lesarten nur nehmen, wenn Gesamtzahl oder Set-Kürzel wirklich passen
    for (const a of g.alts ?? []) {
      const r = rank({ abbr: g.abbr, ...a }, index, setOf)
      if (r.length && r[0][0] >= 5) {
        ranked = r
        g.num = a.num
        g.total = a.total
        break
      }
    }
  }
  const best = ranked[0]?.[0] ?? 0
  // Wenn Set-Kürzel oder Gesamtzahl passen, nur diese zeigen
  // Passen Kürzel und/oder Gesamtzahl, nur die am besten passenden zeigen (±1 für die Sprache)
  const entries = ranked.filter(([s]) => best < 5 || s >= best - 1).map(([, e]) => e).slice(0, 30)
  return { entries, strong: best >= 5 }
}
