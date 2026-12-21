import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatDate, getSets, setLogoCandidates, setSymbol, type SetInfo } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { IconSearch } from '../components/Icons'

export function Catalog() {
  const { data: sets, error } = useAsync(getSets, [])
  const [serie, setSerie] = useState<string>('alle')
  const [q, setQ] = useState('')
  const navigate = useNavigate()

  const series = useMemo(() => {
    const seen = new Map<string, string>()
    for (const s of sets ?? []) if (!seen.has(s.serie)) seen.set(s.serie, s.serieName)
    return [...seen]
  }, [sets])

  const shown = (sets ?? []).filter((s) => serie === 'alle' || s.serie === serie)

  return (
    <div className="page">
      <header className="hero">
        <h1>Kartenkatalog</h1>
        <p className="muted">
          {sets ? `${sets.length} Sets · ${sets.reduce((a, s) => a + s.total, 0).toLocaleString('de-DE')} Karten seit 1999` : 'Lade Katalog …'}
        </p>
        <form
          className="search-bar"
          onSubmit={(e) => {
            e.preventDefault()
            if (q.trim()) navigate(`/suche?q=${encodeURIComponent(q.trim())}`)
          }}
        >
          <IconSearch />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Karte suchen: Name oder Code, z. B. „Glurak“ oder „MEG 107“" />
        </form>
      </header>

      {error ? <p className="error">Der Katalog konnte nicht geladen werden.</p> : null}

      <div className="chips" role="tablist">
        <button className={`chip ${serie === 'alle' ? 'active' : ''}`} onClick={() => setSerie('alle')}>
          Alle
        </button>
        {series.map(([id, name]) => (
          <button key={id} className={`chip ${serie === id ? 'active' : ''}`} onClick={() => setSerie(id)}>
            {name}
          </button>
        ))}
      </div>

      <div className="set-grid">
        {!sets && Array.from({ length: 12 }, (_, i) => <div key={i} className="set-tile skeleton" />)}
        {shown.map((s) => (
          <SetTile key={s.id} s={s} />
        ))}
      </div>
    </div>
  )
}

function SetTile({ s }: { s: SetInfo }) {
  const candidates = setLogoCandidates(s)
  const [attempt, setAttempt] = useState(0)
  const logo = candidates[attempt]
  const symbol = setSymbol(s)
  return (
    <Link to={`/set/${encodeURIComponent(s.id)}`} className="set-tile">
      <div className="set-logo">
        {logo ? <img src={logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setAttempt((a) => a + 1)} /> : <span className="set-logo-text">{s.abbr || s.name.slice(0, 3)}</span>}
      </div>
      <div className="set-meta">
        <span className="set-name">
          {symbol && <img className="set-symbol" src={symbol} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />}
          {s.name}
        </span>
        <span className="muted small">
          {s.abbr && <b className="abbr">{s.abbr}</b>} {formatDate(s.date)} · {s.total} Karten
          {s.lang === 'en' && <span className="tag">EN</span>}
        </span>
      </div>
    </Link>
  )
}
