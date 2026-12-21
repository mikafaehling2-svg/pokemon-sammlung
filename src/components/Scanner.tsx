import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSearchIndex, getSetCards, getSets, norm, type SearchEntry, type SetInfo } from '../lib/data'
import { matchScored, parseCode, type ScanGuess } from '../lib/scan'
import { CardGrid } from './CardGrid'
import { IconClose } from './Icons'

type Worker = { recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> }
let workerPromise: Promise<Worker> | null = null
function getWorker() {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(async (T) => {
      const base = import.meta.env.BASE_URL + 'tesseract'
      const w = await T.createWorker('eng', 1, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, gzip: true })
      await w.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/. ' })
      return w as unknown as Worker
    })
    workerPromise.catch(() => (workerPromise = null))
  }
  return workerPromise
}

/** Bildausschnitt vergrößern, grau und kontrastreich machen – hilft der Texterkennung bei der winzigen Schrift. */
function prepare(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number) {
  const scale = Math.min(4, Math.max(1, 1600 / sw))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * scale)
  c.height = Math.round(sh * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    d[i] = d[i + 1] = d[i + 2] = g
    sum += g
  }
  const mean = sum / (d.length / 4)
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] - mean) * 1.8 + 128
    d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, v))
  }
  ctx.putImageData(img, 0, 0)
  return c
}

type Data = { index: SearchEntry[]; sets: SetInfo[]; abbr: Set<string> }

export function Scanner({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [guess, setGuess] = useState<ScanGuess | null>(null)
  const [code, setCode] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [hits, setHits] = useState<{ id: string; name: string; n: string; en?: string; img?: string }[] | null>(null)

  useEffect(() => {
    void Promise.all([getSearchIndex(), getSets()]).then(([index, sets]) =>
      setData({ index, sets, abbr: new Set(sets.flatMap((s) => [s.abbr, s.id]).filter(Boolean).map((x) => norm(x as string))) }),
    )
    void getWorker() // Texterkennung schon mal laden
    let stream: MediaStream | null = null
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
      })
      .catch(() => setCamError('Keine Kamera verfügbar oder Zugriff verweigert. Du kannst stattdessen ein Foto auswählen.'))
    if (!navigator.mediaDevices) setCamError('Dieser Browser erlaubt hier keinen Kamerazugriff. Du kannst stattdessen ein Foto auswählen.')
    return () => stream?.getTracks().forEach((t) => t.stop())
  }, [])

  const find = async (g: ScanGuess) => {
    if (!data) return
    const { entries, strong } = matchScored(g, data.index, data.sets)
    const sids = [...new Set(entries.map((e) => e[0].slice(0, e[0].lastIndexOf('-'))))]
    const imgs = new Map<string, string | undefined>()
    await Promise.all(sids.map(async (sid) => (await getSetCards(sid)).forEach((c) => imgs.set(c.id, c.img))))
    const list = entries.map(([id, name, n, en]) => ({ id, name, n, en, img: imgs.get(id) }))
    setHits(list)
    // Nur direkt öffnen, wenn Set-Kürzel oder Gesamtzahl bestätigen – sonst Auswahl zeigen
    if (list.length === 1 && strong) {
      onClose()
      navigate(`/karte/${encodeURIComponent(list[0].id)}`)
    }
  }

  const read = async (canvases: HTMLCanvasElement[]) => {
    setBusy('Lese den Code …')
    try {
      const w = await getWorker()
      let g: ScanGuess | null = null
      let firstWithNum: ScanGuess | null = null
      let abbr: string | undefined
      // Alle Ausschnitte lesen, bis ein Treffer durch Kürzel oder Gesamtzahl bestätigt ist.
      // Ein Kürzel aus einem Ausschnitt wird mit der Nummer aus einem anderen kombiniert.
      const guesses: ScanGuess[] = []
      for (const c of canvases) {
        const { data: r } = await w.recognize(c)
        const cur = parseCode(r.text, data?.abbr ?? new Set())
        guesses.push(cur)
        abbr = abbr ?? cur.abbr
        let done = false
        for (const x of guesses) {
          const cand = { ...x, abbr: x.abbr ?? abbr }
          if (data && (cand.num || cand.alts?.length) && matchScored(cand, data.index, data.sets).strong) {
            g = cand
            done = true
            break
          }
        }
        if (done) break
        if (!firstWithNum && cur.num) firstWithNum = cur
      }
      if (!g) g = firstWithNum ? { ...firstWithNum, abbr: firstWithNum.abbr ?? abbr } : (guesses.at(-1) ?? null)
      if (g && data) await find(g)
      else setHits([])
      setGuess(g ? { ...g } : null)
      setCode(g?.num ? [g.abbr, g.num + (g.total ? '/' + g.total : '')].filter(Boolean).join(' ') : '')
    } catch {
      setGuess({ text: '' })
      setHits([])
    } finally {
      setBusy(null)
    }
  }

  const snap = () => {
    const v = video.current
    const f = frame.current
    if (!v || !f || !v.videoWidth) return
    const vr = v.getBoundingClientRect()
    const fr = f.getBoundingClientRect()
    const scale = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight)
    const offX = (v.videoWidth * scale - vr.width) / 2
    const offY = (v.videoHeight * scale - vr.height) / 2
    const x = (fr.left - vr.left + offX) / scale
    const y = (fr.top - vr.top + offY) / scale
    const w = fr.width / scale
    const h = fr.height / scale
    // unterer Kartenrand: links (neuere Karten) und ganze Breite (ältere Karten mit Nummer rechts)
    const left = prepare(v, x, y + h * 0.88, w * 0.5, h * 0.12)
    const right = prepare(v, x + w * 0.5, y + h * 0.88, w * 0.5, h * 0.12)
    const strip = prepare(v, x, y + h * 0.84, w, h * 0.16)
    void read([left, right, strip])
  }

  const fromFile = (f: File) => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      // Code sitzt je nach Ära unten links (neu) oder unten rechts (alt): mehrere Ausschnitte probieren
      const crops = [
        prepare(img, 0, h * 0.9, w * 0.5, h * 0.1),
        prepare(img, w * 0.5, h * 0.9, w * 0.5, h * 0.1),
        prepare(img, 0, h * 0.84, w, h * 0.16),
        prepare(img, 0, 0, w, h),
      ]
      URL.revokeObjectURL(img.src)
      void read(crops)
    }
    img.src = URL.createObjectURL(f)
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
            <div ref={frame} className="scan-frame">
              <div className="scan-strip" />
            </div>
          </div>
        ) : (
          <p className="muted">{camError}</p>
        )}
        <p className="muted small">
          Halte die Karte in den Rahmen, so dass der Code unten (z. B. „MEW 199/165“) im hellen Streifen liegt, gut beleuchtet und scharf.
        </p>
        <div className="btn-row">
          {!camError && (
            <button className="btn primary" onClick={snap} disabled={!!busy || !data}>
              {busy ?? 'Scannen'}
            </button>
          )}
          <button className="btn" onClick={() => file.current?.click()} disabled={!!busy}>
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
        {busy && camError && <p className="muted">{busy}</p>}

        {guess && (
          <form
            className="email-form"
            onSubmit={(e) => {
              e.preventDefault()
              const g = parseCode(code, data?.abbr ?? new Set())
              setGuess(g)
              void find(g)
            }}
          >
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code, z. B. MEW 199/165" />
            <button className="btn">Suchen</button>
          </form>
        )}
        {guess && !guess.num && <p className="muted small">Kein Code erkannt{guess.text ? ` (gelesen: „${guess.text.slice(0, 60)}“)` : ''}. Versuch es näher und heller, oder tipp den Code oben ein.</p>}
        {hits && hits.length > 1 && (
          <>
            <p className="muted small">{hits.length} Karten passen. Tipp auf die richtige:</p>
            <div onClick={onClose}>
              <CardGrid cards={hits} />
            </div>
          </>
        )}
        {hits && hits.length === 0 && guess?.num && <p className="muted small">Zu „{code}“ habe ich keine Karte gefunden. Prüf den Code und such erneut.</p>}
      </div>
    </div>
  )
}
