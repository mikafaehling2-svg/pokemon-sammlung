import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { STATUS_LABEL, VARIANT_LABEL, type Status, type Variant } from '../lib/collection'
import { getCardsByIds } from '../lib/data'
import { photoUrl } from '../lib/photos'
import { getPublicProfile } from '../lib/social'
import { useAsync } from '../lib/useAsync'
import { Avatar } from '../components/Avatar'
import { CardImage } from '../components/CardImage'

/** Öffentliches Profil unter #/u/<name> – für jeden mit dem Link sichtbar, auch ohne Anmeldung. */
export function PublicProfile() {
  const { username = '' } = useParams()
  const { session } = useAuth()
  const [tab, setTab] = useState<'sammlung' | 'wunsch'>('sammlung')
  const { data, loading } = useAsync(() => getPublicProfile(username), [username])
  const p = data?.p
  const ids = useMemo(() => [...new Set([...(p?.items ?? []).map((i) => i.card_id), ...(p?.wish ?? [])])], [p])
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])

  if (loading && !data) return <div className="page">Lade …</div>
  if (!p) {
    return (
      <div className="page narrow">
        <p className="error">{data?.error === 'missing' ? 'Öffentliche Profile sind noch nicht eingerichtet.' : `@${username} hat kein öffentliches Profil.`}</p>
        <Link to="/">Zum Katalog</Link>
      </div>
    )
  }

  const tile = (id: string, k: string, extra?: { photo?: string | null; qty?: number; status?: string; sub?: string }) => {
    const c = cards?.get(id)
    const card = c?.card ?? { id, n: '', name: id }
    return (
      <Link key={k} to={`/karte/${encodeURIComponent(id)}`} className="card-tile">
        <div className="tile-wrap">
          <CardImage card={card} photo={photoUrl(extra?.photo)} />
          {extra?.qty && extra.qty > 1 && <span className="badge qty">×{extra.qty}</span>}
          {extra?.status && extra.status !== 'own' && <span className={`badge status ${extra.status}`}>{STATUS_LABEL[extra.status as Status]}</span>}
        </div>
        <div className="card-tile-info">
          <span className="card-tile-name">{card.name}</span>
          <span className="card-tile-num">
            {c?.set?.abbr || c?.set?.name} #{card.n}
            {extra?.sub ?? ''}
          </span>
        </div>
      </Link>
    )
  }

  return (
    <div className="page">
      <header className="profile-head">
        <Avatar p={p} size={64} />
        <div>
          <h1>@{p.username}</h1>
          <p className="muted">{p.display_name}</p>
        </div>
        {session ? (
          <Link className="btn small primary" to={`/nachrichten/${encodeURIComponent(p.username)}`}>
            Nachricht schreiben
          </Link>
        ) : (
          <Link className="btn small" to="/konto">
            Eigene Sammlung anlegen
          </Link>
        )}
      </header>
      <div className="chips">
        <button className={`chip ${tab === 'sammlung' ? 'active' : ''}`} onClick={() => setTab('sammlung')}>
          Sammlung ({p.items.length})
        </button>
        <button className={`chip ${tab === 'wunsch' ? 'active' : ''}`} onClick={() => setTab('wunsch')}>
          Wunschliste ({p.wish.length})
        </button>
      </div>
      {tab === 'sammlung' && p.items.length === 0 && <p className="muted">Noch keine Karten öffentlich.</p>}
      {tab === 'wunsch' && p.wish.length === 0 && <p className="muted">Die Wunschliste ist nicht öffentlich.</p>}
      <div className="card-grid">
        {tab === 'sammlung' &&
          p.items.map((i, k) =>
            tile(i.card_id, i.card_id + k, {
              photo: i.photo_path,
              qty: i.quantity,
              status: i.status,
              sub:
                (i.variant !== 'normal' ? ` · ${VARIANT_LABEL[i.variant as Variant] ?? i.variant}` : '') +
                (i.grade != null ? ` · ${i.grade_kind === 'graded' ? (i.grader ?? '') + ' ' : '~'}${i.grade}` : ''),
            }),
          )}
        {tab === 'wunsch' && p.wish.map((id) => tile(id, id))}
      </div>
    </div>
  )
}
