import { useState } from 'react'
import {
  addItem,
  deleteItem,
  GRADERS,
  STATUS_LABEL,
  updateItem,
  VARIANT_LABEL,
  type CollectionItem,
  type GradeKind,
  type NewCollectionItem,
  type Status,
  type Variant,
} from '../lib/collection'
import type { Card } from '../lib/data'
import { useAuth } from '../lib/auth'
import { deletePhoto, photoUrl, uploadPhoto } from '../lib/photos'
import { CardImage } from './CardImage'
import { IconClose } from './Icons'

const GRADES = Array.from({ length: 19 }, (_, i) => 10 - i * 0.5) // 10, 9.5 … 1

type Props = {
  card: Card
  setName?: string
  /** verfügbare Varianten der Karte laut TCGdex */
  variants?: Variant[]
  /** vorhandener Eintrag zum Bearbeiten; ohne: neuer Eintrag */
  item?: CollectionItem
  onClose: () => void
  /** nach dem Hinzufügen eines neuen Eintrags */
  onAdded?: (item: CollectionItem) => void
}

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

export function ItemDialog({ card, setName, variants, item, onClose, onAdded }: Props) {
  const variantOptions: Variant[] = variants?.length ? variants : (Object.keys(VARIANT_LABEL) as Variant[])
  const [status, setStatus] = useState<Status>(item?.status ?? 'own')
  const [variant, setVariant] = useState<Variant>(item?.variant ?? variantOptions[0])
  const [language, setLanguage] = useState(item?.language ?? 'de')
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1))
  const [buyPrice, setBuyPrice] = useState(item?.buy_price != null ? String(item.buy_price) : '')
  const [buyDate, setBuyDate] = useState(item?.buy_date ?? '')
  const [grade, setGrade] = useState(item?.grade != null ? String(item.grade) : '')
  const [gradeKind, setGradeKind] = useState<GradeKind>(item?.grade_kind ?? 'estimate')
  const [grader, setGrader] = useState(item?.grader ?? 'PSA')
  const [nmPrice, setNmPrice] = useState(item?.nm_price != null ? String(item.nm_price) : '')
  const [soldPrice, setSoldPrice] = useState(item?.sold_price != null ? String(item.sold_price) : '')
  const [note, setNote] = useState(item?.note ?? '')
  const [isPublic, setIsPublic] = useState(item?.is_public ?? false)
  const [hidden, setHidden] = useState(item?.hidden_from_friends ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { session } = useAuth()
  const [photo, setPhoto] = useState<string | null>(item?.photo_path ?? null)
  const [uploading, setUploading] = useState(false)
  // in diesem Dialog hochgeladene Fotos; beim Abbrechen wieder löschen
  const [fresh, setFresh] = useState<string[]>([])

  async function pickPhoto(file: File | undefined) {
    if (!file || !session) return
    setUploading(true)
    setError(null)
    try {
      const path = await uploadPhoto(session.user.id, file)
      setFresh((f) => [...f, path])
      setPhoto(path)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setUploading(false)
    }
  }

  const cancel = () => {
    fresh.forEach((p) => void deletePhoto(p))
    onClose()
  }

  async function save() {
    const q = Number(quantity)
    if (!Number.isInteger(q) || q < 1) return setError('Anzahl muss mindestens 1 sein.')
    for (const [label, v] of [['Kaufpreis', buyPrice], ['NM-Preis', nmPrice], ['Verkaufspreis', soldPrice]] as const) {
      const n = num(v)
      if (n != null && (Number.isNaN(n) || n < 0)) return setError(`${label} ist keine gültige Zahl.`)
    }
    const g = grade ? Number(grade) : null
    const data: NewCollectionItem = {
      card_id: card.id,
      status,
      variant,
      language,
      quantity: q,
      buy_price: num(buyPrice),
      buy_date: buyDate || null,
      grade: g,
      grade_kind: g == null ? null : gradeKind,
      grader: g != null && gradeKind === 'graded' ? grader : null,
      nm_price: num(nmPrice),
      sold_price: status === 'sold' ? num(soldPrice) : null,
      note: note.trim() || null,
      is_public: isPublic,
      hidden_from_friends: hidden,
      ...(photo !== (item?.photo_path ?? null) ? { photo_path: photo } : {}),
    }
    setBusy(true)
    setError(null)
    try {
      let added: CollectionItem | null = null
      if (item) await updateItem(item.id, data)
      else added = await addItem(data)
      // nicht mehr benutzte Fotos aufräumen
      const old = item?.photo_path
      if (old && old !== photo) void deletePhoto(old)
      fresh.filter((p) => p !== photo).forEach((p) => void deletePhoto(p))
      onClose()
      if (added) onAdded?.(added)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!item) return
    setBusy(true)
    try {
      await deleteItem(item.id)
      ;[item.photo_path, ...fresh].forEach((p) => void deletePhoto(p))
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" onClick={cancel}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Karte in die Sammlung" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={cancel} aria-label="Schließen">
          <IconClose />
        </button>
        <div className="dialog-head">
          <CardImage card={card} className="dialog-thumb" eager photo={photoUrl(photo)} key={photo ?? 'katalog'} />
          <div>
            <h2>{item ? 'Eintrag bearbeiten' : 'Zur Sammlung hinzufügen'}</h2>
            <p className="muted">
              {card.name} · {setName} #{card.n}
            </p>
            <div className="btn-row">
              <label className={`btn small ${uploading ? 'disabled' : ''}`}>
                {uploading ? 'Lade hoch …' : photo ? 'Anderes Foto' : 'Eigenes Foto'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  disabled={uploading}
                  onChange={(e) => {
                    void pickPhoto(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {photo && (
                <button type="button" className="btn small" onClick={() => setPhoto(null)}>
                  Foto entfernen
                </button>
              )}
            </div>
            <p className="muted small">Dein Foto ersetzt das Katalogbild bei diesem Eintrag. Freunde und dein öffentliches Profil sehen es auch.</p>
          </div>
        </div>

        <div className="form">
          <label>
            Status
            <div className="seg">
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <button key={s} type="button" className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </label>

          <div className="form-row">
            <label>
              Variante
              <select value={variant} onChange={(e) => setVariant(e.target.value as Variant)}>
                {variantOptions.map((v) => (
                  <option key={v} value={v}>
                    {VARIANT_LABEL[v]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sprache
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="de">Deutsch</option>
                <option value="en">Englisch</option>
                <option value="ja">Japanisch</option>
                <option value="fr">Französisch</option>
                <option value="it">Italienisch</option>
                <option value="es">Spanisch</option>
              </select>
            </label>
            <label>
              Anzahl
              <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </label>
          </div>

          <div className="form-row">
            <label>
              Kaufpreis (€)
              <input inputMode="decimal" value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} placeholder="z. B. 4,50" />
            </label>
            <label>
              Kaufdatum
              <input type="date" value={buyDate} onChange={(e) => setBuyDate(e.target.value)} />
            </label>
            <label>
              Eigener NM-Preis (€)
              <input inputMode="decimal" value={nmPrice} onChange={(e) => setNmPrice(e.target.value)} placeholder="von Cardmarket" />
            </label>
            {status === 'sold' && (
              <label>
                Verkauft für (€)
                <input inputMode="decimal" value={soldPrice} onChange={(e) => setSoldPrice(e.target.value)} />
              </label>
            )}
          </div>

          <fieldset className="grading">
            <legend>Welches Grading hat die Karte?</legend>
            <select value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">Kein Grading</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g.toLocaleString('de-DE')}
                </option>
              ))}
            </select>
            {grade && (
              <>
                <div className="checks">
                  <label className="check">
                    <input type="radio" name="kind" checked={gradeKind === 'estimate'} onChange={() => setGradeKind('estimate')} />
                    Schätzung
                  </label>
                  <label className="check">
                    <input type="radio" name="kind" checked={gradeKind === 'graded'} onChange={() => setGradeKind('graded')} />
                    Gegradet
                  </label>
                </div>
                {gradeKind === 'graded' && (
                  <label>
                    Grading-Firma
                    <select value={grader} onChange={(e) => setGrader(e.target.value)}>
                      {GRADERS.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </fieldset>

          <label>
            Notiz
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="z. B. aus Display gezogen, leichte Kante" />
          </label>

          <div className="checks">
            <label className="check">
              <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
              Vor Freunden verbergen
            </label>
            <label className="check">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
              Im öffentlichen Profil zeigen
            </label>
          </div>

          {error && <p className="error">{error}</p>}

          <div className="dialog-actions">
            {item && (
              <button className="btn danger" onClick={remove} disabled={busy}>
                Löschen
              </button>
            )}
            <span style={{ flex: 1 }} />
            <button className="btn" onClick={cancel} disabled={busy}>
              Abbrechen
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Speichere …' : 'Speichern'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
