// Zugriff auf den Kartenkatalog (public/data) und auf TCGdex-Details.

export type SetInfo = {
  id: string
  name: string
  enName: string
  abbr: string
  serie: string
  serieName: string
  date: string
  official: number
  total: number
  lang: 'de' | 'en'
  logo?: string
  /** Ersatz-Logo (volle URL), falls die TCGdex-Datei fehlt */
  logoAlt?: string
  symbol?: string
}

export type Card = {
  id: string
  /** Nummer auf der Karte (localId) */
  n: string
  name: string
  /** englischer Name, wenn er vom deutschen abweicht */
  en?: string
  /** Bildquelle: "t:<tcgdex-pfad>" oder "u:<volle url>" */
  img?: string
}

/** Eintrag im Suchindex: [id, name, nummer, englischer name?] */
export type SearchEntry = [string, string, string, string?]

const BASE = import.meta.env.BASE_URL + 'data/'
const cache = new Map<string, Promise<unknown>>()

function load<T>(path: string): Promise<T> {
  let p = cache.get(path)
  if (!p) {
    p = fetch(BASE + path).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`)
      return r.json()
    })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p as Promise<T>
}

export const getSets = () => load<SetInfo[]>('sets.json')
/** Varianten je Karte: Buchstaben n (normal), r (reverse), h (holo), f (1. Edition) */
export type Product = {
  name: string
  type: string
  date: string | null
  boosters: number
  contents: string
  /** Promokarten (Katalog-IDs), z. B. mep-101 */
  promos: string[]
  /** besondere Karten aus dem Set selbst, z. B. Evoli im Blister */
  cards?: string[]
  img?: string
  imgNote?: string
  src?: string
  /** unverbindliche Preisempfehlung in Euro, nur wenn eine Quelle sie nennt */
  uvp?: number
  /** Amazon-Produktseite (ohne Partner-Kennung); dort ggf. „Einladung anfordern“ */
  amazon?: string
}
export type ProductData = { upd: string; credit: string; sets: Record<string, Product[]> }
export const getProducts = () => load<ProductData>('produkte.json').catch(() => ({ upd: '', credit: '', sets: {} }) as ProductData)

export const getVariants = () => load<Record<string, string>>('variants.json').catch(() => ({}) as Record<string, string>)
export const getSetCards = (setId: string) => load<Card[]>(`cards/${encodeURIComponent(setId)}.json`)
export const getSearchIndex = () => load<SearchEntry[]>('search.json')

export async function getSet(setId: string) {
  return (await getSets()).find((s) => s.id === setId)
}

export function setIdOf(cardId: string) {
  return cardId.slice(0, cardId.lastIndexOf('-'))
}

export async function getCard(cardId: string) {
  const cards = await getSetCards(setIdOf(cardId))
  return cards.find((c) => c.id === cardId)
}

export type ImgSize = 'small' | 'large'

/** Bild-URL in der passenden Größe; small für Raster, large für Detail. */
export function cardImage(img: string | undefined, size: ImgSize): string | undefined {
  if (!img) return undefined
  if (img.startsWith('t:')) return `https://assets.tcgdex.net/${img.slice(2)}/${size === 'small' ? 'low' : 'high'}.webp`
  if (img.startsWith('u:')) {
    const url = img.slice(2)
    return size === 'small' ? url.replace('_hires.png', '.png') : url
  }
  return undefined
}

/** Ersatz-URLs, falls die erste nicht lädt (andere Größe bzw. Format). */
export function cardImageFallbacks(img: string | undefined, size: ImgSize): string[] {
  if (!img) return []
  if (img.startsWith('t:')) {
    const b = `https://assets.tcgdex.net/${img.slice(2)}`
    return size === 'small' ? [`${b}/low.png`, `${b}/high.webp`] : [`${b}/high.png`, `${b}/low.webp`]
  }
  if (img.startsWith('u:')) return [img.slice(2)]
  return []
}

/** Volle Auflösung zum Zoomen (PNG bei TCGdex). */
export function cardImageFull(img: string | undefined): string | undefined {
  if (img?.startsWith('t:')) return `https://assets.tcgdex.net/${img.slice(2)}/high.png`
  return cardImage(img, 'large')
}

const setImg = (v?: string) => (!v ? undefined : v.startsWith('http') ? v : `https://assets.tcgdex.net/${v}.webp`)
export const setLogo = (s: SetInfo) => setImg(s.logo)
/** Alle Logo-Adressen der Reihe nach: TCGdex webp, png, englisch, dann Ersatzquelle. */
export function setLogoCandidates(s: SetInfo): string[] {
  const out: string[] = []
  const v = s.logo
  if (v?.startsWith('http')) out.push(v)
  else if (v) {
    const base = 'https://assets.tcgdex.net/'
    out.push(`${base}${v}.webp`, `${base}${v}.png`)
    if (!v.startsWith('en/')) {
      const en = v.replace(/^[a-z-]+\//, 'en/')
      out.push(`${base}${en}.webp`, `${base}${en}.png`)
    }
  }
  if (s.logoAlt) out.push(s.logoAlt)
  return out
}
export const setSymbol = (s: SetInfo) => setImg(s.symbol)

// ---------- Kartendetails live von TCGdex ----------

export type CardmarketPrice = {
  updated?: string
  idProduct?: number
  avg?: number | null
  low?: number | null
  trend?: number | null
  avg1?: number | null
  avg7?: number | null
  avg30?: number | null
  'avg-holo'?: number | null
  'low-holo'?: number | null
  'trend-holo'?: number | null
  'avg30-holo'?: number | null
}

export type CardDetail = {
  id: string
  name: string
  localId: string
  rarity?: string
  illustrator?: string
  category?: string
  hp?: number
  types?: string[]
  stage?: string
  regulationMark?: string
  variants?: Record<string, boolean>
  set?: { cardCount?: { official?: number; total?: number } }
  pricing?: { cardmarket?: CardmarketPrice | null }
}

async function fetchDetail(cardId: string, lang: 'de' | 'en'): Promise<CardDetail | null> {
  try {
    const r = await fetch(`https://api.tcgdex.net/v2/${lang}/cards/${encodeURIComponent(cardId)}`)
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  }
}

/** Kartendetails; fehlen deutsche Preise (z. B. neue Promos), die englischen Cardmarket-Preise nehmen – gleiche Cardmarket-Seite. */
export async function getCardDetail(cardId: string, lang: 'de' | 'en'): Promise<CardDetail | null> {
  await cardmarketReady
  const d = await getCardDetailRaw(cardId, lang)
  if (d && ambiguous.has(cardId) && d.pricing?.cardmarket) return { ...d, pricing: { ...d.pricing, cardmarket: undefined } }
  return d
}

async function getCardDetailRaw(cardId: string, lang: 'de' | 'en'): Promise<CardDetail | null> {
  const d = await fetchDetail(cardId, lang)
  if (lang === 'de' && !d?.pricing?.cardmarket) {
    const en = await fetchDetail(cardId, 'en')
    if (en?.pricing?.cardmarket) return d ? { ...d, pricing: { ...d.pricing, cardmarket: en.pricing.cardmarket } } : en
  }
  return d
}

/** Link zur Karte bei Cardmarket, gefiltert auf Near Mint (minCondition=2). */
// Karten, bei denen TCGdex dieselbe Cardmarket-Seite mehreren Karten zuordnet (siehe scripts/fix_cardmarket.py)
let cmLinks: Record<string, string> = {}
let ambiguous = new Set<string>()
export const cardmarketReady = Promise.all([
  load<Record<string, string>>('cm_links.json').then((l) => (cmLinks = l)).catch(() => {}),
  load<Prices>('prices.json').then((p) => (ambiguous = new Set(p.amb ?? []))).catch(() => {}),
])
/** Preis von TCGdex für diese Karte unsicher (gleiche Cardmarket-Seite wie eine andere Karte) */
export const isAmbiguous = (cardId: string) => ambiguous.has(cardId)

export function cardmarketLink(idProduct: number | undefined, name: string, cardId?: string) {
  if (cardId && cmLinks[cardId]) return cmLinks[cardId]
  if (cardId && ambiguous.has(cardId)) return `https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`
  if (idProduct) return `https://www.cardmarket.com/de/Pokemon/Products?idProduct=${idProduct}&minCondition=2`
  return `https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`
}

export const euro = (v: number | null | undefined) =>
  v == null || v === 0 ? '–' : v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

export function formatDate(iso: string) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return d ? `${d}.${m}.${y}` : iso
}

/** Suchbegriff normalisieren: klein, ohne Akzente und Sonderzeichen. */
export function norm(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/** Karten und Sets zu einer Liste von Karten-IDs (lädt nur die nötigen Set-Dateien). */
export async function getCardsByIds(ids: string[]) {
  const sets = new Map((await getSets()).map((s) => [s.id, s]))
  const setIds = [...new Set(ids.map(setIdOf))]
  const out = new Map<string, { card: Card; set?: SetInfo }>()
  await Promise.all(
    setIds.map(async (sid) => {
      try {
        for (const c of await getSetCards(sid)) out.set(c.id, { card: c, set: sets.get(sid) })
      } catch {
        /* Set fehlt im Katalog */
      }
    }),
  )
  return out
}

// ---------- Preise (täglicher Schnappschuss, public/data/prices.json) ----------

/** [trend, ab, avg30, trend_rev, ab_rev, avg30_rev, idProduct] */
export type PriceRow = [number | null, number | null, number | null, number | null, number | null, number | null, number | null]
export type Prices = { upd: string; p: Record<string, PriceRow>; amb?: string[] }

export function getPrices(): Promise<Prices> {
  return load<Prices>('prices.json').catch(() => ({ upd: '', p: {} }))
}

/** Marktpreis einer Karte in einer Variante (Reverse Holo hat eigene Preise). */
export function marketPrice(row: PriceRow | undefined, variant: string): number | null {
  if (!row) return null
  if (variant === 'reverse') return row[3] ?? row[0]
  return row[0]
}
