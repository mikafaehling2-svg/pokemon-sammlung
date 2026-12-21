import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { removeWish, useCollection } from '../lib/collection'
import { euro, getCardsByIds, getPrices } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardImage } from '../components/CardImage'
import { LoginPanel } from '../components/LoginPanel'

export function Wishlist() {
  const { session, ready } = useAuth()
  const { wishlist, loading } = useCollection()
  const ids = useMemo(() => wishlist.map((w) => w.card_id), [wishlist])
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])
  const { data: prices } = useAsync(getPrices, [])

  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Wunschliste</h1>
        <LoginPanel />
      </div>
    )
  }

  return (
    <div className="page">
      <header className="hero">
        <h1>Wunschliste</h1>
        <p className="muted">
          {wishlist.length} Karten · Zielpreise zusammen {euro(wishlist.reduce((a, w) => a + (w.target_price ?? 0), 0))}
        </p>
      </header>
      {loading && <p className="muted">Lade …</p>}
      {!loading && wishlist.length === 0 && (
        <div className="empty">
          <p className="muted">Noch nichts auf der Wunschliste. Öffne eine Karte und tippe auf „Auf die Wunschliste“.</p>
          <Link to="/suche" className="btn primary">
            Karte suchen
          </Link>
        </div>
      )}
      <div className="wish-list">
        {wishlist.map((w) => {
          const c = cards?.get(w.card_id)
          const card = c?.card ?? { id: w.card_id, n: '', name: w.card_id }
          const now = prices?.p[w.card_id]?.[0] ?? null
          const hit = now != null && w.target_price != null && now <= w.target_price
          return (
            <div key={w.id} className={`wish-row ${hit ? 'hit' : ''}`}>
              <Link to={`/karte/${encodeURIComponent(w.card_id)}`} className="wish-thumb">
                <CardImage card={card} />
              </Link>
              <div className="wish-info">
                <Link to={`/karte/${encodeURIComponent(w.card_id)}`} className="strong">
                  {card.name}
                </Link>
                <span className="muted small">
                  {c?.set?.name} #{card.n}
                </span>
                <span>
                  Aktuell <b>{euro(now)}</b> · Ziel {euro(w.target_price)}
                  {hit && <span className="tag hit">Unter Zielpreis!</span>}
                </span>
              </div>
              <button className="btn small" onClick={() => void removeWish(w.id)}>
                Entfernen
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
