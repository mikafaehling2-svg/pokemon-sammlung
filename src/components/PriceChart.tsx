import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { euro } from '../lib/data'
import { useAsync } from '../lib/useAsync'

type Row = { day: string; trend: number | null; trend_rev: number | null }

const W = 560
const H = 200
const PAD = { l: 48, r: 12, t: 12, b: 26 }

/** Verlauf des Cardmarket-Trendpreises (normal und Reverse Holo) aus price_history. */
export function PriceChart({ cardId }: { cardId: string }) {
  const { data, loading } = useAsync(async () => {
    const { data, error } = await supabase
      .from('price_history')
      .select('day,trend,trend_rev')
      .eq('card_id', cardId)
      .order('day', { ascending: true })
      .limit(1000)
    if (error) return [] as Row[]
    return (data ?? []) as Row[]
  }, [cardId])
  const [hover, setHover] = useState<number | null>(null)

  const geo = useMemo(() => {
    const rows = data ?? []
    if (rows.length < 2) return null
    const vals = rows.flatMap((r) => [r.trend, r.trend_rev]).filter((v): v is number => v != null)
    if (!vals.length) return null
    const max = Math.max(...vals) * 1.08
    const min = Math.max(0, Math.min(...vals) * 0.92)
    const t0 = Date.parse(rows[0].day)
    const t1 = Date.parse(rows[rows.length - 1].day)
    const x = (d: string) => PAD.l + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r)
    const y = (v: number) => PAD.t + (1 - (v - min) / Math.max(0.01, max - min)) * (H - PAD.t - PAD.b)
    const line = (k: 'trend' | 'trend_rev') =>
      rows
        .filter((r) => r[k] != null)
        .map((r, i) => `${i ? 'L' : 'M'}${x(r.day).toFixed(1)},${y(r[k]!).toFixed(1)}`)
        .join(' ')
    const ticks = [min, (min + max) / 2, max]
    return { rows, x, y, ticks, normal: line('trend'), rev: line('trend_rev'), hasRev: rows.some((r) => r.trend_rev != null) }
  }, [data])

  if (loading) return <p className="muted small">Lade Preisverlauf …</p>
  if (!geo) {
    return (
      <p className="muted small">
        Der Preisverlauf wird ab dem Tag aufgezeichnet, an dem die Karte in einer Sammlung oder Wunschliste steht (zweimal täglich). Ab dem zweiten Tag siehst du hier ein Diagramm.
      </p>
    )
  }
  const h = hover != null ? geo.rows[hover] : null

  return (
    <div className="chart">
      <div className="chart-legend small">
        <span className="dot normal" /> Normal
        {geo.hasRev && (
          <>
            <span className="dot rev" /> Reverse Holo
          </>
        )}
        {h && (
          <span className="chart-readout">
            {new Date(h.day).toLocaleDateString('de-DE')}: <b>{euro(h.trend)}</b>
            {h.trend_rev != null && <> · Rev. {euro(h.trend_rev)}</>}
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart-svg"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          let best = 0
          geo.rows.forEach((row, i) => {
            if (Math.abs(geo.x(row.day) - px) < Math.abs(geo.x(geo.rows[best].day) - px)) best = i
          })
          setHover(best)
        }}
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={geo.y(t)} y2={geo.y(t)} className="grid" />
            <text x={PAD.l - 6} y={geo.y(t) + 4} textAnchor="end" className="axis">
              {t.toLocaleString('de-DE', { maximumFractionDigits: t < 10 ? 2 : 0 })} €
            </text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} className="axis">
          {new Date(geo.rows[0].day).toLocaleDateString('de-DE')}
        </text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="axis">
          {new Date(geo.rows[geo.rows.length - 1].day).toLocaleDateString('de-DE')}
        </text>
        {geo.hasRev && <path d={geo.rev} className="line rev" />}
        <path d={geo.normal} className="line normal" />
        {h && (
          <>
            <line x1={geo.x(h.day)} x2={geo.x(h.day)} y1={PAD.t} y2={H - PAD.b} className="cursor" />
            {h.trend != null && <circle cx={geo.x(h.day)} cy={geo.y(h.trend)} r={4} className="pt normal" />}
            {h.trend_rev != null && <circle cx={geo.x(h.day)} cy={geo.y(h.trend_rev)} r={4} className="pt rev" />}
          </>
        )}
      </svg>
    </div>
  )
}
