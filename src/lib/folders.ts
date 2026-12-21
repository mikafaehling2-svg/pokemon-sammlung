/** Eigene Ordner in der Sammlung (Tabelle folders + folder_items, siehe supabase/006_ordner.sql) */
import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

export type Folder = { id: string; user_id: string; name: string; visible_to_friends: boolean; created_at: string }
export type FolderLink = { folder_id: string; item_id: string; added_at: string }

type State = { userId: string | null; loaded: boolean; missing: boolean; folders: Folder[]; links: FolderLink[] }
let state: State = { userId: null, loaded: false, missing: false, folders: [], links: [] }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

const isMissing = (msg?: string) => !!msg && /folder/i.test(msg) && /(does not exist|schema cache|not find)/i.test(msg)

async function load(uid: string) {
  const [f, l] = await Promise.all([
    supabase.from('folders').select('*').eq('user_id', uid).order('created_at'),
    supabase.from('folder_items').select('folder_id,item_id,added_at').eq('user_id', uid),
  ])
  if (state.userId !== uid) return
  set({ loaded: true, missing: isMissing(f.error?.message), folders: (f.data as Folder[]) ?? [], links: (l.data as FolderLink[]) ?? [] })
}

export function useFolderSync(userId: string | null) {
  useEffect(() => {
    if (!userId) set({ userId: null, loaded: false, folders: [], links: [] })
    else if (state.userId !== userId) {
      set({ userId, loaded: false })
      void load(userId)
    }
  }, [userId])
}

export function useFolders() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

function check(error: { message: string } | null) {
  if (!error) return
  if (isMissing(error.message)) throw new Error('Ordner sind noch nicht eingerichtet (006_ordner.sql im Supabase SQL Editor ausführen).')
  throw new Error(error.message)
}

export async function createFolder(name: string): Promise<Folder> {
  const { data, error } = await supabase.from('folders').insert({ name: name.trim() }).select().single()
  check(error)
  set({ folders: [...state.folders, data as Folder] })
  return data as Folder
}

export async function updateFolder(id: string, patch: Partial<Pick<Folder, 'name' | 'visible_to_friends'>>) {
  const { data, error } = await supabase.from('folders').update(patch).eq('id', id).select().single()
  check(error)
  set({ folders: state.folders.map((f) => (f.id === id ? (data as Folder) : f)) })
}

export async function deleteFolder(id: string) {
  const { error } = await supabase.from('folders').delete().eq('id', id)
  check(error)
  set({ folders: state.folders.filter((f) => f.id !== id), links: state.links.filter((l) => l.folder_id !== id) })
}

export async function addToFolder(folderId: string, itemIds: string[]) {
  const have = new Set(state.links.filter((l) => l.folder_id === folderId).map((l) => l.item_id))
  const rows = itemIds.filter((i) => !have.has(i)).map((item_id) => ({ folder_id: folderId, item_id }))
  if (!rows.length) return
  const { data, error } = await supabase.from('folder_items').insert(rows).select('folder_id,item_id,added_at')
  check(error)
  set({ links: [...state.links, ...((data as FolderLink[]) ?? [])] })
}

export async function removeFromFolder(folderId: string, itemIds: string[]) {
  const { error } = await supabase.from('folder_items').delete().eq('folder_id', folderId).in('item_id', itemIds)
  check(error)
  const gone = new Set(itemIds)
  set({ links: state.links.filter((l) => !(l.folder_id === folderId && gone.has(l.item_id))) })
}

/** Nach dem Löschen von Sammlungseinträgen (die Datenbank räumt selbst auf) */
export function forgetItems(itemIds: string[]) {
  const gone = new Set(itemIds)
  set({ links: state.links.filter((l) => !gone.has(l.item_id)) })
}

export async function friendFolders(friend: string): Promise<{ id: string; name: string; cards: string[] }[]> {
  const { data } = await supabase.rpc('friend_folders', { friend })
  return (data as { id: string; name: string; cards: string[] }[]) ?? []
}
