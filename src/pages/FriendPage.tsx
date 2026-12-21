import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { STATUS_LABEL, useCollection, VARIANT_LABEL, type Status, type Variant } from '../lib/collection'
import { getCardsByIds } from '../lib/data'
import { friendCollection, friendIdOf, friendWishlist, getProfileByUsername, removeFriendship, useSocial } from '../lib/social'
import { useAsync } from '../lib/useAsync'
import { Avatar } from '../components/Avatar'
import { CardImage } from '../components/CardImage'
import { IconBack } from '../components/Icons'
import { photoUrl } from '../lib/photos'
import { friendFolders } from '../lib/folders'

export function FriendPage() {
  const { username = '' } = useParams()
  const { session } = useAuth()
  const social = useSocial()
  const mine = useCollection()
  const [tab, setTab] = useState<'sammlung' | 'wunsch' | 'ordner'>('sammlung')
  const [openFolder, setOpenFolder] = useState<string | null>(null)

  const { data, loading } = useAsync(async () => {
    const p = await getProfileByUsername(username)
    if (!p) return { p: null, items: [], wish: [] as string[], folders: [] as { id: string; name: string; cards: string[] }[] }
    const [items, wish, folders] = await Promise.all([friendCollection(p.id), friendWishlist(p.id), friendFolders(p.id)])
    return { p, items, wish, folders }
  }, [username, session?.user.id])

  const ids = useMemo(() => [...new Set([...(data?.items ?? []).map((i) => i.card_id), ...(data?.wish ?? [])])], [data])
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])

  const p = data?.p
  const me = session?.user.id ?? ''
  const rel = p ? social.friendships.find((f) => friendIdOf(f, me) === p.id && f.status === 'accepted') : undefined
  const myWish = new Set(mine.wishlist.map((w) => w.card_id))
  const mySell = new Set(mine.items.filter((i) => i.status === 'sell').map((i) => i.card_id))

  if (loading && !data) return <div className="page">Lade …</div>
  if (!p) {
    return (
      <div className="page">
        <p className="error">Nutzer @{username} nicht gefunden.</p>
        <Link to="/freunde">Zu den Freunden</Link>
      </div>
    )
  }

  return (
    <div className="page">
      <Link to="/freunde" className="back">
        <IconBack size={18} /> Freunde
      </Link>
      <header className="profile-head">
        <Avatar p={p} size={64} />
        <div>
          <h1>@{p.username}</h1>
          <p className="muted">{p.display_name}</p>
        </div>
        <Link className="btn small primary" to={`/nachrichten/${encodeURIComponent(p.username ?? '')}`}>
          Nachricht schreiben
        </Link>
        {rel && (
          <button className="btn small danger" onClick={() => void removeFriendship(rel.id)}>
            Freundschaft beenden
          </button>
        )}
      </header>

      {!rel ? (
        <p className="muted">Ihr seid (noch) keine Freunde. Die Sammlung siehst du, sobald die Anfrage angenommen ist.</p>
      ) : (
        <>
          <div className="chips">
            <button className={`chip ${tab === 'sammlung' ? 'active' : ''}`} onClick={() => setTab('sammlung')}>
              Sammlung ({data?.items.length ?? 0})
            </button>
            <button className={`chip ${tab === 'wunsch' ? 'active' : ''}`} onClick={() => setTab('wunsch')}>
              Wunschliste ({data?.wish.length ?? 0})
            </button>
            {(data?.folders.length ?? 0) > 0 && (
              <button
                className={`chip ${tab === 'ordner' ? 'active' : ''}`}
                onClick={() => {
                  setTab('ordner')
                  setOpenFolder(null)
                }}
              >
                Ordner ({data?.folders.length})
              </button>
            )}
          </div>
          {tab === 'ordner' && (
            <div className="chips">
              {data?.folders.map((f) => (
                <button key={f.id} className={`chip ${openFolder === f.id ? 'active' : ''}`} onClick={() => setOpenFolder(f.id)}>
                  {f.name} ({f.cards.length})
                </button>
              ))}
            </div>
          )}
          <div className="card-grid">
            {(tab === 'sammlung' || (tab === 'ordner' && openFolder)) &&
              data?.items.filter((i) => tab === 'sammlung' || data.folders.find((f) => f.id === openFolder)?.cards.includes(i.card_id)).map((i, k) => {
                const c = cards?.get(i.card_id)
                const card = c?.card ?? { id: i.card_id, n: '', name: i.card_id }
                const want = i.status === 'sell' && myWish.has(i.card_id)
                return (
                  <Link key={i.card_id + k} to={`/karte/${encodeURIComponent(i.card_id)}?von=${encodeURIComponent(p.username ?? '')}`} className="card-tile">
                    <div className="tile-wrap">
                      <CardImage card={card} photo={photoUrl(i.photo_path)} />
                      {i.quantity > 1 && <span className="badge qty">×{i.quantity}</span>}
                      {i.status !== 'own' && <span className={`badge status ${i.status}`}>{STATUS_LABEL[i.status as Status]}</span>}
                      {want && <span className="badge match">Auf deiner Wunschliste</span>}
                    </div>
                    <div className="card-tile-info">
                      <span className="card-tile-name">{card.name}</span>
                      <span className="card-tile-num">
                        {c?.set?.abbr || c?.set?.name} #{card.n}
                        {i.variant !== 'normal' ? ` · ${VARIANT_LABEL[i.variant as Variant] ?? i.variant}` : ''}
                        {i.grade != null ? ` · ${i.grade_kind === 'graded' ? (i.grader ?? '') + ' ' : '~'}${i.grade}` : ''}
                      </span>
                    </div>
                  </Link>
                )
              })}
            {tab === 'wunsch' &&
              data?.wish.map((id) => {
                const c = cards?.get(id)
                const card = c?.card ?? { id, n: '', name: id }
                return (
                  <Link key={id} to={`/karte/${encodeURIComponent(id)}?von=${encodeURIComponent(p.username ?? '')}`} className="card-tile">
                    <div className="tile-wrap">
                      <CardImage card={card} />
                      {mySell.has(id) && <span className="badge match">Du verkaufst sie</span>}
                    </div>
                    <div className="card-tile-info">
                      <span className="card-tile-name">{card.name}</span>
                      <span className="card-tile-num">
                        {c?.set?.abbr || c?.set?.name} #{card.n}
                      </span>
                    </div>
                  </Link>
                )
              })}
          </div>
        </>
      )}
    </div>
  )
}
