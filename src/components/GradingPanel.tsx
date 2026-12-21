import { useState } from 'react'
import type { CardmarketPrice } from '../lib/data'
import { euro } from '../lib/data'
import type { CollectionItem } from '../lib/collection'
import {
  CONDITIONS,
  TIERS,
  distFromEstimate,
  gradeAdvice,
  gradePrice,
  loadSettings,
  saveSettings,
  sellSignal,
  type Condition,
  type GradePrices,
} from '../lib/grading'

type Props = {
  raw: number | null
  cm?: CardmarketPrice
  releaseDate?: string
  item?: CollectionItem
  onSavePrices?: (p: GradePrices) => Promise<void>
}

export function GradingPanel({ raw, cm, releaseDate, item, onSavePrices }: Props) {
  const [settings, setSettings] = useState(loadSettings)
  const [cond, setCond] = useState<Condition>('sehrgut')
  const [saving, setSaving] = useState(false)
  const own = (item?.grade_prices ?? {}) as GradePrices
  const graded = item?.grade_kind === 'graded' && item.grade != null
  const estimate = item?.grade_kind === 'estimate' && item.grade != null ? item.grade : null
  const dist = estimate != null ? distFromEstimate(estimate) : CONDITIONS[cond].dist
  const advice = graded ? null : gradeAdvice(raw, own, dist, settings)
  const signal = sellSignal(raw, cm, releaseDate)
  const rows = Array.from({ length: 10 }, (_, i) => 10 - i).map((g) => [g, gradePrice(raw, own, g)] as const)
  const max = Math.max(1, ...rows.map(([, x]) => x.v ?? 0))

  const update = (patch: Partial<typeof settings>) => {
    const s = { ...settings, ...patch }
    setSettings(s)
    saveSettings(s)
  }

  const savePrice = async (g: number, value: string) => {
    if (!onSavePrices) return
    const next = { ...own }
    const v = value.trim() === '' ? null : Number(value.replace(',', '.'))
    if (v == null || Number.isNaN(v)) delete next[g]
    else next[g] = v
    setSaving(true)
    try {
      await onSavePrices(next)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <h2>Wert je Grading-Stufe</h2>
          <span className="muted small">{saving ? 'Speichere …' : 'Roh: ' + euro(raw)}</span>
        </div>
        {graded && (
          <p>
            Deine Karte ist {item?.grader ?? 'gegradet'} {String(item?.grade).replace('.', ',')}: etwa{' '}
            <strong>{euro(gradePrice(raw, own, Math.min(10, Math.round(item!.grade!))).v)}</strong>
          </p>
        )}
        <div className="grades">
          {rows.map(([g, x]) => (
            <div key={g} className="grade-row">
              <b>{g}</b>
              <div className="grade-bar">
                <i className={x.est ? 'est' : ''} style={{ width: `${x.v ? Math.max(2, (x.v / max) * 100) : 0}%` }} />
              </div>
              {onSavePrices ? (
                <input
                  className="input grade-input"
                  inputMode="decimal"
                  defaultValue={own[g] != null ? String(own[g]).replace('.', ',') : ''}
                  placeholder={x.v != null ? x.v.toFixed(2).replace('.', ',') : '–'}
                  aria-label={`Preis Grade ${g}`}
                  onBlur={(e) => {
                    if (e.target.value !== (own[g] != null ? String(own[g]).replace('.', ',') : '')) void savePrice(g, e.target.value)
                  }}
                />
              ) : (
                <span className={x.est ? 'muted' : ''}>{euro(x.v)}</span>
              )}
            </div>
          ))}
        </div>
        <p className="muted small">
          Helle Balken sind geschätzt (Rohpreis × Faustfaktor).{' '}
          {onSavePrices
            ? 'Trag echte Verkaufspreise je Note ein (z. B. von eBay verkauft oder PSA-Auktionen), dann rechnet die App damit.'
            : 'Mit der Karte in deiner Sammlung kannst du echte Preise je Note eintragen.'}
        </p>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Verkaufen oder graden?</h2>
        </div>
        <div className={`sig ${signal.k}`}>
          <strong>Verkaufen: {signal.t}</strong>
          <span>{signal.d}</span>
        </div>
        {!graded && (
          <>
            {estimate == null && (
              <label className="field">
                <span className="muted small">Zustand deiner Karte</span>
                <select className="input" value={cond} onChange={(e) => setCond(e.target.value as Condition)}>
                  {Object.entries(CONDITIONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {advice ? (
              <div className={`sig ${advice.k}`}>
                <strong>Graden: {advice.t}</strong>
                <span>
                  Erwarteter Wert nach Grading {euro(advice.ev)}
                  {estimate != null ? ` (mit deiner Schätzung ${String(estimate).replace('.', ',')})` : ''}, gemischt aus{' '}
                  {Object.entries(dist)
                    .sort((a, b) => +b[0] - +a[0])
                    .map(([g, p]) => `${Math.round(p * 100)} % Note ${g}`)
                    .join(', ')}
                  . Kosten {euro(advice.cost)} ({advice.tier.n.split(' (')[0]} inkl. Versandanteil), roh verkauft {euro(raw)}.
                  Unterm Strich: <b>{advice.gain >= 0 ? '+' : ''}{euro(advice.gain)}</b> gegenüber Rohverkauf.
                  {advice.over ? ' Die Karte liegt über dem Höchstwert dieser Stufe, gerechnet mit der nächsten Stufe.' : ''}
                  {raw != null && raw < 15 ? ' Unter etwa 15 € Rohpreis lohnt Grading fast nie.' : ''}
                </span>
              </div>
            ) : (
              <p className="muted">Sobald ein Preis da ist, rechnet die App aus, ob sich Grading lohnt.</p>
            )}
            {advice && (
              <details>
                <summary>Kosten bei allen Anbietern vergleichen</summary>
                <div className="tier-list">
                  {advice.cmp.map((x) => {
                    const g = advice.ev - x.c - (raw ?? 0)
                    return (
                      <div key={x.t.id} className="tier-row">
                        <span>{x.t.n}</span>
                        <b>{euro(x.c)}</b>
                        <span className={g >= 0 ? 'up' : 'down'}>
                          {g >= 0 ? '+' : ''}
                          {euro(g)}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <p className="muted small">Rechts: erwarteter Gewinn gegenüber Rohverkauf. Deklarierter Wert ca. {euro(advice.decl)}.</p>
              </details>
            )}
            <details>
              <summary>Meine Grading-Einstellungen</summary>
              <div className="settings-grid">
                <label className="field">
                  <span className="muted small">Anbieter und Stufe</span>
                  <select className="input" value={settings.tier} onChange={(e) => update({ tier: e.target.value })}>
                    {TIERS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.n}: {t.b.length > 1 ? 'ab ' : ''}
                        {euro(t.b[0][1])}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="muted small">Versand pro Einsendung (€)</span>
                  <input className="input" inputMode="decimal" defaultValue={settings.ship} onBlur={(e) => update({ ship: Number(e.target.value.replace(',', '.')) || 0 })} />
                </label>
                <label className="field">
                  <span className="muted small">Karten pro Einsendung</span>
                  <input className="input" inputMode="numeric" defaultValue={settings.perSubmission} onBlur={(e) => update({ perSubmission: Math.max(1, parseInt(e.target.value) || 1) })} />
                </label>
                <label className="field">
                  <span className="muted small">Eigener Preis pro Karte (optional)</span>
                  <input
                    className="input"
                    inputMode="decimal"
                    defaultValue={settings.ownCost ?? ''}
                    placeholder="leer = Preisliste"
                    onBlur={(e) => update({ ownCost: e.target.value.trim() ? Number(e.target.value.replace(',', '.')) : null })}
                  />
                </label>
              </div>
              <p className="muted small">Preise: Stand Dezember 2026 laut Anbieter-Preislisten, Beckett und CGC umgerechnet. PCA wird nach deklariertem Wert teurer, die App wählt die passende Stufe.</p>
            </details>
          </>
        )}
        <p className="muted small">Faustregeln aus Kursbewegung, Set-Alter und Grading-Kosten, keine sichere Prognose.</p>
      </section>
    </>
  )
}
