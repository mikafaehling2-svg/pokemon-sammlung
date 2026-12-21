import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { addItem, deleteItem, useCollection, type CollectionItem, type Variant } from '../lib/collection'
import { ItemDialog } from '../components/ItemDialog'
import type { Card } from '../lib/data'
import { formatDate, getSet, getSetCards, getVariants, setLogoCandidates } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardImage } from '../components/CardImage'
import { IconBack } from '../components/Icons'
import { photoUrl } from '../lib/photos'

const VAR_LETTER: Record<string, string> = { normal: 'n', reverse: 'r', holo: 'h', firstEdition: 'f', promo: 'n' }
const VAR_SHORT: Record<string, string> = { n: 'N', r: 'R', h: 'H', f: '1.' }
const VAR_NAME: Record<string, string> = { n: 'Normal', r: 'Reverse Holo', h: 'Holo', f: '1. Edition' }
const LETTER_VAR: Record<string, Variant> = { n: 'normal', r: 'reverse', h: 'holo', f: 'firstEdition' }

/** Ein Set aus Sicht der Sammlung: vorhandene Karten farbig, fehlende ausgegraut */
export function CollectionSet() {
  const { setId = '' } = useParams()
  const { items, wishlist } = useCollection()
  const { data } = useAsync(async () => {
    const [set, cards, variants] = await Promise.all([getSet(setId), getSetCards(setId), getVariants()])
    return { set, cards, variants }
  }, [setId])
  const [show, setShow] = useState<'alle' | 'fehlend' | 'habe'>('alle')
  const [master, setMaster] = useState(() => localStorage.getItem('set-ansicht') === 'master')
  const toggleMaster = (v: boolean) => {
    setMaster(v)
    localStorage.setItem('set-ansicht', v ? 'master' : 'set')
  }
  const [logoTry, setLogoTry] = useState(0)
  // Schnell hinzufügen mit dem Plus: Hinweis mit Rückgängig/Bearbeiten
  const [toast, setToast] = useState<{ item: CollectionItem; card: Card } | null>(null)
  const [edit, setEdit] = useState<{ item: CollectionItem; card: Card } | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const quickAdd = async (e: React.MouseEvent, c: Card, letter: string) => {
    e.preventDefault()
    e.stopPropagation()
    setAdding(c.id + letter)
    setAddError(null)
    try {
      const item = await addItem({
        card_id: c.id,
        status: 'own',
        variant: LETTER_VAR[letter] ?? 'normal',
        language: data?.set?.lang === 'en' ? 'en' : 'de',
        quantity: 1,
        buy_price: null,
        buy_date: null,
        grade: null,
        grade_kind: null,
        grader: null,
        nm_price: null,
        sold_price: null,
        note: null,
        is_public: false,
        hidden_from_friends: false,
      })
      setToast({ item, card: c })
      window.clearTimeout((quickAdd as unknown as { t?: number }).t)
      ;(quickAdd as unknown as { t?: number }).t = window.setTimeout(() => setToast(null), 7000)
    } catch (err) {
      setAddError(err instanceof Error ? err.message : String(err))
    } finally {
      setAdding(null)
    }
  }
  const mine = useMemo(() => {
    const m = new Map<string, { qty: number; photo?: string | null; vars: Set<string> }>()
    for (const i of items) {
      if (i.status === 'sold') continue
      const p = m.get(i.card_id) ?? { qty: 0, photo: null, vars: new Set<string>() }
      p.qty += i.quantity
      p.photo = p.photo ?? i.photo_path
      p.vars.add(VAR_LETTER[i.variant] ?? 'n')
      m.set(i.card_id, p)
    }
    return m
  }, [items])
  const wished = new Set(wishlist.map((w) => w.card_id))
  const set = data?.set
  const cards = data?.cards ?? []
  // Varianten einer Karte; unbekannt = eine Variante. Promo-Stempel zählt wie die Grundvariante.
  const varsOf = (id: string) => data?.variants[id] || 'n'
  const ownedVars = (id: string) => {
    const v = mine.get(id)?.vars
    if (!v) return ''
    const all = varsOf(id)
    // Grundvariante (n oder h) gilt als vorhanden, wenn die Karte ohne passende Angabe erfasst wurde
    return all.split('').filter((ch) => v.has(ch) || (v.has('n') && ch === all[0])).join('')
  }
  const complete = (id: string) => (master ? ownedVars(id).length === varsOf(id).length : mine.has(id))
  const totalUnits = master ? cards.reduce((a, c) => a + varsOf(c.id).length, 0) : cards.length
  const haveUnits = master ? cards.reduce((a, c) => a + ownedVars(c.id).length, 0) : cards.filter((c) => mine.has(c.id)).length
  const have = haveUnits
  const shown = cards.filter((c) => (show === 'alle' ? true : show === 'habe' ? mine.has(c.id) : !complete(c.id)))
  const logo = set ? setLogoCandidates(set)[logoTry] : undefined
  const pct = totalUnits ? (have / totalUnits) * 100 : 0

  return (
    <div className="page">
      <Link to="/sammlung?ansicht=sets" className="back">
        <IconBack size={18} /> Meine Sets
      </Link>
      <header className="set-header">
        {logo && <img src={logo} alt="" className="set-header-logo" referrerPolicy="no-referrer" onError={() => setLogoTry((t) => t + 1)} />}
        <div style={{ flex: 1 }}>
          <h1>{set?.name ?? '…'}</h1>
          {set && (
            <p className="muted">
              {set.serieName} · {formatDate(set.date)} · {have} von {totalUnits} {master ? 'Varianten' : 'Karten'}
            </p>
          )}
          <div className="bar big">
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      </header>
      <div className="chips">
        {(
          [
            ['alle', `Alle (${cards.length})`],
            ['habe', `Habe ich (${cards.filter((c) => mine.has(c.id)).length})`],
            ['fehlend', master ? `Unvollständig (${cards.filter((c) => !complete(c.id)).length})` : `Fehlen (${cards.length - have})`],
          ] as const
        ).map(([k, label]) => (
          <button key={k} className={`chip ${show === k ? 'active' : ''}`} onClick={() => setShow(k)}>
            {label}
          </button>
        ))}
        <span className="seg small-seg">
          <button className={!master ? 'on' : ''} onClick={() => toggleMaster(false)}>
            Set
          </button>
          <button className={master ? 'on' : ''} onClick={() => toggleMaster(true)}>
            Master-Set
          </button>
        </span>
      </div>
      <div className="card-grid">
        {shown.map((c) => {
          const m = mine.get(c.id)
          return (
            <Link key={c.id} to={`/karte/${encodeURIComponent(c.id)}`} className={`card-tile ${m ? (complete(c.id) ? '' : 'partial') : 'missing'}`}>
              <div className="tile-wrap">
                <CardImage card={c} photo={photoUrl(m?.photo)} />
                {m && m.qty > 1 && <span className="badge qty">×{m.qty}</span>}
                {!m && wished.has(c.id) && <span className="badge match">Wunschliste</span>}
                {!m && (
                  <button className="quick-add" aria-label={`${c.name} hinzufügen`} title="Zur Sammlung hinzufügen" disabled={adding === c.id + varsOf(c.id)[0]} onClick={(e) => void quickAdd(e, c, varsOf(c.id)[0])}>
                    +
                  </button>
                )}
              </div>
              <div className="card-tile-info">
                <span className="card-tile-name">{c.name}</span>
                <span className="card-tile-num">#{c.n}</span>
                {master && (
                  <span className="var-chips">
                    {varsOf(c.id)
                      .split('')
                      .map((ch) =>
                        ownedVars(c.id).includes(ch) ? (
                          <span key={ch} className="var-chip on" title={VAR_NAME[ch]}>
                            {VAR_SHORT[ch]}
                          </span>
                        ) : (
                          <button
                            key={ch}
                            className="var-chip add"
                            title={`${VAR_NAME[ch]} hinzufügen`}
                            disabled={adding === c.id + ch}
                            onClick={(e) => void quickAdd(e, c, ch)}
                          >
                            +{VAR_SHORT[ch]}
                          </button>
                        ),
                      )}
                  </span>
                )}
              </div>
            </Link>
          )
        })}
      </div>
      {addError && <p className="error">{addError}</p>}
      {toast && (
        <div className="toast" role="status">
          <span>„{toast.card.name}“ hinzugefügt</span>
          <button
            className="linkish"
            onClick={() => {
              const t = toast
              setToast(null)
              void deleteItem(t.item.id)
            }}
          >
            Rückgängig
          </button>
          <button
            className="linkish"
            onClick={() => {
              setEdit(toast)
              setToast(null)
            }}
          >
            Bearbeiten
          </button>
        </div>
      )}
      {edit && <ItemDialog card={edit.card} setName={set?.name} item={items.find((i) => i.id === edit.item.id) ?? edit.item} onClose={() => setEdit(null)} />}
    </div>
  )
}
