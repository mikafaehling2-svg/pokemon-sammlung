import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { setUsername, updateProfile, useSocial, USERNAME_RE } from '../lib/social'
import { setAllPublic, useCollection } from '../lib/collection'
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
      <PublicSettings />
    </div>
  )
}

/** Öffentliches Profil: an/aus, Link teilen, welche Karten sichtbar sind */
function PublicSettings() {
  const { me } = useSocial()
  const { items, wishlist } = useCollection()
  const [msg, setMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  if (!me) return null
  const link = `${window.location.origin}${import.meta.env.BASE_URL}#/u/${me.username ?? ''}`
  const shownItems = items.filter((i) => i.is_public && i.status !== 'sold').length
  const shownWish = wishlist.filter((w) => w.is_public).length
  const run = async (f: () => Promise<unknown>) => {
    setMsg(null)
    try {
      const r = await f()
      if (typeof r === 'string' && r) setMsg(r)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <div className="panel">
      <h2>Öffentliches Profil</h2>
      <p className="muted small">
        Mit dem Link kann jeder deine ausgewählten Karten und deine Wunschliste sehen, auch ohne Konto. Kaufpreise, Notizen und verkaufte Karten sind nie sichtbar.
      </p>
      {!me.username ? (
        <p className="muted small">Wähle zuerst oben einen Benutzernamen.</p>
      ) : (
        <>
          <label className="check">
            <input type="checkbox" checked={me.is_public} onChange={(e) => void run(() => updateProfile({ is_public: e.target.checked }))} />
            Profil öffentlich
          </label>
          {me.is_public && (
            <div className="share-link">
              <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
              <button
                className="btn small"
                onClick={() =>
                  void navigator.clipboard?.writeText(link).then(() => {
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  })
                }
              >
                {copied ? 'Kopiert' : 'Kopieren'}
              </button>
              <a className="btn small" href={link} target="_blank" rel="noreferrer">
                Ansehen
              </a>
            </div>
          )}
          <p className="small">
            Sichtbar: {shownItems} von {items.filter((i) => i.status !== 'sold').length} Karten · {shownWish} von {wishlist.length} Wünschen. Einzelne Karten stellst du im Eintrag mit „Im öffentlichen Profil zeigen“ ein.
          </p>
          <div className="btn-row">
            <button className="btn small" onClick={() => void run(() => setAllPublic('collection_items', true))}>
              Alle Karten zeigen
            </button>
            <button className="btn small" onClick={() => void run(() => setAllPublic('collection_items', false))}>
              Keine Karten zeigen
            </button>
            <button className="btn small" onClick={() => void run(() => setAllPublic('wishlist_items', shownWish < wishlist.length))}>
              {shownWish < wishlist.length ? 'Wunschliste zeigen' : 'Wunschliste verbergen'}
            </button>
          </div>
        </>
      )}
      {msg && <p className="error small">{msg}</p>}
    </div>
  )
}
