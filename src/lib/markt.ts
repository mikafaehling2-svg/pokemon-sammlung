/** Daten für den Markt-Reiter. Die Datei public/data/markt.json pflegt eine
 *  geplante Aufgabe: Neuerscheinungen alle 3 Tage, Angebote täglich. */
export type Release = {
  /** ISO-Datum (JJJJ-MM-TT) oder nur JJJJ-MM, wenn der Tag noch offen ist */
  date: string
  name: string
  type: string
  note?: string
  source?: string
}

export type ShopOffer = {
  shop: string
  /** Preis in Euro; bei ship "inkl" mit Versand */
  price: number
  ship: 'inkl' | 'zzgl'
  url: string
  /** Wo der Preis gefunden wurde, z. B. ein Preisvergleich */
  source?: string
  checked: string
}

export type Product = {
  product: string
  /** Display, Top-Trainer-Box, Booster-Bundle, Kollektion, Tin, Blister … */
  kind: string
  /** Vergleichsseite mit allen Shops */
  page?: string
  /** Offizieller Preis (Pokémon Center), falls bekannt */
  uvp?: number | null
  uvp_src?: string
  /** Bestpreis vom letzten Lauf, für den Pfeil hoch/runter */
  prev_best?: number | null
  /** Lieferbare Angebote, günstigstes zuerst */
  offers: ShopOffer[]
}

export type Markt = {
  releases_upd: string
  offers_upd: string
  releases: Release[]
  products: Product[]
  offer_sources?: { name: string; url: string; note?: string }[]
}

export async function getMarkt(): Promise<Markt> {
  const r = await fetch(import.meta.env.BASE_URL + 'data/markt.json', { cache: 'no-cache' })
  if (!r.ok) throw new Error('markt.json: ' + r.status)
  return r.json()
}
