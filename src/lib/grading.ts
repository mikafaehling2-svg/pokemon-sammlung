/** Grading-Rechner: Preise je Note, Kosten der Anbieter, „Verkaufen oder graden?“.
 *  Übernommen aus der ersten Web-App (Stand Dezember 2026, Preise laut Anbieter-Preislisten,
 *  Beckett und CGC aus USD/GBP umgerechnet). */
import type { CardmarketPrice } from './data'

export type Tier = { id: string; co: string; n: string; b: [number, number][] }

/** b: [Höchstwert der Karte in €, Gebühr in €] */
export const TIERS: Tier[] = [
  { id: 'pca-classic', co: 'PCA', n: 'PCA Classic (Frankreich, ca. 6 Monate)', b: [[249, 12.9], [999, 24.9], [9999, 79.9], [1e9, 390]] },
  { id: 'pca-fast', co: 'PCA', n: 'PCA Fast (ca. 1 Monat)', b: [[249, 19.9], [999, 39.9], [9999, 149], [1e9, 490]] },
  { id: 'pca-fastp', co: 'PCA', n: 'PCA Fast+ (ca. 1 Woche)', b: [[249, 49.9], [999, 99.9], [9999, 199], [1e9, 540]] },
  { id: 'psa-std', co: 'PSA', n: 'PSA Europa Standard (Frankfurt, ca. 80–90 Werktage)', b: [[900, 59.99]] },
  { id: 'psa-pri', co: 'PSA', n: 'PSA Europa Priority (Frankfurt)', b: [[1e9, 79.99]] },
  { id: 'psa-exp', co: 'PSA', n: 'PSA Europa Express (Frankfurt)', b: [[1e9, 199]] },
  { id: 'cgc-bulk', co: 'CGC', n: 'CGC Bulk (UK, ab 25 Karten, ca. 80 Werktage)', b: [[465, 19.5]] },
  { id: 'cgc-eco', co: 'CGC', n: 'CGC Economy (UK)', b: [[930, 22]] },
  { id: 'cgc-std', co: 'CGC', n: 'CGC Standard (UK)', b: [[2900, 63]] },
  { id: 'bgs-base', co: 'BGS', n: 'Beckett Base (USA, Zoll möglich)', b: [[1e9, 13]] },
  { id: 'bgs-std', co: 'BGS', n: 'Beckett Standard (USA, Zoll möglich)', b: [[1e9, 30]] },
  { id: 'bgs-exp', co: 'BGS', n: 'Beckett Express (USA, Zoll möglich)', b: [[1e9, 69]] },
]

/** Faustregel: Wert einer Note im Verhältnis zum Rohpreis (Near Mint ungegradet). */
export const MULT: Record<number, number> = { 1: 0.2, 2: 0.25, 3: 0.3, 4: 0.4, 5: 0.5, 6: 0.6, 7: 0.8, 8: 1, 9: 1.5, 10: 3.5 }

/** Wahrscheinliche Noten je Zustand */
export const CONDITIONS = {
  perfekt: { label: 'Perfekt (Zentrierung, Ecken, Kanten, Oberfläche top)', dist: { 10: 0.45, 9: 0.45, 8: 0.1 } },
  sehrgut: { label: 'Sehr gut (kleine Makel unter der Lupe)', dist: { 10: 0.15, 9: 0.5, 8: 0.3, 7: 0.05 } },
  gut: { label: 'Gut (sichtbare Makel)', dist: { 9: 0.15, 8: 0.4, 7: 0.3, 6: 0.15 } },
} as const
export type Condition = keyof typeof CONDITIONS

/** Aus einer geschätzten Note (z. B. 9 oder 8,5) eine Verteilung machen. */
export function distFromEstimate(g: number): Record<number, number> {
  const top = Math.min(10, Math.round(g))
  const d: Record<number, number> = {}
  const add = (k: number, p: number) => {
    const kk = Math.max(1, Math.min(10, k))
    d[kk] = (d[kk] ?? 0) + p
  }
  add(top, 0.5)
  add(top - 1, 0.3)
  add(top + 1, 0.1)
  add(top - 2, 0.1)
  return d
}

export type GradingSettings = { tier: string; ship: number; perSubmission: number; ownCost: number | null }
const KEY = 'grading-einstellungen'
export function loadSettings(): GradingSettings {
  try {
    return { tier: 'pca-classic', ship: 25, perSubmission: 10, ownCost: null, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { tier: 'pca-classic', ship: 25, perSubmission: 10, ownCost: null }
  }
}
export function saveSettings(s: GradingSettings) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function tierFee(t: Tier, value: number) {
  for (const [max, fee] of t.b) if (value <= max) return fee
  return null
}
export function costFor(t: Tier, value: number, s: GradingSettings) {
  if (s.ownCost != null && t.id === s.tier) return s.ownCost
  const f = tierFee(t, value)
  return f == null ? null : f + s.ship / Math.max(1, s.perSubmission)
}

export type GradePrices = Partial<Record<number, number>>

export function gradePrice(raw: number | null, own: GradePrices | undefined, g: number) {
  const v = own?.[g]
  if (v != null) return { v, est: false }
  return { v: raw == null ? null : raw * MULT[g], est: true }
}

export type Advice = { k: 'g' | 'n' | 'r'; t: string; d: string }

/** Verkaufssignal aus Kursbewegung und Set-Alter */
export function sellSignal(raw: number | null, cm: CardmarketPrice | undefined, releaseDate?: string): Advice {
  if (raw == null) return { k: 'n', t: 'Noch kein Preis', d: 'Ohne Marktpreis lässt sich nichts sagen.' }
  if (raw < 1) return { k: 'n', t: 'Bulk-Karte', d: 'Unter 1 € lohnt sich ein Einzelverkauf kaum. Lieber gesammelt im Lot verkaufen.' }
  const m = cm?.avg30 ? (cm.avg7 ?? cm.trend ?? raw) / cm.avg30 - 1 : null
  const days = releaseDate ? (Date.now() - new Date(releaseDate).getTime()) / 864e5 : 999
  const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`
  if (m != null && m >= 0.1) return { k: 'g', t: 'Gutes Verkaufsfenster', d: `Der Preis liegt ${pct(m)} über dem 30-Tage-Schnitt. Wer verkaufen will, nutzt so einen Anstieg.` }
  if (days < 120) return { k: 'g', t: 'Neues Set: eher früh verkaufen', d: 'Karten aus neuen Sets verlieren in den ersten Monaten oft an Wert, weil viele Booster geöffnet werden.' }
  if (m != null && m <= -0.1) return { k: 'r', t: 'Gerade schlechter Zeitpunkt', d: `Der Preis liegt ${pct(m)} unter dem 30-Tage-Schnitt. Wenn es nicht eilt, abwarten.` }
  return { k: 'n', t: 'Stabil: halten', d: 'Kaum Bewegung. Verkaufen, wenn du das Geld brauchst, sonst halten und beobachten.' }
}

export function gradeAdvice(raw: number | null, own: GradePrices | undefined, dist: Record<number, number>, s: GradingSettings) {
  if (raw == null) return null
  let ev = 0
  for (const g in dist) ev += dist[g] * (gradePrice(raw, own, +g).v ?? 0)
  const decl = Math.max(raw, gradePrice(raw, own, 10).v ?? 0)
  const tier = TIERS.find((t) => t.id === s.tier) ?? TIERS[0]
  let cost = costFor(tier, decl, s)
  const over = cost == null
  if (cost == null) {
    const alt = TIERS.find((t) => t.co === tier.co && tierFee(t, decl) != null) ?? TIERS[1]
    cost = costFor(alt, decl, s) ?? 0
  }
  const cmp = TIERS.map((t) => ({ t, c: costFor(t, decl, s) }))
    .filter((x): x is { t: Tier; c: number } => x.c != null)
    .sort((a, b) => a.c - b.c)
  const gain = ev - cost - raw
  let k: Advice['k']
  let t: string
  if (raw < 15) [k, t] = ['r', 'Nicht graden']
  else if (gain > Math.max(15, raw * 0.25)) [k, t] = ['g', 'Graden lohnt sich wahrscheinlich']
  else if (gain > 0) [k, t] = ['n', 'Knapp: nur bei perfektem Zustand']
  else [k, t] = ['r', 'Nicht graden']
  return { k, t, ev, gain, cost, tier, over, decl, cmp }
}

// ---------- Helfer für Sammlungseinträge ----------

type ItemLike = {
  nm_price: number | null
  variant: string
  grade: number | null
  grade_kind: string | null
  grade_prices?: Record<string, number> | null
}

/** Preiszeile aus prices.json [trend, ab, Ø30, trend_rev, ...] als Cardmarket-Objekt */
export function rowToCm(row?: (number | null)[] | null): CardmarketPrice | undefined {
  if (!row) return undefined
  return { trend: row[0], low: row[1], avg30: row[2], 'trend-holo': row[3] }
}

/** Rohpreis (Near Mint, ungegradet): eigener NM-Preis, sonst Cardmarket-Trend der Variante */
export function rawPrice(item: ItemLike | undefined, cm: CardmarketPrice | undefined): number | null {
  return item?.nm_price ?? (item?.variant === 'reverse' ? cm?.['trend-holo'] : null) ?? cm?.trend ?? cm?.avg ?? null
}

/** Wert eines Eintrags: gegradete Karten mit dem Preis ihrer Note */
export function itemValue(item: ItemLike, raw: number | null): number | null {
  if (item.grade_kind === 'graded' && item.grade != null) {
    return gradePrice(raw, (item.grade_prices ?? {}) as GradePrices, Math.min(10, Math.max(1, Math.round(item.grade)))).v
  }
  return raw
}

/** Kurzurteil für die Kachel in der Sammlung */
export function itemHint(item: ItemLike, raw: number | null, cm: CardmarketPrice | undefined, releaseDate: string | undefined, s: GradingSettings) {
  const graded = item.grade_kind === 'graded' && item.grade != null
  const dist = item.grade_kind === 'estimate' && item.grade != null ? distFromEstimate(item.grade) : CONDITIONS.sehrgut.dist
  const grade = graded ? null : gradeAdvice(raw, (item.grade_prices ?? {}) as GradePrices, dist, s)
  const sell = sellSignal(raw, cm, releaseDate)
  return { grade, sell }
}
