/** Eigene Fotos von Karten: verkleinern, in Supabase Storage („fotos“) hochladen, Link bauen. */
import { supabase } from './supabase'

const BUCKET = 'fotos'
const MAX = 1600

export const photoUrl = (path: string | null | undefined) => (path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : undefined)

/** Bild auf höchstens 1600 px (lange Seite) verkleinern und als JPEG ausgeben */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const f = Math.min(1, MAX / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * f)
  c.height = Math.round(bmp.height * f)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht umgewandelt werden.'))), 'image/jpeg', 0.88))
}

/** Lädt ein Foto in den Ordner des Nutzers und gibt den Speicherpfad zurück */
export async function uploadPhoto(userId: string, file: File): Promise<string> {
  const blob = await shrink(file)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) {
    if (/bucket not found/i.test(error.message)) throw new Error('Fotos sind noch nicht eingerichtet (005_fotos_profil.sql im Supabase SQL Editor ausführen).')
    throw new Error(error.message)
  }
  return path
}

export async function deletePhoto(path: string | null | undefined) {
  if (path) await supabase.storage.from(BUCKET).remove([path])
}
