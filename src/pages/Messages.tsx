import { Link, useParams } from 'react-router-dom'
import { ChatThread } from './ChatThread'
import { useAuth } from '../lib/auth'
import { conversations, useChat } from '../lib/chat'
import { Avatar } from '../components/Avatar'
import { LoginPanel } from '../components/LoginPanel'

export function timeLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

/** Chat: am PC zweigeteilt (Unterhaltungen links, offener Chat rechts), am Handy nacheinander */
export function Messages() {
  const { username } = useParams()
  const { session, ready } = useAuth()
  const chat = useChat()
  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Nachrichten</h1>
        <LoginPanel text="Melde dich an, um anderen Sammlern zu schreiben." />
      </div>
    )
  }
  const list = conversations(chat)
  return (
    <div className={`page chat-shell ${username ? 'has-thread' : ''}`}>
      <aside className="chat-side">
        <h1 className="chat-side-title">Nachrichten</h1>
        {chat.missing && (
          <p className="error">Der Chat ist noch nicht eingerichtet: Die Datenbank-Erweiterung 004 muss einmal im Supabase SQL Editor laufen.</p>
        )}
        {!chat.loaded && <p className="muted">Lade …</p>}
        {chat.loaded && !chat.missing && list.length === 0 && (
          <div className="empty">
            <p className="muted">
              Noch keine Nachrichten. Öffne eine Karte und schau unter „Wer hat die Karte?“, oder schreib einem Freund über sein Profil.
            </p>
            <Link to="/freunde" className="btn">
              Zu den Freunden
            </Link>
          </div>
        )}
        <ul className="convo-list">
          {list.map((c) => {
            const p = chat.profiles.get(c.other)
            const name = p?.username ?? c.other
            return (
              <li key={c.other}>
                <Link
                  to={`/nachrichten/${encodeURIComponent(name)}`}
                  className={`convo ${c.unread ? 'unread' : ''} ${username && username.toLowerCase() === name.toLowerCase() ? 'active' : ''}`}
                >
                  <Avatar p={p} size={44} />
                  <span className="convo-body">
                    <span className="convo-top">
                      <strong>{p?.username ? '@' + p.username : p?.display_name ?? 'Nutzer'}</strong>
                      <span className="muted small">{timeLabel(c.last.created_at)}</span>
                    </span>
                    <span className="muted small convo-last">
                      {c.last.sender === chat.userId ? 'Du: ' : ''}
                      {c.last.body}
                    </span>
                  </span>
                  {c.unread > 0 && <span className="unread-badge">{c.unread}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </aside>
      <section className="chat-main">
        {username ? (
          <ChatThread key={username} username={username} />
        ) : (
          <div className="chat-empty muted">Wähle links eine Unterhaltung.</div>
        )}
      </section>
    </div>
  )
}
