import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { cardOwners } from '../lib/chat'
import { VARIANT_LABEL, type Variant } from '../lib/collection'
import { useAsync } from '../lib/useAsync'
import { Avatar } from './Avatar'

/** „Wer hat die Karte?“: Freunde mit der Karte und alle, die sie zum Verkauf markiert haben. */
export function CardOwners({ cardId }: { cardId: string }) {
  const { session } = useAuth()
  const { data, loading } = useAsync(() => (session ? cardOwners(cardId) : Promise.resolve([])), [cardId, session?.user.id])
  if (!session) return null
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Wer hat die Karte?</h2>
        {data && data.length > 0 && <span className="muted small">{data.length} Treffer</span>}
      </div>
      {loading && !data && <p className="muted">Suche …</p>}
      {data === null && <p className="muted small">Noch nicht verfügbar: Die Datenbank-Erweiterung 004 muss einmal laufen.</p>}
      {data && data.length === 0 && (
        <p className="muted small">Keiner deiner Freunde hat sie, und niemand bietet sie gerade zum Verkauf an.</p>
      )}
      {data && data.length > 0 && (
        <ul className="owner-list">
          {data.map((o, i) => (
            <li key={o.user_id + i} className="owner">
              <Avatar p={o} size={36} />
              <span className="owner-body">
                <strong>@{o.username}</strong>
                <span className="muted small">
                  {o.for_sale ? 'verkauft' : 'hat sie'} · {o.quantity}× {VARIANT_LABEL[o.variant as Variant] ?? o.variant}
                  {o.grade != null ? ` · ${o.grade_kind === 'graded' ? o.grader ?? 'gegradet' : 'geschätzt'} ${String(o.grade).replace('.', ',')}` : ''}
                  {o.friend ? ' · Freund' : ''}
                </span>
              </span>
              <Link className="btn small" to={`/nachrichten/${encodeURIComponent(o.username)}?karte=${encodeURIComponent(cardId)}`}>
                Anschreiben
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">Fremde sehen nur Karten, die du auf „Zu verkaufen“ stellst. Freunde sehen deine Sammlung wie gewohnt.</p>
    </section>
  )
}
