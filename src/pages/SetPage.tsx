import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { formatDate, getProducts, getSet, getSetCards, norm, setLogoCandidates } from '../lib/data'
import { promoIds, SetProducts, SetPromos } from '../components/SetProducts'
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
  const { data: productData } = useAsync(getProducts, [])
  const products = productData?.sets[setId] ?? []
  const promos = promoIds(products)
  const [params, setParams] = useSearchParams()
  const reiter = (products.length ? (params.get('reiter') ?? 'karten') : 'karten') as 'karten' | 'produkte' | 'promos'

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
      {products.length > 0 && (
        <div className="view-tabs" role="tablist">
          {(
            [
              ['karten', 'Karten'],
              ['produkte', `Produkte (${products.length})`],
              ['promos', `Promos (${promos.length})`],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={reiter === k} className={reiter === k ? 'on' : ''} onClick={() => setParams(k === 'karten' ? {} : { reiter: k }, { replace: true })}>
              {label}
            </button>
          ))}
        </div>
      )}
      {reiter === 'produkte' && <SetProducts products={products} credit={productData?.credit ?? ''} />}
      {reiter === 'promos' && <SetPromos products={products} />}
      {reiter === 'karten' && (
      <>
      <div className="filter-row">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="In diesem Set suchen (Name oder Nummer)" />
        <span className="muted small">{cards.length} Karten</span>
      </div>
      {!data ? <div className="card-grid">{Array.from({ length: 18 }, (_, i) => <div key={i} className="card-tile skeleton" />)}</div> : <CardGrid cards={cards} />}
      </>
      )}
    </div>
  )
}
