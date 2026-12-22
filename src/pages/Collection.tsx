import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { deleteItems, gradeLabel, STATUS_LABEL, useCollection, VARIANT_LABEL, type CollectionItem, type Status } from '../lib/collection'
import { euro, getCardsByIds, getPrices, norm } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { CardImage } from '../components/CardImage'
import { ItemDialog } from '../components/ItemDialog'
import { CollectionDetail } from '../components/CollectionDetail'
import { itemHint, itemValue, loadSettings, rawPrice, rowToCm } from '../lib/grading'
import { LoginPanel } from '../components/LoginPanel'
import { deletePhoto, photoUrl } from '../lib/photos'
import { deleteFolder, forgetItems, removeFromFolder, updateFolder, useFolders } from '../lib/folders'
import { FolderPicker } from '../components/FolderPicker'
import { SetProgress } from '../components/SetProgress'
import { FolderList } from '../components/FolderList'
import { IconBack } from '../components/Icons'
import { Expenses } from '../components/Expenses'

type Filter = 'alle' | Status | 'graded' | 'estimate' | 'lohnt'

export function Collection() {
  const { session, ready } = useAuth()
  const { items, loading, error } = useCollection()
  const ids = useMemo(() => [...new Set(items.map((i) => i.card_id))], [items])
  const { data: cards } = useAsync(() => getCardsByIds(ids), [ids.join(',')])
  const [filter, setFilter] = useState<Filter>('alle')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<CollectionItem | null>(null)
  const [sort, setSort] = useState<'neu' | 'wert' | 'name'>('neu')
  const { data: prices } = useAsync(getPrices, [])
  const [detail, setDetail] = useState<CollectionItem | null>(null)
  // Markieren: mehrere Einträge auswählen und löschen
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [confirmDel, setConfirmDel] = useState(false)
  const [delBusy, setDelBusy] = useState(false)
  const [delError, setDelError] = useState<string | null>(null)
  const togglePick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const endPicking = () => {
    setPicking(false)
    setPicked(new Set())
    setConfirmDel(false)
    setDelError(null)
  }
  const removePicked = async () => {
    setDelBusy(true)
    setDelError(null)
    try {
      const gone = items.filter((i) => picked.has(i.id))
      await deleteItems(gone.map((i) => i.id))
      forgetItems(gone.map((i) => i.id))
      gone.forEach((i) => i.photo_path && void deletePhoto(i.photo_path))
      endPicking()
    } catch (e) {
      setDelError(e instanceof Error ? e.message : String(e))
    } finally {
      setDelBusy(false)
    }
  }
  // Reiter Karten · Sets · Ordner, bzw. ein einzelner Ordner (#/sammlung/ordner/<id>)
  const [params, setParams] = useSearchParams()
  const ansicht = (params.get('ansicht') ?? 'karten') as 'karten' | 'sets' | 'ordner' | 'ausgaben'
  const { folderId } = useParams()
  const navigate = useNavigate()
  const { folders, links, missing: foldersMissing } = useFolders()
  const folder = folderId ? folders.find((f) => f.id === folderId) : undefined
  const folderItemIds = useMemo(() => new Set(links.filter((l) => l.folder_id === folderId).map((l) => l.item_id)), [links, folderId])
  const [pickFolder, setPickFolder] = useState<string[] | null>(null)
  const [rename, setRename] = useState<string | null>(null)
  const [confirmFolderDel, setConfirmFolderDel] = useState(false)
  const settings = useMemo(loadSettings, [detail])
  const raw = (i: CollectionItem) => rawPrice(i, rowToCm(prices?.p[i.card_id]))
  const value = (i: CollectionItem) => itemValue(i, raw(i))
  const hint = (i: CollectionItem) =>
    i.status === 'sold' ? null : itemHint(i, raw(i), rowToCm(prices?.p[i.card_id]), cards?.get(i.card_id)?.set?.date, settings)

  if (!ready) return <div className="page" />
  if (!session) {
    return (
      <div className="page narrow">
        <h1>Deine Sammlung</h1>
        <LoginPanel />
      </div>
    )
  }

  const base = folderId ? items.filter((i) => folderItemIds.has(i.id)) : items
  const nq = norm(q)
  const shown = base.filter((i) => {
    if (filter === 'lohnt') {
      if (hint(i)?.grade?.k !== 'g') return false
    } else if (filter === 'graded' || filter === 'estimate') {
      if (i.grade_kind !== filter) return false
    } else if (filter !== 'alle' && i.status !== filter) return false
    if (!nq) return true
    const c = cards?.get(i.card_id)
    return norm(c?.card.name ?? '').includes(nq) || norm(c?.card.en ?? '').includes(nq) || norm(c?.set?.name ?? '').includes(nq)
  })

  if (sort === 'wert') shown.sort((a, b) => (value(b) ?? 0) - (value(a) ?? 0))
  if (sort === 'name') shown.sort((a, b) => (cards?.get(a.card_id)?.card.name ?? '').localeCompare(cards?.get(b.card_id)?.card.name ?? '', 'de'))

  const owned = base.filter((i) => i.status !== 'sold')
  const worth = owned.reduce((a, i) => a + (value(i) ?? 0) * i.quantity, 0)
  const pricedSpent = owned.reduce((a, i) => a + (i.buy_price != null && value(i) != null ? i.buy_price * i.quantity : 0), 0)
  const pricedWorth = owned.reduce((a, i) => a + (i.buy_price != null && value(i) != null ? (value(i) ?? 0) * i.quantity : 0), 0)
  const count = owned.reduce((a, i) => a + i.quantity, 0)
  const spent = owned.reduce((a, i) => a + (i.buy_price ?? 0) * i.quantity, 0)
  const sold = base.filter((i) => i.status === 'sold')
  const profit = sold.reduce((a, i) => a + ((i.sold_price ?? 0) - (i.buy_price ?? 0)) * i.quantity, 0)

  const FILTERS: [Filter, string][] = [
    ['alle', 'Alle'],
    ['own', STATUS_LABEL.own],
    ['sell', STATUS_LABEL.sell],
    ['sold', STATUS_LABEL.sold],
    ['graded', 'Gegradet'],
    ['estimate', 'Grading geschätzt'],
    ['lohnt', 'Graden lohnt'],
  ]

  return (
    <div className="page">
      {folderId && (
        <Link to="/sammlung?ansicht=ordner" className="back">
          <IconBack size={18} /> Ordner
        </Link>
      )}
      <header className="hero">
        {!folderId ? (
          <h1>Deine Sammlung</h1>
        ) : rename != null ? (
          <form
            className="email-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!rename.trim() || !folder) return
              void updateFolder(folder.id, { name: rename.trim() }).then(() => setRename(null))
            }}
          >
            <input className="input" value={rename} onChange={(e) => setRename(e.target.value)} maxLength={40} autoFocus />
            <button className="btn primary">Speichern</button>
            <button type="button" className="btn" onClick={() => setRename(null)}>
              Abbrechen
            </button>
          </form>
        ) : (
          <h1>{folder?.name ?? 'Ordner'}</h1>
        )}
        {folder && rename == null && (
          <div className="btn-row">
            <button className="btn small" onClick={() => setRename(folder.name)}>
              Umbenennen
            </button>
            <label className="check small">
              <input type="checkbox" checked={folder.visible_to_friends} onChange={(e) => void updateFolder(folder.id, { visible_to_friends: e.target.checked })} />
              Freunde sehen den Ordner
            </label>
            {!confirmFolderDel ? (
              <button className="btn small danger" onClick={() => setConfirmFolderDel(true)}>
                Ordner löschen
              </button>
            ) : (
              <>
                <button
                  className="btn small danger"
                  onClick={() => void deleteFolder(folder.id).then(() => navigate('/sammlung?ansicht=ordner', { replace: true }))}
                >
                  Wirklich löschen (Karten bleiben in der Sammlung)
                </button>
                <button className="btn small" onClick={() => setConfirmFolderDel(false)}>
                  Abbrechen
                </button>
              </>
            )}
          </div>
        )}
        {prices?.upd && <p className="muted small">Preise: Cardmarket-Trend (bzw. dein NM-Preis), Stand {new Date(prices.upd).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</p>}
        <div className="stats">
          <Stat label="Karten" value={count.toLocaleString('de-DE')} />
          <Stat label="Marktwert" value={euro(worth)} />
          <Stat label="Einkaufswert" value={euro(spent)} />
          <Stat label="Wertentwicklung" value={pricedSpent ? `${pricedWorth - pricedSpent >= 0 ? '+' : ''}${euro(pricedWorth - pricedSpent)}` : '–'} />
          <Stat label="Verkauft (Gewinn)" value={sold.length ? euro(profit) : '–'} />
        </div>
      </header>

      {!folderId && (
        <div className="view-tabs" role="tablist">
          {(
            [
              ['karten', 'Karten'],
              ['sets', 'Sets'],
              ['ordner', `Ordner${folders.length ? ` (${folders.length})` : ''}`],
              ['ausgaben', 'Ausgaben'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={ansicht === k} className={ansicht === k ? 'on' : ''} onClick={() => setParams(k === 'karten' ? {} : { ansicht: k }, { replace: true })}>
              {label}
            </button>
          ))}
        </div>
      )}

      {!folderId && ansicht === 'sets' && <SetProgress />}
      {!folderId && ansicht === 'ausgaben' && <Expenses value={value} />}
      {!folderId && ansicht === 'ordner' && (
        <FolderList value={(i) => (value(i) ?? 0) * i.quantity} cards={cards} missing={foldersMissing} />
      )}

      {(folderId || ansicht === 'karten') && (
      <>
      <div className="chips">
        {FILTERS.map(([f, label]) => (
          <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {label}
          </button>
        ))}
      </div>
      <div className="filter-row">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="In der Sammlung suchen (Karte oder Set)" />
        <select className="input sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="neu">Neueste zuerst</option>
          <option value="wert">Wertvollste zuerst</option>
          <option value="name">Name A–Z</option>
        </select>
        <span className="muted small">{shown.length} Einträge</span>
        {items.length > 0 &&
          (picking ? (
            <button className="btn small" onClick={endPicking}>
              Fertig
            </button>
          ) : (
            <button className="btn small" onClick={() => setPicking(true)}>
              Auswählen
            </button>
          ))}
      </div>
      {picking && (
        <div className="pick-bar">
          <span className="small">{picked.size} ausgewählt</span>
          <button className="btn small" onClick={() => setPicked(picked.size === shown.length ? new Set() : new Set(shown.map((i) => i.id)))}>
            {picked.size === shown.length && shown.length > 0 ? 'Keine auswählen' : 'Alle auswählen'}
          </button>
          <button className="btn small" disabled={!picked.size} onClick={() => setPickFolder([...picked])}>
            In Ordner legen
          </button>
          {folderId && (
            <button className="btn small" disabled={!picked.size} onClick={() => void removeFromFolder(folderId, [...picked]).then(endPicking)}>
              Aus Ordner entfernen
            </button>
          )}
          {!confirmDel ? (
            <button className="btn small danger" disabled={!picked.size} onClick={() => setConfirmDel(true)}>
              {picked.size === 1 ? '1 Karte löschen' : `${picked.size} Karten löschen`}
            </button>
          ) : (
            <>
              <button className="btn small danger" disabled={delBusy} onClick={() => void removePicked()}>
                Wirklich {picked.size} löschen
              </button>
              <button className="btn small" disabled={delBusy} onClick={() => setConfirmDel(false)}>
                Abbrechen
              </button>
            </>
          )}
          {delError && <span className="error small">{delError}</span>}
        </div>
      )}

      {error && <p className="error">Fehler beim Laden: {error}</p>}
      {loading && <p className="muted">Lade Sammlung …</p>}
      {folderId && !loading && base.length === 0 && (
        <p className="muted">Der Ordner ist leer. Leg Karten über „Auswählen“ in der Karten-Ansicht oder im Fenster einer Karte mit „In Ordner“ hinein.</p>
      )}
      {!loading && items.length === 0 && (
        <div className="empty">
          <p className="muted">Noch keine Karten in deiner Sammlung.</p>
          <Link to="/suche" className="btn primary">
            Karte suchen und hinzufügen
          </Link>
        </div>
      )}

      <div className="card-grid">
        {shown.map((i) => {
          const c = cards?.get(i.card_id)
          const card = c?.card ?? { id: i.card_id, n: i.card_id.split('-').pop() ?? '', name: i.card_id }
          const g = gradeLabel(i)
          const h = hint(i)
          return (
            <button
              key={i.id}
              className={`card-tile as-button ${picking ? 'picking' : ''} ${picked.has(i.id) ? 'picked' : ''}`}
              onClick={() => (picking ? togglePick(i.id) : c && setDetail(i))}
              aria-pressed={picking ? picked.has(i.id) : undefined}
            >
              <div className="tile-wrap">
                {picking && <span className="pick-mark">{picked.has(i.id) ? '✓' : ''}</span>}
                <CardImage card={card} photo={photoUrl(i.photo_path)} key={i.photo_path ?? 'k'} />
                {i.quantity > 1 && <span className="badge qty">×{i.quantity}</span>}
                {g && <span className={`badge grade ${i.grade_kind}`}>{g}</span>}
                {i.status !== 'own' && <span className={`badge status ${i.status}`}>{STATUS_LABEL[i.status]}</span>}
                {h?.grade?.k === 'g' ? (
                  <span className="hint">Graden lohnt</span>
                ) : h?.sell.k === 'g' && h.sell.t === 'Gutes Verkaufsfenster' ? (
                  <span className="hint sell">Verkaufsfenster</span>
                ) : null}
              </div>
              <div className="card-tile-info">
                <span className="card-tile-name">{card.name}</span>
                <span className="card-tile-num">
                  {c?.set?.abbr || c?.set?.name} #{card.n}
                  {i.variant !== 'normal' ? ` · ${VARIANT_LABEL[i.variant]}` : ''}
                  {value(i) != null ? ` · ${euro(value(i))}` : ''}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      </>
      )}

      {pickFolder && <FolderPicker itemIds={pickFolder} onClose={() => setPickFolder(null)} />}

      {detail && cards?.get(detail.card_id) && (
        <CollectionDetail
          item={items.find((x) => x.id === detail.id) ?? detail}
          card={cards.get(detail.card_id)!.card}
          set={cards.get(detail.card_id)!.set}
          row={prices?.p[detail.card_id]}
          onEdit={() => {
            setEdit(detail)
            setDetail(null)
          }}
          onFolders={() => setPickFolder([detail.id])}
          onClose={() => setDetail(null)}
        />
      )}

      {edit && cards?.get(edit.card_id) && (
        <ItemDialog card={cards.get(edit.card_id)!.card} setName={cards.get(edit.card_id)!.set?.name} item={edit} onClose={() => setEdit(null)} />
      )}
    </div>
  )
}

function Stat({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <span className={muted ? 'muted small' : 'stat-value'}>{value}</span>
    </div>
  )
}
