import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCollection, type CollectionItem } from '../lib/collection'
import { euro, type Card, type SetInfo } from '../lib/data'
import { createFolder, useFolders } from '../lib/folders'
import { photoUrl } from '../lib/photos'
import { CardImage } from './CardImage'

type Props = {
  /** Wert eines Eintrags (schon mit Anzahl multipliziert) */
  value: (i: CollectionItem) => number
  cards?: Map<string, { card: Card; set?: SetInfo }>
  missing: boolean
}

/** Reiter „Ordner“ der Sammlung: eigene Ordner als Kacheln */
export function FolderList({ value, cards, missing }: Props) {
  const { items } = useCollection()
  const { folders, links } = useFolders()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (missing) return <p className="error">Ordner sind noch nicht eingerichtet: Bitte 006_ordner.sql im Supabase SQL Editor ausführen.</p>
  const byId = new Map(items.map((i) => [i.id, i]))
  return (
    <>
      <form
        className="email-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          setError(null)
          try {
            await createFolder(name)
            setName('')
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
          }
        }}
      >
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Neuer Ordner, z. B. Glurak-Sammlung oder Zum Tauschen" />
        <button className="btn primary" disabled={!name.trim()}>
          Anlegen
        </button>
      </form>
      {error && <p className="error small">{error}</p>}
      {folders.length === 0 && <p className="muted">Noch keine Ordner. Leg oben einen an und sortiere dann Karten über „Auswählen“ oder „In Ordner“ ein.</p>}
      <div className="folder-grid">
        {folders.map((f) => {
          const its = links.filter((l) => l.folder_id === f.id).map((l) => byId.get(l.item_id)).filter((i): i is CollectionItem => !!i)
          const worth = its.filter((i) => i.status !== 'sold').reduce((a, i) => a + value(i), 0)
          const count = its.reduce((a, i) => a + i.quantity, 0)
          // Titelbild: die wertvollste Karte, dahinter zwei weitere als Fächer
          const top = [...its].sort((a, b) => value(b) - value(a)).slice(0, 3)
          return (
            <Link key={f.id} to={`/sammlung/ordner/${f.id}`} className="folder-tile">
              <div className="folder-cover">
                {top.length === 0 && <div className="folder-empty">leer</div>}
                {top
                  .map((i, k) => {
                    const c = cards?.get(i.card_id)?.card
                    return c ? (
                      <div key={i.id} className={`folder-card f${k}`}>
                        <CardImage card={c} photo={photoUrl(i.photo_path)} />
                      </div>
                    ) : null
                  })
                  .reverse()}
              </div>
              <div className="folder-info">
                <span className="strong">{f.name}</span>
                <span className="muted small">
                  {count} {count === 1 ? 'Karte' : 'Karten'} · {euro(worth)}
                  {!f.visible_to_friends ? ' · privat' : ''}
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}
