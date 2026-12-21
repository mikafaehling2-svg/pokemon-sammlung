import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCardsByIds, getSearchIndex, getSets, norm, type SearchEntry, type SetInfo } from '../lib/data'
import { confident, loadFingerprints, matchPhoto, matchRect } from '../lib/fingerprint'
import { matchScored, parseCode } from '../lib/scan'
import { CardGrid } from './CardGrid'
import { IconClose } from './Icons'

type Data = { index: SearchEntry[]; sets: SetInfo[]; abbr: Set<string> }
type Hit = { id: string; name: string; n: string; en?: string; img?: string }

/** Kamera-Scan: erkennt die Karte am Bild (Fingerabdruck), nicht am winzigen Code. */
export function Scanner({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [status, setStatus] = useState('Erkennung wird geladen …')
  const [ready, setReady] = useState(false)
  const [code, setCode] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [paused, setPaused] = useState(false)
  const stop = useRef(false)
  const last = useRef<string | null>(null)

  useEffect(() => {
    void Promise.all([getSearchIndex(), getSets()]).then(([index, sets]) =>
      setData({ index, sets, abbr: new Set(sets.flatMap((s) => [s.abbr, s.id]).filter(Boolean).map((x) => norm(x as string))) }),
    )
    void loadFingerprints().then(
      () => {
        setReady(true)
        setStatus('Halte die ganze Karte in den Rahmen …')
      },
      () => setStatus('Erkennung konnte nicht geladen werden. Prüf die Verbindung und öffne den Scanner neu.'),
    )
    let stream: MediaStream | null = null
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((s) => {
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
      })
      .catch(() => setCamError('Keine Kamera verfügbar oder Zugriff verweigert. Du kannst stattdessen ein Foto auswählen oder den Code eintippen.'))
    if (!navigator.mediaDevices) setCamError('Dieser Browser erlaubt hier keinen Kamerazugriff. Du kannst stattdessen ein Foto auswählen oder den Code eintippen.')
    return () => {
      stop.current = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const open = (id: string) => {
    stop.current = true
    onClose()
    navigate(`/karte/${encodeURIComponent(id)}`)
  }

  const show = async (ids: string[]) => {
    const cards = await getCardsByIds(ids)
    setHits(
      ids.flatMap((id) => {
        const c = cards.get(id)?.card
        return c ? [{ id, name: c.name, n: c.n, en: c.en, img: c.img }] : []
      }),
    )
  }

  // laufend scannen
  useEffect(() => {
    if (camError || paused || hits || !ready) return
    stop.current = false
    let alive = true
    const loop = async () => {
      const db = await loadFingerprints()
      while (alive && !stop.current) {
        const v = video.current
        const f = frame.current
        if (v && f && v.videoWidth) {
          const vr = v.getBoundingClientRect()
          const fr = f.getBoundingClientRect()
          const scale = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight)
          const offX = (v.videoWidth * scale - vr.width) / 2
          const offY = (v.videoHeight * scale - vr.height) / 2
          const r = { x: (fr.left - vr.left + offX) / scale, y: (fr.top - vr.top + offY) / scale, w: fr.width / scale, h: fr.height / scale }
          const m = matchRect(db, v, r, v.videoWidth, v.videoHeight)
          const g = confident(m)
          if (g) {
            // zweimal hintereinander dieselbe Karte = sicher
            if (last.current === g[0]) {
              if (g.length === 1) return open(g[0])
              setStatus('Diese Karten sehen gleich aus. Tipp auf die richtige:')
              await show(g)
              return
            }
            last.current = g[0]
            setStatus('Karte erkannt, halte still …')
          } else {
            last.current = null
            setStatus('Halte die ganze Karte in den Rahmen …')
          }
        }
        await new Promise((res) => setTimeout(res, 150))
      }
    }
    void loop()
    return () => {
      alive = false
    }
  }, [camError, paused, hits, ready])

  const fromFile = (f: File) => {
    setPaused(true)
    setHits(null)
    setStatus('Suche die Karte im Foto …')
    const img = new Image()
    img.onload = async () => {
      // große Fotos verkleinern, das reicht für den Vergleich und geht schneller
      const s = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * s)
      c.height = Math.round(img.naturalHeight * s)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      const db = await loadFingerprints()
      await new Promise((r) => setTimeout(r, 30)) // Status zeichnen lassen
      const m = matchPhoto(db, c, c.width, c.height)
      const g = confident(m)
      if (!g) {
        setStatus('Keine Karte sicher erkannt. Ist es eine davon? Sonst fotografiere die Karte von vorn und formatfüllend, oder tipp den Code ein.')
        await show(m.slice(0, 6).map((x) => x.id))
        return
      }
      if (g.length === 1) return open(g[0])
      setStatus('Diese Karten sehen gleich aus. Tipp auf die richtige:')
      await show(g)
    }
    img.src = URL.createObjectURL(f)
  }

  const again = () => {
    last.current = null
    setHits(null)
    setStatus('Halte die ganze Karte in den Rahmen …')
    setPaused(false)
  }

  const searchCode = async () => {
    if (!data) return
    const g = parseCode(code, data.abbr)
    const { entries } = matchScored(g, data.index, data.sets)
    setPaused(true)
    if (entries.length === 1) return open(entries[0][0])
    setStatus(entries.length ? `${entries.length} Karten passen zu „${code}“:` : `Zu „${code}“ habe ich keine Karte gefunden.`)
    await show(entries.map((e) => e[0]))
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide scanner" role="dialog" aria-modal="true" aria-label="Karte scannen" onClick={(e) => e.stopPropagation()}>
        <button className="dialog-close" onClick={onClose} aria-label="Schließen">
          <IconClose />
        </button>
        <h2>Karte scannen</h2>
        {!camError ? (
          <div className="scan-view">
            <video ref={video} playsInline muted />
            <div ref={frame} className="scan-card">
              <span className="c tl" />
              <span className="c tr" />
              <span className="c bl" />
              <span className="c br" />
            </div>
          </div>
        ) : (
          <p className="muted">{camError}</p>
        )}
        <p className="scan-status small">{status}</p>
        <div className="btn-row">
          {(hits || paused) && !camError && (
            <button className="btn primary" onClick={again}>
              Neu scannen
            </button>
          )}
          <button className="btn" onClick={() => file.current?.click()} disabled={!ready}>
            Foto auswählen
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) fromFile(f)
              e.target.value = ''
            }}
          />
        </div>
        <form
          className="email-form"
          onSubmit={(e) => {
            e.preventDefault()
            void searchCode()
          }}
        >
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Oder Code eintippen, z. B. SVI 081/198" />
          <button className="btn">Suchen</button>
        </form>
        {hits && hits.length > 0 && (
          <div onClick={onClose}>
            <CardGrid cards={hits} />
          </div>
        )}
      </div>
    </div>
  )
}
