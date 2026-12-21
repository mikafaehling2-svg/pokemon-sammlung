import { useState } from 'react'
import { Link } from 'react-router-dom'
import { sendMessage } from '../lib/chat'
import { getProfileByUsername } from '../lib/social'
import { useAsync } from '../lib/useAsync'
import { Avatar } from './Avatar'

/** Unter dem Kartenbild, wenn man über das Profil eines Freundes kommt: Nachricht zu genau dieser Karte */
export function FriendCardMessage({ username, cardId, cardName }: { username: string; cardId: string; cardName: string }) {
  const { data: friend } = useAsync(() => getProfileByUsername(username), [username])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!friend) return null
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await sendMessage(friend.id, text, cardId)
    setBusy(false)
    if (r) setError(r)
    else {
      setText('')
      setSent(true)
    }
  }
  return (
    <div className="panel friend-msg">
      <div className="friend-msg-head">
        <Avatar p={friend} size={28} />
        <span className="small">
          Nachricht an <b>@{friend.username}</b> zu „{cardName}“
        </span>
      </div>
      {sent ? (
        <p className="small">
          Gesendet. Die Karte ist in der Nachricht markiert.{' '}
          <Link to={`/nachrichten/${encodeURIComponent(friend.username ?? '')}`}>Zum Chat</Link> ·{' '}
          <button className="linkish small" onClick={() => setSent(false)}>
            Noch eine schreiben
          </button>
        </p>
      ) : (
        <form className="chat-form" onSubmit={send}>
          <textarea
            className="input"
            rows={2}
            maxLength={2000}
            value={text}
            placeholder={`z. B. Würdest du ${cardName} tauschen?`}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
          />
          <button className="btn primary" disabled={busy || !text.trim()}>
            Senden
          </button>
        </form>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
