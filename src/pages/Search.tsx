import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getSearchIndex, getSetCards, getSets, norm, type Card, type SearchEntry, type SetInfo } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardGrid } from '../components/CardGrid'
import { IconCamera, IconSearch } from '../components/Icons'
import { Scanner } from '../components/Scanner'

const MAX = 150

/**
 * Sucht nach Name (deutsch und englisch) und nach dem Code unten links,
 * z. B. „MEG 107“, „107/132“ oder „sv03.5 151“.
 */
export function search(q: string, index: SearchEntry[], sets: SetInfo[]) {
  const words = q.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const byAbbr = new Map<string, Set<string>>()
  for (const s of sets) {
    for (const k of [s.abbr, s.id]) {
      if (!k) continue
      const key = norm(k)
      if (!byAbbr.has(key)) byAbbr.set(key, new Set())
      byAbbr.get(key)!.add(s.id)
    }
  }
  let setFilter: Set<string> | undefined
  let numFilter: string | undefined
  const nameWords: string[] = []
  for (const w of words) {
    const nw = norm(w)
    const num = w.match(/^#?([a-z]*\d+[a-z]*)(\/\d+)?$/i)
    if (byAbbr.has(nw) && !setFilter) setFilter = byAbbr.get(nw)
    else if (num) numFilter = norm(num[1]).replace(/^([a-z]*)0+(\d)/, '$1$2')
    else nameWords.push(nw)
  }
  const out: SearchEntry[] = []
  for (const e of index) {
    const [id, name, n, en] = e
    if (setFilter && !setFilter.has(id.slice(0, id.lastIndexOf('-')))) continue
    if (numFilter && norm(n).replace(/^([a-z]*)0+(\d)/, '$1$2') !== numFilter) continue
    if (nameWords.length) {
      const hay = norm(name) + ' ' + norm(en ?? '')
      if (!nameWords.every((w) => hay.includes(w))) continue
    }
    out.push(e)
  }
  return out
}

export function Search() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [scan, setScan] = useState(params.get('scan') === '1')
  const { data } = useAsync(async () => {
    const [index, sets] = await Promise.all([getSearchIndex(), getSets()])
    return { index, sets, setById: new Map(sets.map((s) => [s.id, s])) }
  }, [])

  const results = useMemo(() => (data ? search(q, data.index, data.sets) : []), [q, data])
  const shown: Card[] = useMemo(() => results.slice(0, MAX).map(([id, name, n, en]) => ({ id, name, n, en })), [results])

  return (
    <div className="page">
      <header className="hero compact">
        <h1>Suche</h1>
        <form
          className="search-bar"
          onSubmit={(e) => {
            e.preventDefault()
            setParams(q ? { q } : {}, { replace: true })
          }}
        >
          <IconSearch />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
            }}
            placeholder="Name oder Code, z. B. „Glurak“, „MEG 107“, „107/132“"
          />
          <button type="button" className="scan-btn" onClick={() => setScan(true)} aria-label="Karte mit der Kamera scannen" title="Karte scannen">
            <IconCamera />
          </button>
        </form>
        {scan && <Scanner onClose={() => setScan(false)} />}
      </header>
      {!data && <p className="muted">Lade Suchindex …</p>}
      {data && q.trim() && (
        <p className="muted small">
          {results.length === 0 ? 'Keine Karte gefunden.' : `${results.length.toLocaleString('de-DE')} Treffer${results.length > MAX ? `, die ersten ${MAX} werden gezeigt` : ''}`}
        </p>
      )}
      {data && <SearchResults cards={shown} setById={data.setById} />}
    </div>
  )
}

function SearchResults({ cards, setById }: { cards: Card[]; setById: Map<string, SetInfo> }) {
  // Bildpfade stehen nicht im Suchindex; sie kommen aus den (gecachten) Set-Dateien der Treffer.
  const setIds = useMemo(() => [...new Set(cards.map((c) => c.id.slice(0, c.id.lastIndexOf('-'))))], [cards])
  const { data: imgs } = useAsync(async () => {
    const map = new Map<string, string | undefined>()
    await Promise.all(
      setIds.map(async (sid) => {
        for (const c of await getSetCards(sid)) map.set(c.id, c.img)
      }),
    )
    return map
  }, [setIds.join(',')])
  // Erst zeigen, wenn die Bildpfade zu genau diesen Treffern geladen sind (sonst fehlen Bilder beim Tippen).
  const ready = imgs && cards.every((c) => imgs.has(c.id))
  if (!ready) {
    return <div className="card-grid">{cards.slice(0, 12).map((c) => <div key={c.id} className="card-tile skeleton" />)}</div>
  }
  const withImg = cards.map((c) => ({ ...c, img: imgs.get(c.id) }))
  return (
    <CardGrid
      cards={withImg}
      setLabel={(c) => {
        const s = setById.get(c.id.slice(0, c.id.lastIndexOf('-')))
        return s ? s.abbr || s.name : undefined
      }}
    />
  )
}
