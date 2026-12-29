import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  cardImageFull,
  cardmarketLink,
  isAmbiguous,
  euro,
  getCardDetail,
  getSet,
  getSetCards,
  setIdOf,
  type CardmarketPrice,
} from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { addWish, gradeLabel, removeWish, updateItem, STATUS_LABEL, useCollection, VARIANT_LABEL, type CollectionItem, type Variant } from '../lib/collection'
import { ItemDialog } from '../components/ItemDialog'
import { PriceChart } from '../components/PriceChart'
import { GradingPanel } from '../components/GradingPanel'
import { rawPrice } from '../lib/grading'
import { CardOwners } from '../components/CardOwners'
import { FriendCardMessage } from '../components/FriendCardMessage'
import { LoginPanel } from '../components/LoginPanel'
import { CardImage } from '../components/CardImage'
import { IconBack, IconClose, IconExternal, IconNext } from '../components/Icons'

export function CardPage() {
  const { cardId = '' } = useParams()
  const navigate = useNavigate()
  // über das Profil eines Freundes gekommen (?von=<name>): Nachricht zu dieser Karte anbieten
  const [search] = useSearchParams()
  const von = search.get('von')
  const location = useLocation()
  const setId = setIdOf(cardId)
  const { data } = useAsync(async () => {
    const [set, cards] = await Promise.all([getSet(setId), getSetCards(setId)])
    return { set, cards }
  }, [setId])
  const set = data?.set
  const cards = data?.cards ?? []
  const idx = cards.findIndex((c) => c.id === cardId)
  const card = cards[idx]
  const prev = idx > 0 ? cards[idx - 1] : undefined
  const next = idx >= 0 && idx < cards.length - 1 ? cards[idx + 1] : undefined

  const { data: detail, loading: detailLoading } = useAsync(
    () => (set ? getCardDetail(cardId, set.lang) : Promise.resolve(null)),
    [cardId, set?.lang],
  )
  const [zoom, setZoom] = useState(false)
  const { session } = useAuth()
  const { items, wishlist } = useCollection()
  const mine = items.filter((i) => i.card_id === cardId)
  const wish = wishlist.find((w) => w.card_id === cardId)
  const [dialog, setDialog] = useState<{ item?: CollectionItem } | null>(null)
  const [askLogin, setAskLogin] = useState(false)
  const [wishPrice, setWishPrice] = useState('')
  const [wishOpen, setWishOpen] = useState(false)
  const variants = detail?.variants
    ? (Object.entries(detail.variants)
        .filter(([, v]) => v)
        .map(([k]) => (k === 'wPromo' ? 'promo' : k))
        .filter((k): k is Variant => k in VARIANT_LABEL))
    : undefined

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft' && prev) navigate(`/karte/${encodeURIComponent(prev.id)}${location.search}`, { replace: true })
      if (e.key === 'ArrowRight' && next) navigate(`/karte/${encodeURIComponent(next.id)}${location.search}`, { replace: true })
      if (e.key === 'Escape') setZoom(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, navigate])

  if (data && !card) {
    return (
      <div className="page">
        <p className="error">Diese Karte gibt es im Katalog nicht.</p>
        <Link to="/">Zum Katalog</Link>
      </div>
    )
  }

  const cm = detail?.pricing?.cardmarket ?? undefined
  const full = cardImageFull(card?.img)
  // Für den Grading-Rechner: erste Karte in der Sammlung (gegradete zuletzt)
  const gradingItem = mine.find((i) => i.status !== 'sold' && i.grade_kind !== 'graded') ?? mine.find((i) => i.status !== 'sold')
  const raw = rawPrice(gradingItem, cm)

  return (
    <div className="page card-page">
      <Link to={`/set/${encodeURIComponent(setId)}`} className="back">
        <IconBack size={18} /> {set?.name ?? 'Set'}
      </Link>

      <div className="card-layout">
        <div className="card-visual">
          {card && (
            <button className="zoom-btn" onClick={() => card.img && setZoom(true)} aria-label="Bild vergrößern">
              <CardImage key={card.id} card={card} size="large" className="big" eager />
            </button>
          )}
          <div className="card-nav">
            <button disabled={!prev} onClick={() => prev && navigate(`/karte/${encodeURIComponent(prev.id)}${location.search}`, { replace: true })}>
              <IconBack size={18} /> Vorherige
            </button>
            <span className="muted small">
              {idx + 1} / {cards.length}
            </span>
            <button disabled={!next} onClick={() => next && navigate(`/karte/${encodeURIComponent(next.id)}${location.search}`, { replace: true })}>
              Nächste <IconNext size={18} />
            </button>
          </div>
          {von && card && session && <FriendCardMessage username={von} cardId={card.id} cardName={card.name} />}
        </div>

        <div className="card-info">
          <h1>{card?.name ?? '…'}</h1>
          {card?.en && <p className="muted">Englisch: {card.en}</p>}
          <div className="facts">
            <Fact label="Nummer" value={card ? `${set?.abbr ? set.abbr + ' ' : ''}${card.n}${set?.official ? ' / ' + set.official : ''}` : ''} />
            <Fact label="Set" value={set?.name} />
            <Fact label="Seltenheit" value={detail?.rarity} />
            <Fact label="Kategorie" value={detail?.category} />
            {detail?.hp ? <Fact label="KP" value={String(detail.hp)} /> : null}
            {detail?.types?.length ? <Fact label="Typ" value={detail.types.join(', ')} /> : null}
            <Fact label="Illustration" value={detail?.illustrator} />
            {detail?.regulationMark ? <Fact label="Regulierung" value={detail.regulationMark} /> : null}
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>Meine Sammlung</h2>
              {mine.length > 0 && <span className="muted small">{mine.reduce((a, i) => a + i.quantity, 0)}× vorhanden</span>}
            </div>
            {mine.map((i) => (
              <button key={i.id} className="mine-row" onClick={() => setDialog({ item: i })}>
                <span>
                  {i.quantity}× {VARIANT_LABEL[i.variant]} · {i.language.toUpperCase()}
                  {gradeLabel(i) ? ` · ${gradeLabel(i)}` : ''}
                </span>
                <span className="muted small">
                  {STATUS_LABEL[i.status]}
                  {i.buy_price != null ? ` · gekauft für ${euro(i.buy_price)}` : ''}
                  {i.nm_price != null ? ` · NM ${euro(i.nm_price)}` : ''}
                </span>
              </button>
            ))}
            <div className="btn-row">
              <button className="btn primary" onClick={() => (session ? setDialog({}) : setAskLogin(true))} disabled={!card}>
                + Zur Sammlung hinzufügen
              </button>
              {wish ? (
                <button className="btn" onClick={() => void removeWish(wish.id)}>
                  ♥ Auf der Wunschliste{wish.target_price != null ? ` (${euro(wish.target_price)})` : ''} · entfernen
                </button>
              ) : (
                <button className="btn" onClick={() => (session ? setWishOpen((o) => !o) : setAskLogin(true))}>
                  ♡ Auf die Wunschliste
                </button>
              )}
            </div>
            {wishOpen && !wish && (
              <form
                className="email-form"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const v = wishPrice.trim() ? Number(wishPrice.replace(',', '.')) : null
                  await addWish(cardId, v != null && !Number.isNaN(v) ? v : null)
                  setWishOpen(false)
                  setWishPrice('')
                }}
              >
                <input className="input" inputMode="decimal" value={wishPrice} onChange={(e) => setWishPrice(e.target.value)} placeholder="Zielpreis in € (optional)" />
                <button className="btn primary" type="submit">
                  Merken
                </button>
              </form>
            )}
            {askLogin && !session && <LoginPanel text="Melde dich an, um Karten in deiner Sammlung oder Wunschliste zu speichern." />}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>Preis bei Cardmarket</h2>
              {cm?.updated && <span className="muted small">Stand {new Date(cm.updated).toLocaleDateString('de-DE')}</span>}
            </div>
            {detailLoading && !detail ? (
              <p className="muted">Lade Preise …</p>
            ) : cm ? (
              <PriceTable cm={cm} />
            ) : isAmbiguous(cardId) ? (
              <p className="muted">
                Für diese Karte ist der Preis unsicher: Unsere Preisquelle ordnet sie derselben Cardmarket-Seite zu wie eine andere Karte. Schau den Preis über den Knopf nach und trag
                ihn bei Bedarf als „Eigener NM-Preis“ ein.
              </p>
            ) : (
              <p className="muted">Für diese Karte gibt es keine Cardmarket-Preise.</p>
            )}
            {card && (
              <a className="btn primary" href={cardmarketLink(cm?.idProduct, card.en ?? card.name, cardId)} target="_blank" rel="noreferrer">
                Bei Cardmarket ansehen (Near Mint) <IconExternal />
              </a>
            )}
            <p className="muted small">
              „Ab“ ist das billigste Angebot in jedem Zustand. Den echten NM-Preis siehst du über den Knopf und kannst ihn in deinem Sammlungseintrag als „Eigener NM-Preis“ speichern.
            </p>
          </section>

          <CardOwners cardId={cardId} />

          <GradingPanel
            key={(gradingItem?.id ?? 'x') + cardId}
            raw={raw}
            cm={cm}
            releaseDate={set?.date}
            item={gradingItem}
            onSavePrices={gradingItem ? async (p) => void (await updateItem(gradingItem.id, { grade_prices: p as Record<string, number> })) : undefined}
          />

          <section className="panel">
            <div className="panel-head">
              <h2>Preisverlauf (Trend)</h2>
            </div>
            <PriceChart cardId={cardId} />
          </section>
        </div>
      </div>

      {dialog && card && (
        <ItemDialog card={card} setName={set?.name} variants={variants} item={dialog.item} onClose={() => setDialog(null)} onAdded={() => navigate('/suche')} />
      )}

      {zoom && full && (
        <div className="lightbox" onClick={() => setZoom(false)} role="dialog" aria-label="Karte in voller Größe">
          <button className="lightbox-close" aria-label="Schließen">
            <IconClose />
          </button>
          <img src={full} alt={card?.name} />
        </div>
      )}
    </div>
  )
}

function Fact({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <div className="fact">
      <span className="muted small">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function PriceTable({ cm }: { cm: CardmarketPrice }) {
  const rows = [
    { label: 'Normal', trend: cm.trend, low: cm.low, avg30: cm.avg30 },
    { label: 'Reverse Holo', trend: cm['trend-holo'], low: cm['low-holo'], avg30: cm['avg30-holo'] },
  ].filter((r) => r.trend || r.low || r.avg30)
  return (
    <table className="price-table">
      <thead>
        <tr>
          <th />
          <th>Trend</th>
          <th>Ab</th>
          <th>Ø 30 Tage</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td>{r.label}</td>
            <td className="strong">{euro(r.trend)}</td>
            <td>{euro(r.low)}</td>
            <td>{euro(r.avg30)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
