import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

export type Status = 'own' | 'sell' | 'sold'
export type Variant = 'normal' | 'holo' | 'reverse' | 'firstEdition' | 'promo'
export type GradeKind = 'estimate' | 'graded'

export type CollectionItem = {
  id: string
  user_id: string
  card_id: string
  status: Status
  variant: Variant
  language: string
  quantity: number
  buy_price: number | null
  buy_date: string | null
  grade: number | null
  grade_kind: GradeKind | null
  grader: string | null
  nm_price: number | null
  sold_price: number | null
  note: string | null
  is_public: boolean
  hidden_from_friends: boolean
  /** Eigene Verkaufspreise je Note, z. B. {"10": 250} */
  grade_prices?: Record<string, number> | null
  /** eigenes Foto im Speicher „fotos“ */
  photo_path?: string | null
  created_at: string
  updated_at: string
}

export type WishlistItem = {
  id: string
  user_id: string
  card_id: string
  target_price: number | null
  note: string | null
  is_public: boolean
  created_at: string
}

export type NewCollectionItem = Omit<CollectionItem, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export const STATUS_LABEL: Record<Status, string> = { own: 'Besitze ich', sell: 'Zu verkaufen', sold: 'Verkauft' }
export const VARIANT_LABEL: Record<Variant, string> = {
  normal: 'Normal',
  holo: 'Holo',
  reverse: 'Reverse Holo',
  firstEdition: '1. Edition',
  promo: 'Promo-Stempel',
}
export const GRADERS = ['PSA', 'CGC', 'Beckett (BGS)', 'PCA', 'TAG', 'ACE', 'SGC', 'Andere']

// ---------- kleiner Speicher für die Daten des angemeldeten Nutzers ----------

type State = { userId: string | null; loading: boolean; error: string | null; items: CollectionItem[]; wishlist: WishlistItem[] }
let state: State = { userId: null, loading: false, error: null, items: [], wishlist: [] }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

async function loadFor(userId: string) {
  set({ userId, loading: true, error: null })
  const [items, wish] = await Promise.all([
    supabase.from('collection_items').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('wishlist_items').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ])
  if (state.userId !== userId) return
  set({
    loading: false,
    error: items.error?.message ?? wish.error?.message ?? null,
    items: (items.data as CollectionItem[]) ?? [],
    wishlist: (wish.data as WishlistItem[]) ?? [],
  })
}

/** Lädt die Daten, sobald sich der angemeldete Nutzer ändert. */
export function useCollectionSync(userId: string | null) {
  useEffect(() => {
    if (!userId) set({ userId: null, items: [], wishlist: [], loading: false, error: null })
    else if (state.userId !== userId) void loadFor(userId)
  }, [userId])
}

export function useCollection() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

function fail(msg: string): never {
  throw new Error(msg)
}

// Solange 003_freunde.sql noch nicht ausgeführt ist, fehlt die Spalte:
// dann ohne sie speichern statt einen Fehler zu zeigen.
// Gleiches für photo_path (005_fotos_profil.sql).
const OPTIONAL = ['hidden_from_friends', 'photo_path']
function withoutFriendsFlag<T extends object>(row: T): T {
  const copy = { ...row } as Record<string, unknown>
  for (const k of OPTIONAL) delete copy[k]
  return copy as T
}
const missingFlag = (msg?: string) => !!msg && OPTIONAL.some((k) => msg.includes(k))

/** Alle eigenen Einträge (Sammlung oder Wunschliste) auf einmal öffentlich zeigen oder verbergen */
export async function setAllPublic(table: 'collection_items' | 'wishlist_items', value: boolean) {
  const { error } = await supabase.from(table).update({ is_public: value }).eq('user_id', state.userId!)
  if (error) fail(error.message)
  if (table === 'collection_items') set({ items: state.items.map((i) => ({ ...i, is_public: value })) })
  else set({ wishlist: state.wishlist.map((w) => ({ ...w, is_public: value })) })
}

export async function addItem(item: NewCollectionItem) {
  let { data, error } = await supabase.from('collection_items').insert(item).select().single()
  if (error && missingFlag(error.message)) {
    ;({ data, error } = await supabase.from('collection_items').insert(withoutFriendsFlag(item)).select().single())
  }
  if (error) fail(error.message)
  set({ items: [data as CollectionItem, ...state.items] })
  return data as CollectionItem
}

/** Mehrere neue Einträge auf einmal (Mehrfachauswahl in der Suche) */
export async function addItems(rows: NewCollectionItem[]) {
  if (!rows.length) return [] as CollectionItem[]
  let { data, error } = await supabase.from('collection_items').insert(rows).select()
  if (error && missingFlag(error.message)) {
    ;({ data, error } = await supabase.from('collection_items').insert(rows.map(withoutFriendsFlag)).select())
  }
  if (error) fail(error.message)
  const added = (data as CollectionItem[]) ?? []
  set({ items: [...added, ...state.items] })
  return added
}

export async function updateItem(id: string, patch: Partial<NewCollectionItem>) {
  let { data, error } = await supabase.from('collection_items').update(patch).eq('id', id).select().single()
  if (error && missingFlag(error.message)) {
    ;({ data, error } = await supabase.from('collection_items').update(withoutFriendsFlag(patch)).eq('id', id).select().single())
  }
  if (error) fail(error.message)
  set({ items: state.items.map((i) => (i.id === id ? (data as CollectionItem) : i)) })
}

export async function deleteItem(id: string) {
  const { error } = await supabase.from('collection_items').delete().eq('id', id)
  if (error) fail(error.message)
  set({ items: state.items.filter((i) => i.id !== id) })
}

/** Mehrere Einträge auf einmal löschen (Fotos gibt der Aufrufer frei) */
export async function deleteItems(ids: string[]) {
  if (!ids.length) return
  const { error } = await supabase.from('collection_items').delete().in('id', ids)
  if (error) fail(error.message)
  const gone = new Set(ids)
  set({ items: state.items.filter((i) => !gone.has(i.id)) })
}

export async function addWish(card_id: string, target_price: number | null) {
  const { data, error } = await supabase
    .from('wishlist_items')
    .upsert({ card_id, target_price }, { onConflict: 'user_id,card_id' })
    .select()
    .single()
  if (error) fail(error.message)
  set({ wishlist: [data as WishlistItem, ...state.wishlist.filter((w) => w.card_id !== card_id)] })
}

export async function removeWish(id: string) {
  const { error } = await supabase.from('wishlist_items').delete().eq('id', id)
  if (error) fail(error.message)
  set({ wishlist: state.wishlist.filter((w) => w.id !== id) })
}

export function gradeLabel(i: Pick<CollectionItem, 'grade' | 'grade_kind' | 'grader'>) {
  if (i.grade == null) return null
  const g = i.grade.toLocaleString('de-DE')
  return i.grade_kind === 'graded' ? `${i.grader ?? 'Grade'} ${g}` : `~${g} geschätzt`
}
