import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCollection } from '../lib/collection'
import { euro, formatDate, getCardsByIds, type Card, type Product } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardImage } from './CardImage'

/** Alle Promo- und Sonderkarten-IDs der Produkte eines Sets, in Reihenfolge */
export function promoIds(products: Product[]) {
  return [...new Set(products.flatMap((p) => p.promos))]
}

function ProductImage({ p }: { p: Product }) {
  const [failed, setFailed] = useState(false)
  if (!p.img || failed) return <div className="product-img none">{p.type}</div>
  return (
    <div className="product-img">
      <img src={p.img} alt={p.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    </div>
  )
}

/** Reiter „Produkte“ eines Sets */
export function SetProducts({ products, credit }: { products: Product[]; credit: string }) {
  const ids = [...new Set(products.flatMap((p) => [...p.promos, ...(p.cards ?? [])]))]
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])
  const withBoosters = products.filter((p) => p.type !== 'Kampfdeck')
  const others = products.filter((p) => p.type === 'Kampfdeck')
  const list = (ps: Product[]) => (
    <div className="product-grid">
      {ps.map((p) => {
        const extra = [...p.promos, ...(p.cards ?? [])]
        return (
          <article key={p.name} className="product">
            <ProductImage p={p} />
            <div className="product-body">
              <span className="product-type muted small">{p.type}</span>
              <h3>{p.name}</h3>
              <p className="muted small">
                {p.date ? `Erschienen ${formatDate(p.date)}` : 'Datum (deutsch) noch offen'}
                {p.boosters > 0 ? ` · ${p.boosters} ${p.boosters === 1 ? 'Booster' : 'Booster'}` : ''}
              </p>
              {p.uvp != null && <p className="product-uvp">UVP {euro(p.uvp)}</p>}
              <p className="small">{p.contents}</p>
              {p.imgNote && <p className="muted small">{p.imgNote}</p>}
              {extra.length > 0 && (
                <div className="product-promos">
                  {extra.map((id) => {
                    const c = cards?.get(id)
                    if (cards && !c)
                      return (
                        <span key={id} className="product-promo unknown small" title="Noch nicht im Katalog">
                          {id.toUpperCase().replace('-', ' ')} (noch nicht im Katalog)
                        </span>
                      )
                    return (
                      <Link key={id} to={`/karte/${encodeURIComponent(id)}`} className="product-promo" title={c?.card.name}>
                        {c ? <CardImage card={c.card} /> : <span className="card-tile skeleton" />}
                        <span className="small">{c?.card.name ?? id}</span>
                      </Link>
                    )
                  })}
                </div>
              )}
              {p.amazon && (
                <div className="product-links">
                  <a className="btn small" href={p.amazon} target="_blank" rel="noopener noreferrer">
                    Bei Amazon
                  </a>
                  <span className="muted small">oft nur auf Einladung: dort „Einladung anfordern“</span>
                </div>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
  return (
    <>
      <p className="muted small">
        {products.length} Produkte. {credit}
      </p>
      {list(withBoosters)}
      {others.length > 0 && (
        <>
          <h2 className="exp-h">Kampfdecks (ohne Booster)</h2>
          {list(others)}
        </>
      )}
    </>
  )
}

/** Reiter „Promos“: Promokarten aus den Produkten des Sets, eigene farbig, fehlende grau */
export function SetPromos({ products }: { products: Product[] }) {
  const ids = promoIds(products)
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])
  const { items } = useCollection()
  const have = new Set(items.filter((i) => i.status !== 'sold').map((i) => i.card_id))
  const from = (id: string) => products.filter((p) => p.promos.includes(id)).map((p) => p.name)
  const n = ids.filter((id) => have.has(id)).length
  return (
    <>
      <p className="muted small">
        {ids.length} Promos aus den Produkten dieses Sets{items.length ? ` · du hast ${n} von ${ids.length}` : ''}
      </p>
      <div className="card-grid">
        {ids.map((id) => {
          const c = cards?.get(id)
          if (cards && !c) return null
          const card: Card = c?.card ?? { id, n: id.split('-').pop() ?? '', name: id }
          return (
            <Link key={id} to={`/karte/${encodeURIComponent(id)}`} className={`card-tile ${items.length && !have.has(id) ? 'missing' : ''}`}>
              <CardImage key={card.img ?? 'k'} card={card} />
              <div className="card-tile-info">
                <span className="card-tile-name">{card.name}</span>
                <span className="card-tile-num">
                  {c?.set?.abbr || 'Promo'} #{card.n} · {from(id).join(', ')}
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}
