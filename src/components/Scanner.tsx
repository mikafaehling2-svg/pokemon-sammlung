import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSearchIndex, getSetCards, getSets, norm, type SearchEntry, type SetInfo } from '../lib/data'
import { matchScored, parseCode, type ScanGuess } from '../lib/scan'
import { CardGrid } from './CardGrid'
import { IconClose } from './Icons'

type Reader = { read: (img: HTMLCanvasElement) => Promise<string> }
let readerPromise: Promise<Reader> | null = null
/** Texterkennung (PaddleOCR über ONNX Runtime, läuft komplett im Browser). Wird beim ersten Scan einmal geladen. */
function getReader() {
  if (!readerPromise) {
    readerPromise = (async () => {
      const base = import.meta.env.BASE_URL + 'ocr/'
      const ort = await import('onnxruntime-web')
      ort.env.wasm.numThreads = 1
      const { default: Ocr } = await import('@gutenye/ocr-browser')
      const ocr = await Ocr.create({
        models: {
          detectionPath: base + 'ch_PP-OCRv4_det_infer.onnx',
          recognitionPath: base + 'ch_PP-OCRv4_rec_infer.onnx',
          dictionaryPath: base + 'ppocr_keys_v1.txt',
        },
      })
      return {
        read: async (c: HTMLCanvasElement) => {
          const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
          const r = await ocr.detect({ data: d.data, width: d.width, height: d.height })
          return r.texts.map((t: { text: string }) => t.text).join('\n')
        },
      }
    })()
    readerPromise.catch(() => (readerPromise = null))
  }
  return readerPromise
}

/** Bildausschnitt in eigene Leinwand kopieren; kleine Ausschnitte vergrößern, große verkleinern. */
function prepare(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number) {
  const scale = Math.min(2, 1280 / Math.max(sw, sh))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * scale)
  c.height = Math.round(sh * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return c
}

type Data = { index: SearchEntry[]; sets: SetInfo[]; abbr: Set<string> }
type Hit = { id: string; name: string; n: string; en?: string; img?: string }

export function Scanner({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [status, setStatus] = useState('Texterkennung wird geladen …')
  const [seen, setSeen] = useState('')
  const [code, setCode] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [paused, setPaused] = useState(false)
  const dataRef = useRef<Data | null>(null)
  dataRef.current = data
  const stop = useRef(false)
  // wie oft dieselbe (unsichere) Lesart kam
  const weak = useRef<{ key: string; n: number }>({ key: '', n: 0 })

  useEffect(() => {
    void Promise.all([getSearchIndex(), getSets()]).then(([index, sets]) =>
      setData({ index, sets, abbr: new Set(sets.flatMap((s) => [s.abbr, s.id]).filter(Boolean).map((x) => norm(x as string))) }),
    )
    setStatus('Texterkennung wird geladen (beim ersten Mal etwa 30 MB) …')
    void getReader().then(() => setStatus('Suche Code …'), () => setStatus('Texterkennung konnte nicht geladen werden. Prüf die Verbindung und öffne den Scanner neu.'))
    let stream: MediaStream | null = null
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        stream = s
        // Nahfokus, wo die Kamera es kann (Handy)
        const track = s.getVideoTracks()[0]
        const caps = (track.getCapabilities?.() ?? {}) as { focusMode?: string[] }
        if (caps.focusMode?.includes('continuous')) void track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as never] }).catch(() => {})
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

  const show = async (entries: SearchEntry[]) => {
    const sids = [...new Set(entries.map((e) => e[0].slice(0, e[0].lastIndexOf('-'))))]
    const imgs = new Map<string, string | undefined>()
    await Promise.all(sids.map(async (sid) => (await getSetCards(sid)).forEach((c) => imgs.set(c.id, c.img))))
    setHits(entries.map(([id, name, n, en]) => ({ id, name, n, en, img: imgs.get(id) })))
  }

  const open = (id: string) => {
    stop.current = true
    onClose()
    navigate(`/karte/${encodeURIComponent(id)}`)
  }

  /** Ergebnis einer Lesung auswerten. true = fertig (Karte geöffnet oder Auswahl gezeigt) */
  const judge = async (g: ScanGuess, final: boolean) => {
    const d = dataRef.current
    if (!d) return false
    if (!g.num && !g.alts?.length) return false
    const { entries, strong } = matchScored(g, d.index, d.sets)
    if (!entries.length) return false
    const label = [g.abbr, g.num && g.num + (g.total ? '/' + g.total : '')].filter(Boolean).join(' ')
    setCode(label)
    if (strong && entries.length === 1) {
      open(entries[0][0])
      return true
    }
    if (strong) {
      setStatus(`Code ${label} erkannt – ${entries.length} Karten passen.`)
      await show(entries)
      return true
    }
    // unsicher: erst nach zweimal gleicher Lesung (oder beim Foto) eine Auswahl zeigen
    const key = label
    weak.current = weak.current.key === key ? { key, n: weak.current.n + 1 } : { key, n: 1 }
    if (final || weak.current.n >= 2) {
      setStatus(`Gelesen: ${label}. Set nicht sicher erkannt – tipp auf die richtige Karte oder halte das Set-Kürzel mit ins Fenster.`)
      await show(entries)
      return !final ? false : true
    }
    return false
  }

  /** Mehrere Ausschnitte lesen; ein Kürzel aus einem Ausschnitt wird mit der Nummer aus einem anderen kombiniert. */
  const readCrops = async (crops: HTMLCanvasElement[], final: boolean) => {
    const ocr = await getReader()
    const d = dataRef.current
    const guesses: ScanGuess[] = []
    let abbr: string | undefined
    for (const c of crops) {
      if (stop.current) return true
      const text = await ocr.read(c)
      // jede erkannte Zeile einzeln, dann alles zusammen (Kürzel und Nummer können getrennte Zeilen sein)
      for (const line of [...text.split('\n'), text]) {
        const g = parseCode(line, d?.abbr ?? new Set())
        guesses.push(g)
        abbr = abbr ?? g.abbr
      }
      const code = text.split('\n').find((l) => /\d\s*\/\s*\d/.test(l))
      if (text.trim()) setSeen((code ?? text.replace(/\s+/g, ' ')).trim().slice(0, 50))
    }
    const merged = guesses.filter((g) => g.num || g.alts?.length).map((g) => ({ ...g, abbr: g.abbr ?? abbr }))
    const d2 = dataRef.current
    if (d2) merged.sort((a, b) => Number(matchScored({ ...b }, d2.index, d2.sets).strong) - Number(matchScored({ ...a }, d2.index, d2.sets).strong))
    for (const g of merged) if (await judge(g, false)) return true
    if (final) {
      if (merged[0] && (await judge(merged[0], true))) return true
      setStatus('Kein Code erkannt. Tipp ihn unten ein, oder versuch ein schärferes Foto vom unteren Kartenrand.')
    }
    return false
  }

  // Laufend scannen, solange das Fenster offen ist
  useEffect(() => {
    if (camError || paused || hits) return
    stop.current = false
    let alive = true
    const loop = async () => {
      await getReader().catch(() => null)
      let round = 0
      while (alive && !stop.current) {
        const v = video.current
        const b = box.current
        if (v && b && v.videoWidth && dataRef.current) {
          const vr = v.getBoundingClientRect()
          const br = b.getBoundingClientRect()
          const scale = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight)
          const offX = (v.videoWidth * scale - vr.width) / 2
          const offY = (v.videoHeight * scale - vr.height) / 2
          const x = (br.left - vr.left + offX) / scale
          const y = (br.top - vr.top + offY) / scale
          const w = br.width / scale
          const h = br.height / scale
          // Bereich um den Rahmen großzügig lesen (Karte liegt selten genau drin); jede dritte Runde das ganze Bild
          const y0 = Math.max(0, y - h * 0.6)
          const y1 = Math.min(v.videoHeight, y + h * 1.6)
          const x0 = Math.max(0, x - w * 0.1)
          const x1 = Math.min(v.videoWidth, x + w * 1.1)
          const crop = round++ % 3 === 2 ? prepare(v, 0, 0, v.videoWidth, v.videoHeight) : prepare(v, x0, y0, x1 - x0, y1 - y0)
          if (await readCrops([crop], false)) return
        }
        await new Promise((r) => setTimeout(r, 300))
      }
    }
    void loop()
    return () => {
      alive = false
    }
  }, [camError, paused, hits])

  const fromFile = (f: File) => {
    setPaused(true)
    setHits(null)
    setStatus('Lese das Foto …')
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      // erst der untere Rand (dort steht der Code), dann das ganze Bild
      const crops = [prepare(img, 0, h * 0.75, w, h * 0.25), prepare(img, 0, 0, w, h)]
      URL.revokeObjectURL(img.src)
      stop.current = false
      void readCrops(crops, true)
    }
    img.src = URL.createObjectURL(f)
  }

  const again = () => {
    weak.current = { key: '', n: 0 }
    setHits(null)
    setSeen('')
    setStatus('Suche Code …')
    setPaused(false)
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
            <div ref={box} className="scan-box">
              <span className="c tl" />
              <span className="c tr" />
              <span className="c bl" />
              <span className="c br" />
            </div>
          </div>
        ) : (
          <p className="muted">{camError}</p>
        )}
        {!camError && (
          <p className="muted small">
            Halte den <strong>unteren Rand der Karte</strong> mit dem Code (z. B. „SVI 081/198“) nah und gut beleuchtet in den Rahmen. Der Scan läuft von selbst.
          </p>
        )}
        <p className="scan-status small">
          {status}
          {seen && !hits && status.startsWith('Suche') ? <span className="muted"> Gelesen: „{seen}“</span> : null}
        </p>
        <div className="btn-row">
          {(hits || paused) && !camError && (
            <button className="btn primary" onClick={again}>
              Neu scannen
            </button>
          )}
          <button className="btn" onClick={() => file.current?.click()}>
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
            const g = parseCode(code, data?.abbr ?? new Set())
            setPaused(true)
            setHits(null)
            stop.current = false
            void judge(g, true).then((ok) => !ok && setStatus(`Zu „${code}“ habe ich keine Karte gefunden.`))
          }}
        >
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code eintippen, z. B. SVI 081/198" />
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
