import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { setUsername, useSocial, USERNAME_RE } from '../lib/social'
import { useCollection } from '../lib/collection'
import { LoginPanel } from '../components/LoginPanel'

export function Account() {
  const { session, ready, signOut } = useAuth()
  const { items, wishlist } = useCollection()
  const { me } = useSocial()
  const [name, setName] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Konto</h1>
        <LoginPanel />
      </div>
    )
  }
  const u = session.user
  return (
    <div className="page narrow">
      <h1>Konto</h1>
      <div className="panel">
        <div className="account-head">
          {u.user_metadata?.avatar_url && <img src={u.user_metadata.avatar_url} alt="" className="avatar" referrerPolicy="no-referrer" />}
          <div>
            <div className="strong">{u.user_metadata?.full_name ?? u.email}</div>
            <div className="muted small">{me?.username ? `@${me.username} · ` : ''}{u.email}</div>
          </div>
        </div>
        <form
          className="email-form"
          onSubmit={async (e) => {
            e.preventDefault()
            const err = await setUsername(name)
            setMsg(err ?? 'Benutzername gespeichert.')
            if (!err) setName('')
          }}
        >
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={me?.username ? `@${me.username} – neuen Namen eingeben` : 'Benutzername wählen'} autoCapitalize="none" maxLength={24} />
          <button className="btn" type="submit" disabled={!USERNAME_RE.test(name.trim().toLowerCase())}>
            Ändern
          </button>
        </form>
        {msg && <p className="muted small">{msg}</p>}
        <p className="muted small">
          {items.length} Einträge in der Sammlung · {wishlist.length} auf der Wunschliste. Freunde sehen deine Karten und Wunschliste, aber nie Kaufpreise und Notizen. Einzelne Karten kannst du im Eintrag vor Freunden verbergen.
        </p>
        <button className="btn" onClick={() => void signOut()}>
          Abmelden
        </button>
      </div>
    </div>
  )
}
