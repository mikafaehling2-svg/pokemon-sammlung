import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCollection, type CollectionItem } from '../lib/collection'
import { addExpense, deleteExpense, KIND_LABEL, updateExpense, useExpenses, type Expense, type ExpenseKind, type NewExpense } from '../lib/expenses'
import { euro, formatDate, getSetCards, getSets, getPrices, setIdOf, type SetInfo } from '../lib/data'
import { useAsync } from '../lib/useAsync'
import { IconClose } from './Icons'

type SetRow = { sid: string; spent: number; worth: number; sales: number; cards: number }

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${euro(Math.abs(v))}`
const tone = (v: number) => (v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : '')

/**
 * Reiter „Ausgaben“ der Sammlung.
 * Ausgaben = eingetragene Ausgaben + Kaufpreise der Karten (auch verkaufte).
 * Wert = aktueller Wert der Karten, die du noch hast (gegradete nach Note).
 * Bilanz = Wert + Verkäufe − Ausgaben.
 */
export function Expenses({ value }: { value: (i: CollectionItem) => number | null }) {
  const { items } = useCollection()
  const { expenses, missing, error, loaded } = useExpenses()
  const { data: sets } = useAsync(getSets, [])
  const { data: prices } = useAsync(getPrices, [])
  const setMap = useMemo(() => new Map((sets ?? []).map((s) => [s.id, s])), [sets])
  const [edit, setEdit] = useState<Expense | 'neu' | null>(null)
  const [showAllSets, setShowAllSets] = useState(false)

  const sum = useMemo(() => {
    const buy = items.reduce((a, i) => a + (i.buy_price ?? 0) * i.quantity, 0)
    const entered = expenses.reduce((a, e) => a + e.amount, 0)
    const worth = items.filter((i) => i.status !== 'sold').reduce((a, i) => a + (value(i) ?? 0) * i.quantity, 0)
    const sales = items.filter((i) => i.status === 'sold').reduce((a, i) => a + (i.sold_price ?? 0) * i.quantity, 0)
    const noValue = items.filter((i) => i.status !== 'sold' && value(i) == null).length
    return { buy, entered, spent: buy + entered, worth, sales, balance: worth + sales - buy - entered, noValue }
  }, [items, expenses, value])

  // je Set: Ausgaben (eingetragen + Kaufpreise), Wert deiner Karten, Verkäufe
  const rows = useMemo(() => {
    const m = new Map<string, SetRow>()
    const row = (sid: string) => {
      if (!m.has(sid)) m.set(sid, { sid, spent: 0, worth: 0, sales: 0, cards: 0 })
      return m.get(sid)!
    }
    for (const e of expenses) row(e.set_id ?? '').spent += e.amount
    for (const i of items) {
      const r = row(setIdOf(i.card_id))
      r.spent += (i.buy_price ?? 0) * i.quantity
      if (i.status === 'sold') r.sales += (i.sold_price ?? 0) * i.quantity
      else {
        r.worth += (value(i) ?? 0) * i.quantity
        r.cards += i.quantity
      }
    }
    const list = [...m.values()]
    const date = (sid: string) => setMap.get(sid)?.date ?? ''
    return list.sort((a, b) => (a.sid === '' ? 1 : b.sid === '' ? -1 : b.spent - a.spent || date(b.sid).localeCompare(date(a.sid))))
  }, [expenses, items, value, setMap])

  // Info: Wert des ganzen Sets (je Karte ein Exemplar, Cardmarket-Trend)
  const sids = rows.map((r) => r.sid).filter(Boolean)
  const { data: fullValue } = useAsync(async () => {
    if (!prices) return null
    const out = new Map<string, number>()
    await Promise.all(
      sids.map(async (sid) => {
        try {
          out.set(sid, (await getSetCards(sid)).reduce((a, c) => a + (prices.p[c.id]?.[0] ?? 0), 0))
        } catch {
          /* Set fehlt im Katalog */
        }
      }),
    )
    return out
  }, [prices, sids.join(',')])

  const shownRows = showAllSets ? rows : rows.slice(0, 8)

  return (
    <div className="expenses">
      {missing && (
        <p className="exp-notice small">
          Ausgaben sind noch nicht eingerichtet: Bitte <code>007_ausgaben.sql</code> einmal im Supabase SQL Editor ausführen. Kaufpreise und Verkäufe deiner Karten
          werden schon unten mitgerechnet.
        </p>
      )}
      {error && <p className="error">Fehler beim Laden der Ausgaben: {error}</p>}

      <div className="stats exp-stats">
        <div className="stat">
          <span className="muted small">Ausgaben gesamt</span>
          <span className="stat-value">{euro(sum.spent)}</span>
          <span className="muted small">
            {euro(sum.entered)} eingetragen · {euro(sum.buy)} Kaufpreise
          </span>
        </div>
        <div className="stat">
          <span className="muted small">Aktueller Wert</span>
          <span className="stat-value">{euro(sum.worth)}</span>
          {sum.noValue > 0 && <span className="muted small">{sum.noValue} ohne Preis</span>}
        </div>
        <div className="stat">
          <span className="muted small">Verkäufe</span>
          <span className="stat-value">{euro(sum.sales)}</span>
        </div>
        <div className={`stat balance ${tone(sum.balance)}`}>
          <span className="muted small">Bilanz</span>
          <span className="stat-value">{signed(sum.balance)}</span>
          <span className="muted small">Wert + Verkäufe − Ausgaben</span>
        </div>
      </div>

      <h2 className="exp-h">Pro Set</h2>
      {rows.length === 0 ? (
        <p className="muted small">Noch nichts zu rechnen. Trag unten eine Ausgabe ein oder füge Karten mit Kaufpreis hinzu.</p>
      ) : (
        <div className="exp-sets">
          {shownRows.map((r) => {
            const s = setMap.get(r.sid)
            const bal = r.worth + r.sales - r.spent
            const full = fullValue?.get(r.sid)
            const max = Math.max(r.spent, r.worth + r.sales, 1)
            return (
              <div key={r.sid || 'ohne'} className="exp-set">
                <div className="exp-set-head">
                  {r.sid ? (
                    <Link to={`/sammlung/set/${encodeURIComponent(r.sid)}`} className="exp-set-name">
                      {s?.name ?? r.sid}
                    </Link>
                  ) : (
                    <span className="exp-set-name">Ohne Set (Grading, Versand, Zubehör …)</span>
                  )}
                  <span className={`exp-bal ${tone(bal)}`}>{r.sid ? signed(bal) : `−${euro(r.spent)}`}</span>
                </div>
                {r.sid && (
                  <>
                    <div className="exp-bars" aria-hidden="true">
                      <span className="exp-bar spent" style={{ width: `${(r.spent / max) * 100}%` }} />
                      <span className="exp-bar worth" style={{ width: `${((r.worth + r.sales) / max) * 100}%` }} />
                    </div>
                    <div className="muted small exp-set-nums">
                      <span>Ausgegeben {euro(r.spent)}</span>
                      <span>
                        Wert deiner Karten {euro(r.worth)} ({r.cards})
                      </span>
                      {r.sales > 0 && <span>Verkauft {euro(r.sales)}</span>}
                      {full != null && full > 0 && <span>Ganzes Set ca. {euro(full)}</span>}
                    </div>
                  </>
                )}
              </div>
            )
          })}
          {rows.length > 8 && (
            <button className="btn small" onClick={() => setShowAllSets(!showAllSets)}>
              {showAllSets ? 'Weniger anzeigen' : `Alle ${rows.length} anzeigen`}
            </button>
          )}
          <p className="muted small">
            <span className="exp-key spent" /> ausgegeben <span className="exp-key worth" /> Wert + Verkäufe. Wert: Cardmarket-Trend bzw. dein NM-Preis, gegradete Karten
            nach Note.
          </p>
        </div>
      )}

      <div className="exp-list-head">
        <h2 className="exp-h">Deine Ausgaben</h2>
        <button className="btn primary small" onClick={() => setEdit('neu')} disabled={missing}>
          + Ausgabe
        </button>
      </div>
      {loaded && !missing && expenses.length === 0 && <p className="muted small">Noch keine Ausgaben eingetragen.</p>}
      <div className="exp-list">
        {expenses.map((e) => (
          <button key={e.id} className="exp-row" onClick={() => setEdit(e)}>
            <span className="exp-date muted small">{formatDate(e.spent_on)}</span>
            <span className="exp-main">
              <span className="exp-title">{e.title}</span>
              <span className="muted small">
                {KIND_LABEL[e.kind]}
                {e.set_id ? ` · ${setMap.get(e.set_id)?.name ?? e.set_id}` : ''}
                {e.shop ? ` · ${e.shop}` : ''}
              </span>
            </span>
            <span className="exp-amount">{euro(e.amount)}</span>
          </button>
        ))}
      </div>

      {edit && <ExpenseDialog expense={edit === 'neu' ? null : edit} sets={sets ?? []} onClose={() => setEdit(null)} />}
    </div>
  )
}

function ExpenseDialog({ expense, sets, onClose }: { expense: Expense | null; sets: SetInfo[]; onClose: () => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? 'sealed')
  const [title, setTitle] = useState(expense?.title ?? '')
  const [setId, setSetId] = useState(expense?.set_id ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount).replace('.', ',') : '')
  const [date, setDate] = useState(expense?.spent_on ?? today)
  const [shop, setShop] = useState(expense?.shop ?? '')
  const [note, setNote] = useState(expense?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const sorted = useMemo(() => [...sets].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), [sets])
  const num = Number(amount.replace(/\./g, '').replace(',', '.'))

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true)
    setErr(null)
    try {
      await f()
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const save = () => {
    if (!title.trim()) return setErr('Bitte gib an, was du gekauft hast.')
    if (!amount.trim() || !Number.isFinite(num) || num < 0) return setErr('Bitte gib einen gültigen Betrag ein.')
    const row: NewExpense = {
      kind,
      title: title.trim(),
      set_id: setId || null,
      amount: Math.round(num * 100) / 100,
      spent_on: date || today,
      shop: shop.trim() || null,
      note: note.trim() || null,
    }
    void run(() => (expense ? updateExpense(expense.id, row) : addExpense(row)))
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Ausgabe" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={onClose} aria-label="Schließen">
          <IconClose />
        </button>
        <h2 className="exp-dlg-h">{expense ? 'Ausgabe bearbeiten' : 'Neue Ausgabe'}</h2>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label>
            Art
            <select value={kind} onChange={(e) => setKind(e.target.value as ExpenseKind)}>
              {(Object.keys(KIND_LABEL) as ExpenseKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          {kind === 'single' && (
            <p className="muted small">Tipp: Kaufpreise, die du bei einer Karte in der Sammlung einträgst, zählen schon automatisch. Hier also nur, was dort nicht steht.</p>
          )}
          <label>
            Was?
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="z. B. Display Prismatische Entwicklungen" autoFocus />
          </label>
          <label>
            Set (optional)
            <select value={setId} onChange={(e) => setSetId(e.target.value)}>
              <option value="">Kein Set</option>
              {sorted.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.date ? ` (${s.date.slice(0, 4)})` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label>
              Betrag (€)
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" />
            </label>
            <label>
              Datum
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <label>
            Shop (optional)
            <input value={shop} onChange={(e) => setShop(e.target.value)} maxLength={80} placeholder="z. B. Cardmarket, Smyths, Pokémon Center" />
          </label>
          <label>
            Notiz (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </label>
          {err && <p className="error small">{err}</p>}
          <div className="dialog-actions">
            <button className="btn primary" disabled={busy}>
              Speichern
            </button>
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Abbrechen
            </button>
            {expense &&
              (!confirmDel ? (
                <button type="button" className="btn danger" onClick={() => setConfirmDel(true)} disabled={busy}>
                  Löschen
                </button>
              ) : (
                <button type="button" className="btn danger" onClick={() => void run(() => deleteExpense(expense.id))} disabled={busy}>
                  Wirklich löschen
                </button>
              ))}
          </div>
        </form>
      </div>
    </div>
  )
}
