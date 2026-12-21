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

export type Offer = {
  product: string
  /** Display, Top-Trainer-Box, Booster-Bundle, Kollektion, Tin, Blister … */
  kind: string
  /** Bestpreis in Euro inkl. Versand, soweit angegeben */
  price: number
  /** Preis vom letzten Lauf, für den Pfeil hoch/runter */
  prev?: number | null
  shop: string
  url: string
  /** Wo der Preis gefunden wurde, z. B. ein Preisvergleich */
  source?: string
  checked: string
  /** Unverbindliche Preisempfehlung, falls bekannt */
  uvp?: number | null
}

export type Markt = {
  releases_upd: string
  offers_upd: string
  releases: Release[]
  offers: Offer[]
}

export async function getMarkt(): Promise<Markt> {
  const r = await fetch(import.meta.env.BASE_URL + 'data/markt.json', { cache: 'no-cache' })
  if (!r.ok) throw new Error('markt.json: ' + r.status)
  return r.json()
}
