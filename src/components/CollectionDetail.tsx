import { useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteItem, gradeLabel, STATUS_LABEL, updateItem, VARIANT_LABEL, type CollectionItem } from '../lib/collection'
import { cardmarketLink, euro, type Card, type PriceRow, type SetInfo } from '../lib/data'
import { itemValue, rawPrice, rowToCm } from '../lib/grading'
import { CardImage } from './CardImage'
import { GradingPanel } from './GradingPanel'
import { IconClose, IconExternal } from './Icons'
import { deletePhoto, photoUrl } from '../lib/photos'
import { forgetItems, useFolders } from '../lib/folders'

type Props = { item: CollectionItem; card: Card; set?: SetInfo; row?: PriceRow; onEdit: () => void; onClose: () => void; onFolders?: () => void }

/** Eigene Karte in der Sammlung: Wert, Grading-Stufen, „Verkaufen oder graden?“ */
export function CollectionDetail({ item, card, set, row, onEdit, onClose, onFolders }: Props) {
  const { folders, links } = useFolders()
  const inFolders = folders.filter((f) => links.some((l) => l.folder_id === f.id && l.item_id === item.id))
  const cm = rowToCm(row)
  const raw = rawPrice(item, cm)
  const value = itemValue(item, raw)
  const g = gradeLabel(item)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remove = async () => {
    setBusy(true)
    try {
      await deleteItem(item.id)
      if (item.photo_path) void deletePhoto(item.photo_path)
      forgetItems([item.id])
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label={card.name} onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={onClose} aria-label="Schließen">
          <IconClose />
        </button>
        <div className="dialog-head">
          <CardImage card={card} className="dialog-thumb" eager photo={photoUrl(item.photo_path)} key={item.photo_path ?? 'k'} />
          <div>
            <h2>{card.name}</h2>
            <p className="muted">
              {set?.name} #{card.n} · {VARIANT_LABEL[item.variant]} · {item.quantity}× · {STATUS_LABEL[item.status]}
              {g ? ` · ${g}` : ''}
            </p>
            <p>
              Wert: <strong>{euro(value)}</strong>
              {item.quantity > 1 && value != null ? <span className="muted"> (zusammen {euro(value * item.quantity)})</span> : null}
              {item.buy_price != null && value != null ? (
                <span className={value - item.buy_price >= 0 ? 'up' : 'down'}>
                  {' '}
                  · {value - item.buy_price >= 0 ? '+' : ''}
                  {euro(value - item.buy_price)} seit Kauf
                </span>
              ) : null}
            </p>
            <div className="btn-row">
              <button className="btn primary small" onClick={onEdit}>
                Bearbeiten
              </button>
              <Link className="btn small" to={`/karte/${encodeURIComponent(card.id)}`}>
                Zur Karte
              </Link>
              {onFolders && (
                <button className="btn small" onClick={onFolders}>
                  In Ordner
                </button>
              )}
              <a className="btn small" href={cardmarketLink(row?.[6] ?? undefined, card.en ?? card.name, card.id)} target="_blank" rel="noreferrer">
                Cardmarket <IconExternal />
              </a>
              {!confirm ? (
                <button className="btn small danger" onClick={() => setConfirm(true)}>
                  Löschen
                </button>
              ) : (
                <>
                  <button className="btn small danger" onClick={() => void remove()} disabled={busy}>
                    Wirklich löschen
                  </button>
                  <button className="btn small" onClick={() => setConfirm(false)} disabled={busy}>
                    Abbrechen
                  </button>
                </>
              )}
            </div>
            {inFolders.length > 0 && <p className="muted small">In: {inFolders.map((f) => f.name).join(', ')}</p>}
            {error && <p className="error small">{error}</p>}
          </div>
        </div>
        <GradingPanel
          raw={raw}
          cm={cm}
          releaseDate={set?.date}
          item={item}
          onSavePrices={async (p) => void (await updateItem(item.id, { grade_prices: p as Record<string, number> }))}
        />
      </div>
    </div>
  )
}
