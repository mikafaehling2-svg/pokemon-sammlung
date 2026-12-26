import { useMemo, useState } from 'react'
import { addItems, deleteItems, STATUS_LABEL, useCollection, VARIANT_LABEL, type CollectionItem, type NewCollectionItem, type Status, type Variant } from '../lib/collection'
import { getVariants, type Card } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardImage } from './CardImage'
import { IconClose } from './Icons'

const LETTER: Record<string, Variant> = { n: 'normal', r: 'reverse', h: 'holo', f: 'firstEdition' }
const SHORT: Record<Variant, string> = { normal: 'Normal', reverse: 'Reverse', holo: 'Holo', firstEdition: '1. Ed.', promo: 'Promo' }

export type Pick = { qty: number; variant: Variant }

/** Varianten einer Karte laut Katalog (variants.json), sonst Normal + Reverse */
export function useCardVariants() {
  const { data } = useAsync(getVariants, [])
  return (id: string): Variant[] => {
    const v = data?.[id]
    if (!v) return ['normal', 'reverse']
    return [...new Set(v.split('').map((ch) => LETTER[ch]).filter(Boolean))]
  }
}

/** Trefferliste im Auswahl-Modus: Antippen wählt aus bzw. erhöht die Anzahl */
export function PickGrid({
  cards,
  picks,
  setPicks,
  setLabel,
}: {
  cards: Card[]
  picks: Map<string, Pick>
  setPicks: (m: Map<string, Pick>) => void
  setLabel: (c: Card) => string | undefined
}) {
  const { items } = useCollection()
  const variantsOf = useCardVariants()
  const owned = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items) if (i.status !== 'sold') m.set(i.card_id, (m.get(i.card_id) ?? 0) + i.quantity)
    return m
  }, [items])
  const change = (id: string, f: (p: Pick | undefined) => Pick | null) => {
    const m = new Map(picks)
    const next = f(m.get(id))
    if (next) m.set(id, next)
    else m.delete(id)
    setPicks(m)
  }
  return (
    <div className="card-grid">
      {cards.map((c) => {
        const p = picks.get(c.id)
        const vs = variantsOf(c.id)
        const have = owned.get(c.id)
        return (
          <div key={c.id} className={`card-tile picking ${p ? 'picked' : ''}`}>
            <button
              className="pick-hit"
              onClick={() => change(c.id, (old) => (old ? { ...old, qty: old.qty + 1 } : { qty: 1, variant: vs[0] ?? 'normal' }))}
              aria-label={p ? `${c.name}: Anzahl erhöhen` : `${c.name} auswählen`}
            >
              <div className="tile-wrap">
                <span className="pick-mark">{p ? (p.qty > 1 ? `×${p.qty}` : '✓') : ''}</span>
                <CardImage key={c.img ?? 'ohne-bild'} card={c} />
                {have != null && <span className="badge have">hast du{have > 1 ? ` ×${have}` : ''}</span>}
              </div>
            </button>
            {p && (
              <div className="pick-ctrl">
                <button className="pick-minus" onClick={() => change(c.id, (old) => (old && old.qty > 1 ? { ...old, qty: old.qty - 1 } : null))} aria-label="Anzahl verringern">
                  −
                </button>
                {vs.length > 1 ? (
                  <select
                    className="pick-var"
                    value={p.variant}
                    onChange={(e) => change(c.id, (old) => ({ qty: old?.qty ?? 1, variant: e.target.value as Variant }))}
                    aria-label="Variante"
                  >
                    {vs.map((v) => (
                      <option key={v} value={v}>
                        {SHORT[v]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="pick-var single">{SHORT[p.variant]}</span>
                )}
                <button className="pick-plus" onClick={() => change(c.id, (old) => (old ? { ...old, qty: old.qty + 1 } : null))} aria-label="Anzahl erhöhen">
                  +
                </button>
              </div>
            )}
            <div className="card-tile-info">
              <span className="card-tile-name">{c.name}</span>
              <span className="card-tile-num">
                {setLabel(c) ? `${setLabel(c)} · ` : ''}#{c.n}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\./g, '').replace(',', '.')))

/** Angaben für alle ausgewählten Karten, dann speichern */
export function BulkAddDialog({
  picks,
  cards,
  onClose,
  onDone,
}: {
  picks: Map<string, Pick>
  cards: Map<string, Card>
  onClose: () => void
  onDone: (added: CollectionItem[]) => void
}) {
  const [status, setStatus] = useState<Status>('own')
  const [language, setLanguage] = useState('de')
  const [buyPrice, setBuyPrice] = useState('')
  const [buyDate, setBuyDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const list = [...picks.entries()]
  const total = list.reduce((a, [, p]) => a + p.qty, 0)

  const save = async () => {
    const price = num(buyPrice)
    if (price != null && (Number.isNaN(price) || price < 0)) return setError('Kaufpreis ist keine gültige Zahl.')
    const rows: NewCollectionItem[] = list.map(([card_id, p]) => ({
      card_id,
      status,
      variant: p.variant,
      language,
      quantity: p.qty,
      buy_price: price,
      buy_date: buyDate || null,
      grade: null,
      grade_kind: null,
      grader: null,
      nm_price: null,
      sold_price: null,
      note: null,
      is_public: false,
      hidden_from_friends: false,
    }))
    setBusy(true)
    setError(null)
    try {
      onDone(await addItems(rows))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Karten hinzufügen" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={onClose} aria-label="Schließen">
          <IconClose />
        </button>
        <h2>{total === 1 ? '1 Karte hinzufügen' : `${total} Karten hinzufügen`}</h2>
        <div className="bulk-list">
          {list.map(([id, p]) => (
            <div key={id} className="bulk-row">
              <span className="bulk-thumb">{cards.get(id) && <CardImage card={cards.get(id)!} />}</span>
              <span className="bulk-name">{cards.get(id)?.name ?? id}</span>
              <span className="muted small">
                {VARIANT_LABEL[p.variant]}
                {p.qty > 1 ? ` · ×${p.qty}` : ''}
              </span>
            </div>
          ))}
        </div>
        <div className="form">
          <label>
            Status
            <div className="seg">
              {(Object.keys(STATUS_LABEL) as Status[])
                .filter((s) => s !== 'sold')
                .map((s) => (
                  <button key={s} type="button" className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
            </div>
          </label>
          <div className="form-row">
            <label>
              Sprache
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="de">Deutsch</option>
                <option value="en">Englisch</option>
                <option value="ja">Japanisch</option>
                <option value="fr">Französisch</option>
                <option value="it">Italienisch</option>
                <option value="es">Spanisch</option>
              </select>
            </label>
            <label>
              Kaufpreis pro Karte (€)
              <input value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} inputMode="decimal" placeholder="optional" />
            </label>
            <label>
              Kaufdatum
              <input type="date" value={buyDate} onChange={(e) => setBuyDate(e.target.value)} />
            </label>
          </div>
          <p className="muted small">Grading, NM-Preis, Notiz und Foto kannst du danach bei jeder Karte einzeln in der Sammlung eintragen.</p>
          {error && <p className="error small">{error}</p>}
          <div className="dialog-actions">
            <button className="btn primary" disabled={busy} onClick={() => void save()}>
              {busy ? 'Speichere …' : 'Hinzufügen'}
            </button>
            <button className="btn" disabled={busy} onClick={onClose}>
              Abbrechen
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export async function undoAdd(items: CollectionItem[]) {
  await deleteItems(items.map((i) => i.id))
}
