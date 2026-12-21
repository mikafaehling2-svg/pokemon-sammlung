import { useMemo, useState } from 'react'
import { euro, formatDate } from '../lib/data'
import { getMarkt, type Product, type Release } from '../lib/markt'
import { useAsync } from '../lib/useAsync'

const today = () => new Date().toISOString().slice(0, 10)

function daysUntil(iso: string) {
  const d = new Date(iso.length === 7 ? iso + '-01' : iso)
  return Math.round((d.getTime() - new Date(today()).getTime()) / 86400000)
}

function releaseDate(iso: string) {
  if (iso.length === 7) {
    const [y, m] = iso.split('-')
    return new Date(+y, +m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
  }
  return formatDate(iso)
}

function ReleaseRow({ r }: { r: Release }) {
  const days = daysUntil(r.date)
  const when = days === 0 ? 'heute' : days === 1 ? 'morgen' : days > 1 && r.date.length > 7 ? `in ${days} Tagen` : ''
  return (
    <li className="release">
      <div className="release-date">
        <strong>{releaseDate(r.date)}</strong>
        {when && <span className="muted small">{when}</span>}
      </div>
      <div className="release-body">
        <div>
          <strong>{r.name}</strong> <span className="tag">{r.type}</span>
        </div>
        {r.note && <p className="muted small">{r.note}</p>}
      </div>
      {r.source && (
        <a className="muted small" href={r.source} target="_blank" rel="noreferrer">
          Quelle
        </a>
      )}
    </li>
  )
}

function bestOf(p: Product) {
  return p.offers.find((o) => o.ship === 'inkl') ?? p.offers[0]
}

function Trend({ p }: { p: Product }) {
  const best = bestOf(p)
  if (!best || p.prev_best == null || p.prev_best === best.price) return null
  const down = best.price < p.prev_best
  return (
    <span className={down ? 'trend down' : 'trend up'} title={`vorher ${euro(p.prev_best)}`}>
      {down ? '▼' : '▲'} {euro(Math.abs(best.price - p.prev_best))}
    </span>
  )
}

function ProductCard({ p }: { p: Product }) {
  const [open, setOpen] = useState(false)
  const best = bestOf(p)
  const shown = open ? p.offers : p.offers.slice(0, 3)
  return (
    <li className="product">
      <div className="product-head">
        <div className="offer-body">
          <strong>{p.product}</strong>
          <span className="muted small">
            {p.offers.length} {p.offers.length === 1 ? 'Shop' : 'Shops'} mit Lagerbestand
            {p.uvp ? ` · Pokémon Center ${euro(p.uvp)}` : ''}
          </span>
        </div>
        <div className="offer-price">
          <span className="muted small">ab</span>
          <strong>{best ? euro(best.price) : '–'}</strong>
          <Trend p={p} />
        </div>
      </div>
      <ul className="shop-list">
        {shown.map((o) => (
          <li key={o.shop}>
            <a href={o.url} target="_blank" rel="noreferrer">
              <span>{o.shop}</span>
              <span className="shop-price">
                {euro(o.price)}
                <span className="muted small">{o.ship === 'inkl' ? ' inkl. Versand' : ' zzgl. Versand'}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="product-foot">
        {p.offers.length > 3 && (
          <button className="linkish small" onClick={() => setOpen(!open)}>
            {open ? 'Weniger anzeigen' : `Alle ${p.offers.length} Shops`}
          </button>
        )}
        {p.uvp_src && <span className="muted small">Offizieller Preis: {p.uvp_src}</span>}
        {p.page && (
          <a className="muted small" href={p.page} target="_blank" rel="noreferrer">
            Preisvergleich
          </a>
        )}
      </div>
    </li>
  )
}

export function Markt() {
  const { data, error } = useAsync(getMarkt, [])
  const [tab, setTab] = useState<'releases' | 'offers'>('releases')
  const [kind, setKind] = useState('Alle')

  const upcoming = useMemo(() => {
    if (!data) return []
    const t = today()
    return data.releases
      .filter((r) => (r.date.length === 7 ? r.date >= t.slice(0, 7) : r.date >= t))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [data])

  const kinds = useMemo(() => ['Alle', ...new Set((data?.products ?? []).map((p) => p.kind))], [data])
  const products = useMemo(
    () => (data?.products ?? []).filter((p) => p.offers.length > 0 && (kind === 'Alle' || p.kind === kind)),
    [data, kind],
  )

  return (
    <div className="page">
      <header className="hero">
        <h1>Markt</h1>
        <p className="muted">Neuerscheinungen in Deutschland und die besten Preise für versiegelte Produkte.</p>
      </header>

      <div className="chips">
        <button className={tab === 'releases' ? 'chip active' : 'chip'} onClick={() => setTab('releases')}>
          Neuerscheinungen
        </button>
        <button className={tab === 'offers' ? 'chip active' : 'chip'} onClick={() => setTab('offers')}>
          Angebote
        </button>
      </div>

      {!!error && <p className="muted">Die Marktdaten konnten nicht geladen werden.</p>}
      {!data && !error && <p className="muted">Lade …</p>}

      {data && tab === 'releases' && (
        <section className="panel">
          <div className="panel-head">
            <h2>Was als Nächstes kommt</h2>
            <span className="muted small">Stand {formatDate(data.releases_upd)} · alle 3 Tage neu</span>
          </div>
          {upcoming.length === 0 ? (
            <p className="muted">Gerade sind keine Termine bekannt.</p>
          ) : (
            <ul className="release-list">
              {upcoming.map((r) => (
                <ReleaseRow key={r.date + r.name} r={r} />
              ))}
            </ul>
          )}
        </section>
      )}

      {data && tab === 'offers' && (
        <>
          <div className="chips">
            {kinds.map((k) => (
              <button key={k} className={kind === k ? 'chip active' : 'chip'} onClick={() => setKind(k)}>
                {k}
              </button>
            ))}
          </div>
          <section className="panel">
            <div className="panel-head">
              <h2>Bestpreise, deutsch</h2>
              <span className="muted small">Stand {formatDate(data.offers_upd)} · täglich neu</span>
            </div>
            {products.length === 0 ? (
              <p className="muted">Noch keine Angebote erfasst.</p>
            ) : (
              <ul className="product-list">
                {products.map((p) => (
                  <ProductCard key={p.product} p={p} />
                ))}
              </ul>
            )}
            {data.offer_sources && (
              <p className="muted small">
                Quellen:{' '}
                {data.offer_sources.map((q, i) => (
                  <span key={q.name}>
                    {i > 0 && ' · '}
                    <a href={q.url} target="_blank" rel="noreferrer" title={q.note}>
                      {q.name}
                    </a>
                  </span>
                ))}
              </p>
            )}
            <p className="muted small">
              Nur Shops mit Lagerbestand. Prüf den Preis vor dem Kauf im Shop, er kann sich seit dem
              letzten Abruf geändert haben.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
