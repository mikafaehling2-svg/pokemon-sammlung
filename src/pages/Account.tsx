import { useAuth } from '../lib/auth'
import { useCollection } from '../lib/collection'
import { LoginPanel } from '../components/LoginPanel'

export function Account() {
  const { session, ready, signOut } = useAuth()
  const { items, wishlist } = useCollection()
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
            <div className="muted small">{u.email}</div>
          </div>
        </div>
        <p className="muted small">
          {items.length} Einträge in der Sammlung · {wishlist.length} auf der Wunschliste. Deine Daten sind privat; das öffentliche Profil kommt mit Schritt 4.
        </p>
        <button className="btn" onClick={() => void signOut()}>
          Abmelden
        </button>
      </div>
    </div>
  )
}
