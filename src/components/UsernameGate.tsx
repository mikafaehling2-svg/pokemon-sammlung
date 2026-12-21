import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { setUsername, useSocial, USERNAME_RE } from '../lib/social'

/** Fragt nach dem Benutzernamen, solange der angemeldete Nutzer noch keinen hat. */
export function UsernameGate() {
  const { session } = useAuth()
  const { me, loaded } = useSocial()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!session || !loaded || !me || me.username) return null
  const clean = name.trim().toLowerCase()

  return (
    <div className="dialog-backdrop">
      <div className="dialog small" role="dialog" aria-modal="true" aria-label="Benutzername wählen">
        <h2>Wähle deinen Benutzernamen</h2>
        <p className="muted">Unter diesem Namen finden dich deine Freunde. Du kannst ihn später im Konto ändern.</p>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(await setUsername(clean))
            setBusy(false)
          }}
        >
          <label>
            Benutzername
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. mika" maxLength={24} autoCapitalize="none" />
          </label>
          <p className="muted small">3–24 Zeichen: Kleinbuchstaben, Ziffern und _</p>
          {error && <p className="error">{error}</p>}
          <button className="btn primary" type="submit" disabled={busy || !USERNAME_RE.test(clean)}>
            {busy ? 'Speichere …' : 'Weiter'}
          </button>
        </form>
      </div>
    </div>
  )
}
