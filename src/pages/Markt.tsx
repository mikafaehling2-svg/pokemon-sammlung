import { useMemo, useState } from 'react'
import { euro, formatDate } from '../lib/data'
import { getMarkt, type Offer, type Release } from '../lib/markt'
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

function Trend({ o }: { o: Offer }) {
  if (o.prev == null || o.prev === o.price) return null
  const down = o.price < o.prev
  return (
    <span className={down ? 'trend down' : 'trend up'} title={`vorher ${euro(o.prev)}`}>
      {down ? '▼' : '▲'} {euro(Math.abs(o.price - o.prev))}
    </span>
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

  const kinds = useMemo(() => ['Alle', ...new Set((data?.offers ?? []).map((o) => o.kind))], [data])
  const offers = useMemo(
    () =>
      (data?.offers ?? [])
        .filter((o) => kind === 'Alle' || o.kind === kind)
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.price - b.price),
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
            {offers.length === 0 ? (
              <p className="muted">Noch keine Angebote erfasst.</p>
            ) : (
              <ul className="offer-list">
                {offers.map((o) => (
                  <li key={o.product + o.shop} className="offer">
                    <div className="offer-body">
                      <strong>{o.product}</strong>
                      <span className="muted small">
                        {o.kind} · {o.shop}
                        {o.source && o.source !== o.shop ? ` · gefunden über ${o.source}` : ''}
                      </span>
                    </div>
                    <div className="offer-price">
                      <strong>{euro(o.price)}</strong>
                      <Trend o={o} />
                      {o.uvp ? <span className="muted small">UVP {euro(o.uvp)}</span> : null}
                    </div>
                    <a className="btn small" href={o.url} target="_blank" rel="noreferrer">
                      Zum Angebot
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted small">
              Preise inkl. Versand, soweit der Shop ihn angibt. Prüf den Preis vor dem Kauf im Shop, er kann sich seit dem
              letzten Abruf geändert haben.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
