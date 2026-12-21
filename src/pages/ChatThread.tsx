import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { blockUser, markRead, sendMessage, useChat } from '../lib/chat'
import { getCardsByIds } from '../lib/data'
import { getProfileByUsername } from '../lib/social'
import { useAsync } from '../lib/useAsync'
import { Avatar } from '../components/Avatar'
import { CardImage } from '../components/CardImage'
import { IconBack } from '../components/Icons'
import { LoginPanel } from '../components/LoginPanel'
import { timeLabel } from './Messages'

export function ChatThread() {
  const { username = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const aboutCard = params.get('karte')
  const { session, ready } = useAuth()
  const chat = useChat()
  const { data: other, loading } = useAsync(() => getProfileByUsername(username), [username, session?.user.id])
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)

  const thread = useMemo(
    () => (other ? chat.messages.filter((m) => m.sender === other.id || m.recipient === other.id) : []),
    [chat.messages, other],
  )
  const cardIds = useMemo(() => [...new Set([...thread.map((m) => m.card_id), aboutCard].filter((x): x is string => !!x))], [thread, aboutCard])
  const { data: cards } = useAsync(() => getCardsByIds(cardIds), [cardIds.join(',')])
  const about = aboutCard ? cards?.get(aboutCard) : undefined

  useEffect(() => {
    if (other) void markRead(other.id)
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [other, thread.length])

  useEffect(() => {
    if (about && !text) setText(`Hallo! Ich interessiere mich für deine Karte „${about.card.name}“ (${about.set?.abbr ?? ''} ${about.card.n}). Würdest du sie verkaufen oder tauschen?`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [about?.card.id])

  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Nachrichten</h1>
        <LoginPanel text="Melde dich an, um anderen Sammlern zu schreiben." />
      </div>
    )
  }
  if (loading && !other) return <div className="page">Lade …</div>
  if (!other) {
    return (
      <div className="page narrow">
        <p className="error">Nutzer @{username} nicht gefunden.</p>
        <Link to="/nachrichten">Zu den Nachrichten</Link>
      </div>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    setErr(null)
    const r = await sendMessage(other.id, text, aboutCard)
    setSending(false)
    if (r) setErr(r)
    else {
      setText('')
      if (aboutCard) setParams({}, { replace: true })
    }
  }

  return (
    <div className="page narrow chat-page">
      <Link to="/nachrichten" className="back">
        <IconBack size={18} /> Nachrichten
      </Link>
      <header className="chat-head">
        <Avatar p={other} size={44} />
        <div>
          <h1>@{other.username}</h1>
          {other.display_name && <p className="muted small">{other.display_name}</p>}
        </div>
        <button
          className="linkish small chat-block"
          onClick={async () => {
            if (!confirmBlock(other.username ?? '')) return
            const r = await blockUser(other.id)
            setErr(r ?? `@${other.username} ist blockiert und kann dir nicht mehr schreiben.`)
          }}
        >
          Blockieren
        </button>
      </header>

      {chat.missing && <p className="error">Der Chat ist noch nicht eingerichtet (Datenbank-Erweiterung 004 fehlt).</p>}

      <div className="chat-log">
        {thread.length === 0 && <p className="muted small">Noch keine Nachrichten. Schreib als Erstes!</p>}
        {thread.map((m) => {
          const mine = m.sender === chat.userId
          const c = m.card_id ? cards?.get(m.card_id) : undefined
          return (
            <div key={m.id} className={mine ? 'bubble mine' : 'bubble'}>
              {c && (
                <Link to={`/karte/${encodeURIComponent(c.card.id)}`} className="bubble-card">
                  <CardImage card={c.card} size="small" />
                  <span>
                    {c.card.name}
                    <br />
                    <span className="muted small">
                      {c.set?.abbr} {c.card.n}
                    </span>
                  </span>
                </Link>
              )}
              <span className="bubble-text">{m.body}</span>
              <span className="bubble-time">
                {timeLabel(m.created_at)}
                {mine && m.read_at ? ' · gelesen' : ''}
              </span>
            </div>
          )
        })}
        <div ref={bottom} />
      </div>

      {about && (
        <div className="chat-about">
          <CardImage card={about.card} size="small" />
          <span className="small">
            Es geht um: <b>{about.card.name}</b>
          </span>
          <button className="linkish small" onClick={() => setParams({}, { replace: true })}>
            entfernen
          </button>
        </div>
      )}
      <form className="chat-form" onSubmit={submit}>
        <textarea
          className="input"
          rows={2}
          maxLength={2000}
          value={text}
          placeholder="Nachricht schreiben …"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <button className="btn primary" disabled={sending || !text.trim()}>
          Senden
        </button>
      </form>
      {err && <p className="muted small">{err}</p>}
      <p className="muted small">Tipp: Bezahl nie per „Freunde und Familie“ an Fremde. Sicherer ist ein Kauf über Cardmarket oder ein Treffen.</p>
    </div>
  )
}

function confirmBlock(name: string) {
  return window.confirm(`@${name} blockieren? Diese Person kann dir dann nicht mehr schreiben und sieht deine Verkaufskarten nicht mehr.`)
}
