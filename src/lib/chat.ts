/** Chat zwischen Nutzern: Nachrichten, ungelesene Nachrichten, Live-Updates. */
import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import type { Profile } from './social'

export type Message = {
  id: string
  sender: string
  recipient: string
  body: string
  card_id: string | null
  created_at: string
  read_at: string | null
}

export type CardOwner = {
  user_id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  variant: string
  quantity: number
  grade: number | null
  grade_kind: string | null
  grader: string | null
  for_sale: boolean
  friend: boolean
}

type State = { userId: string | null; loaded: boolean; missing: boolean; messages: Message[]; profiles: Map<string, Profile> }
let state: State = { userId: null, loaded: false, missing: false, messages: [], profiles: new Map() }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

const PROFILE_COLS = 'id,username,display_name,avatar_url,is_public'

async function loadProfiles(ids: string[]) {
  const need = ids.filter((id) => !state.profiles.has(id))
  if (!need.length) return
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', need)
  const profiles = new Map(state.profiles)
  for (const p of (data as Profile[]) ?? []) profiles.set(p.id, p)
  set({ profiles })
}

async function load(uid: string) {
  const { data, error } = await supabase.from('messages').select('*').order('created_at', { ascending: true }).limit(2000)
  if (state.userId !== uid) return
  if (error) {
    // Tabelle gibt es noch nicht: 004_chat_grading.sql ist noch nicht ausgeführt
    set({ loaded: true, missing: true })
    return
  }
  const messages = (data as Message[]) ?? []
  set({ loaded: true, missing: false, messages })
  await loadProfiles([...new Set(messages.map((m) => (m.sender === uid ? m.recipient : m.sender)))])
}

function upsert(m: Message) {
  const i = state.messages.findIndex((x) => x.id === m.id)
  const messages = [...state.messages]
  if (i >= 0) messages[i] = m
  else messages.push(m)
  set({ messages })
  const other = m.sender === state.userId ? m.recipient : m.sender
  void loadProfiles([other])
}

export function useChatSync(userId: string | null) {
  useEffect(() => {
    if (state.userId === userId) return
    set({ userId, loaded: !userId, missing: false, messages: [] })
    if (!userId) return
    void load(userId)
    const ch = supabase
      .channel('nachrichten-' + userId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${userId}` }, (p) =>
        upsert(p.new as Message),
      )
      .subscribe()
    // Falls Live-Updates nicht ankommen: alle 30 s neu laden, wenn das Fenster offen ist
    const t = setInterval(() => document.visibilityState === 'visible' && void load(userId), 30000)
    return () => {
      clearInterval(t)
      void supabase.removeChannel(ch)
    }
  }, [userId])
}

export function useChat() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export type Conversation = { other: string; last: Message; unread: number }

export function conversations(s: State): Conversation[] {
  const by = new Map<string, Conversation>()
  for (const m of s.messages) {
    const other = m.sender === s.userId ? m.recipient : m.sender
    const c = by.get(other) ?? { other, last: m, unread: 0 }
    c.last = m
    if (m.recipient === s.userId && !m.read_at) c.unread++
    by.set(other, c)
  }
  return [...by.values()].sort((a, b) => b.last.created_at.localeCompare(a.last.created_at))
}

export const unreadCount = (s: State) => s.messages.filter((m) => m.recipient === s.userId && !m.read_at).length

export async function sendMessage(to: string, body: string, cardId?: string | null) {
  const text = body.trim()
  if (!text) return null
  const { data, error } = await supabase
    .from('messages')
    .insert({ recipient: to, body: text.slice(0, 2000), card_id: cardId ?? null })
    .select()
    .single()
  if (error) return error.message.includes('row-level security') ? 'Diese Person nimmt gerade keine Nachrichten von dir an.' : error.message
  upsert(data as Message)
  return null
}

export async function markRead(other: string) {
  const ids = state.messages.filter((m) => m.sender === other && m.recipient === state.userId && !m.read_at).map((m) => m.id)
  if (!ids.length) return
  const now = new Date().toISOString()
  set({ messages: state.messages.map((m) => (ids.includes(m.id) ? { ...m, read_at: now } : m)) })
  await supabase.from('messages').update({ read_at: now }).in('id', ids)
}

export async function blockUser(other: string) {
  const { error } = await supabase.from('blocks').insert({ blocked: other })
  return error && error.code !== '23505' ? error.message : null
}

export async function cardOwners(cardId: string): Promise<CardOwner[] | null> {
  const { data, error } = await supabase.rpc('card_owners', { p_card: cardId })
  if (error) return null
  return (data as CardOwner[]) ?? []
}
