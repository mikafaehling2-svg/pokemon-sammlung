// Texterkennung (Kamera-Scan, PaddleOCR-Modelle) selbst ausliefern statt von einem fremden CDN zu laden.
// Läuft vor jedem Build (npm run build) und kopiert nach public/ocr/.
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const out = 'public/ocr'
mkdirSync(out, { recursive: true })
const models = 'node_modules/@gutenye/ocr-models/assets'
for (const f of ['ch_PP-OCRv4_det_infer.onnx', 'ch_PP-OCRv4_rec_infer.onnx', 'ppocr_keys_v1.txt']) copyFileSync(join(models, f), join(out, f))
console.log('OCR-Dateien kopiert')
