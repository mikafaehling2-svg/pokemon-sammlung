import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCollection } from '../lib/collection'
import { getSetCards, getSets, getVariants, setIdOf, setLogoCandidates, type SetInfo } from '../lib/data'
import { useAsync } from '../lib/useAsync'

const VAR_LETTER: Record<string, string> = { normal: 'n', reverse: 'r', holo: 'h', firstEdition: 'f', promo: 'n' }

/** Reiter „Sets“ der Sammlung: Fortschritt je Set */
export function SetProgress() {
  const { items } = useCollection()
  const { data: sets } = useAsync(getSets, [])
  const [all, setAll] = useState(false)
  const [master, setMaster] = useState(() => localStorage.getItem('set-ansicht') === 'master')
  const toggleMaster = (v: boolean) => {
    setMaster(v)
    localStorage.setItem('set-ansicht', v ? 'master' : 'set')
  }
  const { data: variants } = useAsync(getVariants, [])
  // je Set: Karte -> vorhandene Varianten
  const owned = useMemo(() => {
    const m = new Map<string, Map<string, Set<string>>>()
    for (const i of items) {
      if (i.status === 'sold') continue
      const sid = setIdOf(i.card_id)
      if (!m.has(sid)) m.set(sid, new Map())
      const cm = m.get(sid)!
      if (!cm.has(i.card_id)) cm.set(i.card_id, new Set())
      cm.get(i.card_id)!.add(VAR_LETTER[i.variant] ?? 'n')
    }
    return m
  }, [items])
  // Master-Set braucht die Kartenliste der angefangenen Sets (für die Gesamtzahl der Varianten)
  const sids = [...owned.keys()].sort().join(',')
  const { data: masterTotals } = useAsync(async () => {
    if (!master || !variants) return null
    const out = new Map<string, number>()
    const list = all ? (sets ?? []).map((s) => s.id) : [...owned.keys()]
    await Promise.all(list.map(async (sid) => out.set(sid, (await getSetCards(sid)).reduce((a, c) => a + (variants[c.id] || 'n').length, 0))))
    return out
  }, [master, variants, sids, all, sets])
  const haveOf = (sid: string) => {
    const cm = owned.get(sid)
    if (!cm) return 0
    if (!master) return cm.size
    let n = 0
    for (const [cid, v] of cm) {
      const vs = variants?.[cid] || 'n'
      n += vs.split('').filter((ch) => v.has(ch) || (v.has('n') && ch === vs[0])).length
    }
    return n
  }
  const list = (sets ?? []).filter((s) => all || owned.has(s.id)).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  return (
    <>
      <div className="filter-row">
        <span className="muted small">
          {owned.size} {owned.size === 1 ? 'Set' : 'Sets'} angefangen
        </span>
        <label className="check small">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Auch Sets ohne Karten zeigen
        </label>
        <span className="seg small-seg">
          <button className={!master ? 'on' : ''} onClick={() => toggleMaster(false)}>
            Set
          </button>
          <button className={master ? 'on' : ''} onClick={() => toggleMaster(true)}>
            Master-Set
          </button>
        </span>
      </div>
      {list.length === 0 && <p className="muted">Noch keine Karten in der Sammlung.</p>}
      <div className="set-progress-list">
        {list.map((s) => (
          <SetRow key={s.id} s={s} have={haveOf(s.id)} total={master ? (masterTotals?.get(s.id) ?? s.total) : s.total} />
        ))}
      </div>
    </>
  )
}

function SetRow({ s, have, total }: { s: SetInfo; have: number; total: number }) {
  const [tryLogo, setTryLogo] = useState(0)
  const logo = setLogoCandidates(s)[tryLogo]
  const pct = total ? Math.min(100, (have / total) * 100) : 0
  return (
    <Link to={`/sammlung/set/${encodeURIComponent(s.id)}`} className={`set-progress ${have ? '' : 'empty'}`}>
      <div className="set-progress-logo">{logo && <img src={logo} alt="" referrerPolicy="no-referrer" onError={() => setTryLogo((t) => t + 1)} />}</div>
      <div className="set-progress-body">
        <div className="set-progress-top">
          <span className="strong">{s.name}</span>
          <span className="muted small">
            {have} / {total}
            {have === total && have > 0 ? ' · komplett' : ''}
          </span>
        </div>
        <div className="bar">
          <span style={{ width: `${pct}%` }} />
        </div>
        <span className="muted small">
          {s.abbr ? `${s.abbr} · ` : ''}
          {s.serieName}
        </span>
      </div>
    </Link>
  )
}
