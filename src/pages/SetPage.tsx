import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDate, getSet, getSetCards, norm, setLogoCandidates } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardGrid } from '../components/CardGrid'
import { IconBack } from '../components/Icons'

export function SetPage() {
  const { setId = '' } = useParams()
  const { data } = useAsync(async () => {
    const [set, cards] = await Promise.all([getSet(setId), getSetCards(setId)])
    return { set, cards }
  }, [setId])
  const [q, setQ] = useState('')

  const set = data?.set
  const nq = norm(q)
  const cards = (data?.cards ?? []).filter((c) => !nq || norm(c.name).includes(nq) || norm(c.en ?? '').includes(nq) || norm(c.n) === nq)
  const [logoTry, setLogoTry] = useState(0)
  const logo = set ? setLogoCandidates(set)[logoTry] : undefined

  return (
    <div className="page">
      <Link to="/" className="back">
        <IconBack size={18} /> Katalog
      </Link>
      <header className="set-header">
        {logo && <img src={logo} alt="" className="set-header-logo" referrerPolicy="no-referrer" onError={() => setLogoTry((t) => t + 1)} />}
        <div>
          <h1>{set?.name ?? '…'}</h1>
          {set && (
            <p className="muted">
              {set.serieName} · {formatDate(set.date)} · {set.official} + {Math.max(0, set.total - set.official)} Karten
              {set.abbr && <> · Kürzel <b className="abbr">{set.abbr}</b></>}
              {set.lang === 'en' && ' · nur englisch erschienen'}
            </p>
          )}
        </div>
      </header>
      <div className="filter-row">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="In diesem Set suchen (Name oder Nummer)" />
        <span className="muted small">{cards.length} Karten</span>
      </div>
      {!data ? <div className="card-grid">{Array.from({ length: 18 }, (_, i) => <div key={i} className="card-tile skeleton" />)}</div> : <CardGrid cards={cards} />}
    </div>
  )
}
