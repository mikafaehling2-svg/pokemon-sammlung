import { useState } from 'react'
import { addToFolder, createFolder, removeFromFolder, useFolders } from '../lib/folders'
import { IconClose } from './Icons'

/** Auswahl, in welche Ordner die Einträge gehören. Ein Haken = alle gewählten Einträge liegen im Ordner. */
export function FolderPicker({ itemIds, onClose }: { itemIds: string[]; onClose: () => void }) {
  const { folders, links } = useFolders()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inFolder = (fid: string) => {
    const have = new Set(links.filter((l) => l.folder_id === fid).map((l) => l.item_id))
    const n = itemIds.filter((i) => have.has(i)).length
    return n === 0 ? 'none' : n === itemIds.length ? 'all' : 'some'
  }
  const run = async (key: string, f: () => Promise<unknown>) => {
    setBusy(key)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="In Ordner legen" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={onClose} aria-label="Schließen">
          <IconClose />
        </button>
        <h2>{itemIds.length === 1 ? 'In Ordner legen' : `${itemIds.length} Karten in Ordner legen`}</h2>
        {folders.length === 0 && <p className="muted small">Du hast noch keine Ordner. Leg unten den ersten an.</p>}
        <div className="folder-pick">
          {folders.map((f) => {
            const st = inFolder(f.id)
            return (
              <label key={f.id} className="check folder-pick-row">
                <input
                  type="checkbox"
                  checked={st === 'all'}
                  ref={(el) => {
                    if (el) el.indeterminate = st === 'some'
                  }}
                  disabled={busy === f.id}
                  onChange={() => void run(f.id, () => (st === 'all' ? removeFromFolder(f.id, itemIds) : addToFolder(f.id, itemIds)))}
                />
                {f.name}
              </label>
            )
          })}
        </div>
        <form
          className="email-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            void run('neu', async () => {
              const f = await createFolder(name)
              await addToFolder(f.id, itemIds)
              setName('')
            })
          }}
        >
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Neuer Ordner, z. B. Glurak-Sammlung" />
          <button className="btn" disabled={!name.trim() || busy === 'neu'}>
            Anlegen
          </button>
        </form>
        {error && <p className="error small">{error}</p>}
        <div className="dialog-actions">
          <button className="btn primary" onClick={onClose}>
            Fertig
          </button>
        </div>
      </div>
    </div>
  )
}
