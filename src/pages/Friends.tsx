import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { getCardsByIds } from '../lib/data'
import {
  acceptRequest,
  friendIdOf,
  refreshSocial,
  removeFriendship,
  searchUsers,
  sendRequest,
  useSocial,
  type Profile,
} from '../lib/social'
import { useAsync } from '../lib/useAsync'
import { Avatar } from '../components/Avatar'
import { CardImage } from '../components/CardImage'
import { LoginPanel } from '../components/LoginPanel'
import { IconSearch } from '../components/Icons'

export function Friends() {
  const { session, ready } = useAuth()
  const social = useSocial()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Profile[]>([])
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    void refreshSocial()
  }, [])

  useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      const r = q.trim().length >= 2 ? await searchUsers(q) : []
      if (alive) setResults(r)
    }, 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [q])

  const matchIds = useMemo(() => [...new Set(social.matches.map((m) => m.card_id))], [social.matches])
  const { data: cards } = useAsync(() => getCardsByIds(matchIds), [matchIds.join(',')])

  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Freunde</h1>
        <LoginPanel text="Melde dich an, um Freunde zu finden und Karten zu tauschen." />
      </div>
    )
  }

  const me = session.user.id
  const accepted = social.friendships.filter((f) => f.status === 'accepted')
  const incoming = social.friendships.filter((f) => f.status === 'pending' && f.addressee === me)
  const outgoing = social.friendships.filter((f) => f.status === 'pending' && f.requester === me)
  const relation = (id: string) => social.friendships.find((f) => friendIdOf(f, me) === id)

  const theySell = social.matches.filter((m) => m.direction === 'they_sell')
  const iSell = social.matches.filter((m) => m.direction === 'i_sell')

  return (
    <div className="page">
      <header className="hero">
        <div className="friends-head">
          <h1>Freunde</h1>
          <Link to="/konto" className="me-chip">
            <Avatar p={social.me} size={30} />
            <span>@{social.me?.username ?? '…'}</span>
          </Link>
        </div>
        <div className="search-bar">
          <IconSearch />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nutzer suchen (Benutzername)" autoCapitalize="none" />
        </div>
      </header>

      {note && <p className="muted">{note}</p>}

      {q.trim().length >= 2 && (
        <section className="section">
          <h2>Suchergebnisse</h2>
          {results.length === 0 && <p className="muted small">Niemand gefunden.</p>}
          <div className="people">
            {results.map((p) => {
              const r = relation(p.id)
              return (
                <div key={p.id} className="person">
                  <Avatar p={p} />
                  <div className="person-info">
                    <span className="strong">@{p.username}</span>
                    <span className="muted small">{p.display_name}</span>
                  </div>
                  {!r && (
                    <button className="btn small primary" onClick={async () => setNote((await sendRequest(p.id)) ?? `Anfrage an @${p.username} gesendet.`)}>
                      Anfrage senden
                    </button>
                  )}
                  {r?.status === 'pending' && <span className="muted small">Anfrage offen</span>}
                  {r?.status === 'accepted' && (
                    <Link className="btn small" to={`/freunde/${p.username}`}>
                      Ansehen
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {incoming.length > 0 && (
        <section className="section">
          <h2>Freundschaftsanfragen</h2>
          <div className="people">
            {incoming.map((f) => {
              const p = social.profiles.get(f.requester)
              return (
                <div key={f.id} className="person highlight">
                  <Avatar p={p} />
                  <div className="person-info">
                    <span className="strong">@{p?.username ?? 'unbekannt'}</span>
                    <span className="muted small">{p?.display_name}</span>
                  </div>
                  <button className="btn small primary" onClick={() => void acceptRequest(f.id)}>
                    Annehmen
                  </button>
                  <button className="btn small" onClick={() => void removeFriendship(f.id)}>
                    Ablehnen
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {(theySell.length > 0 || iSell.length > 0) && (
        <section className="section">
          <h2>Tausch-Treffer</h2>
          {[
            { list: theySell, title: 'Freunde verkaufen, was auf deiner Wunschliste steht' },
            { list: iSell, title: 'Du verkaufst, was Freunde suchen' },
          ]
            .filter((g) => g.list.length)
            .map((g) => (
              <div key={g.title} className="matches">
                <p className="muted small">{g.title}</p>
                <div className="match-row">
                  {g.list.map((m) => {
                    const c = cards?.get(m.card_id)
                    const p = social.profiles.get(m.friend)
                    return (
                      <Link key={m.friend + m.card_id} to={`/freunde/${p?.username ?? ''}`} className="match">
                        {c && <CardImage card={c.card} />}
                        <span className="small strong">{c?.card.name ?? m.card_id}</span>
                        <span className="muted small">@{p?.username}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
        </section>
      )}

      <section className="section">
        <h2>Deine Freunde ({accepted.length})</h2>
        {accepted.length === 0 && <p className="muted small">Noch keine Freunde. Such oben nach dem Benutzernamen deiner Freunde.</p>}
        <div className="people">
          {accepted.map((f) => {
            const id = friendIdOf(f, me)
            const p = social.profiles.get(id)
            const n = social.matches.filter((m) => m.friend === id).length
            return (
              <Link key={f.id} to={`/freunde/${p?.username ?? ''}`} className="person link">
                <Avatar p={p} />
                <div className="person-info">
                  <span className="strong">@{p?.username ?? 'unbekannt'}</span>
                  <span className="muted small">{p?.display_name}</span>
                </div>
                {n > 0 && <span className="tag hit">{n} Tausch-Treffer</span>}
              </Link>
            )
          })}
        </div>
      </section>

      {outgoing.length > 0 && (
        <section className="section">
          <h2>Gesendete Anfragen</h2>
          <div className="people">
            {outgoing.map((f) => {
              const p = social.profiles.get(f.addressee)
              return (
                <div key={f.id} className="person">
                  <Avatar p={p} />
                  <div className="person-info">
                    <span className="strong">@{p?.username ?? 'unbekannt'}</span>
                    <span className="muted small">wartet auf Antwort</span>
                  </div>
                  <button className="btn small" onClick={() => void removeFriendship(f.id)}>
                    Zurückziehen
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
