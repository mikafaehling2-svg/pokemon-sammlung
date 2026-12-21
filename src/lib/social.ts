import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

export type Profile = { id: string; username: string | null; display_name: string | null; avatar_url: string | null; is_public: boolean }
export type Friendship = { id: string; requester: string; addressee: string; status: 'pending' | 'accepted'; created_at: string }
export type FriendCard = { card_id: string; status: string; variant: string; language: string; quantity: number; grade: number | null; grade_kind: string | null; grader: string | null; photo_path?: string | null }
export type TradeMatch = { friend: string; card_id: string; direction: 'they_sell' | 'i_sell' }

export const USERNAME_RE = /^[a-z0-9_]{3,24}$/

// ---------- eigener Profil- und Freundesstand ----------

type State = {
  userId: string | null
  me: Profile | null
  loaded: boolean
  friendships: Friendship[]
  profiles: Map<string, Profile>
  matches: TradeMatch[]
}
let state: State = { userId: null, me: null, loaded: false, friendships: [], profiles: new Map(), matches: [] }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

export async function refreshSocial() {
  const uid = state.userId
  if (!uid) return
  let { data: me } = await supabase.from('profiles').select('id,username,display_name,avatar_url,is_public').eq('id', uid).maybeSingle()
  if (!me) {
    // Profil fehlt (z. B. vor dem Datenbank-Update angemeldet): jetzt anlegen
    const { data: u } = await supabase.auth.getUser()
    const meta = u.user?.user_metadata ?? {}
    const ins = await supabase
      .from('profiles')
      .insert({ id: uid, display_name: meta.full_name ?? u.user?.email?.split('@')[0] ?? null, avatar_url: meta.avatar_url ?? null })
      .select('id,username,display_name,avatar_url,is_public')
      .maybeSingle()
    me = ins.data
  }
  const { data: fr } = await supabase.from('friendships').select('*').order('created_at', { ascending: false })
  const friendships = (fr as Friendship[]) ?? []
  const otherIds = [...new Set(friendships.map((f) => (f.requester === uid ? f.addressee : f.requester)))]
  const profiles = new Map<string, Profile>()
  if (otherIds.length) {
    const { data: ps } = await supabase.from('profiles').select('id,username,display_name,avatar_url,is_public').in('id', otherIds)
    for (const p of (ps as Profile[]) ?? []) profiles.set(p.id, p)
  }
  const { data: m } = await supabase.rpc('trade_matches')
  if (state.userId !== uid) return
  set({ me: (me as Profile) ?? null, loaded: true, friendships, profiles, matches: (m as TradeMatch[]) ?? [] })
}

export function useSocialSync(userId: string | null) {
  useEffect(() => {
    if (state.userId === userId) return
    set({ userId, me: null, loaded: !userId, friendships: [], profiles: new Map(), matches: [] })
    if (userId) void refreshSocial()
  }, [userId])
}

export function useSocial() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function friendIdOf(f: Friendship, me: string) {
  return f.requester === me ? f.addressee : f.requester
}

// ---------- Aktionen ----------

function msg(e: { message: string; code?: string } | null) {
  if (!e) return null
  if (e.code === '23505') return 'Gibt es schon.'
  return e.message
}

export async function setUsername(username: string) {
  const u = username.trim().toLowerCase()
  if (!USERNAME_RE.test(u)) return '3–24 Zeichen: Kleinbuchstaben, Ziffern und _'
  const { error } = await supabase.from('profiles').update({ username: u }).eq('id', state.userId!)
  if (error) return error.code === '23505' ? 'Dieser Benutzername ist schon vergeben.' : error.message
  await refreshSocial()
  return null
}

export async function updateProfile(patch: Partial<Pick<Profile, 'display_name' | 'is_public'>>) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', state.userId!)
  if (!error) await refreshSocial()
  return msg(error)
}

export async function searchUsers(q: string): Promise<Profile[]> {
  const t = q.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
  if (t.length < 2) return []
  const { data } = await supabase
    .from('profiles')
    .select('id,username,display_name,avatar_url,is_public')
    .ilike('username', `%${t}%`)
    .neq('id', state.userId!)
    .not('username', 'is', null)
    .limit(20)
  return (data as Profile[]) ?? []
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('id,username,display_name,avatar_url,is_public').eq('username', username.toLowerCase()).maybeSingle()
  return (data as Profile) ?? null
}

export async function sendRequest(to: string) {
  const { error } = await supabase.from('friendships').insert({ addressee: to })
  await refreshSocial()
  return error?.code === '23505' ? 'Ihr seid schon befreundet oder es gibt schon eine Anfrage.' : msg(error)
}

export async function acceptRequest(id: string) {
  const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', id)
  await refreshSocial()
  return msg(error)
}

export async function removeFriendship(id: string) {
  const { error } = await supabase.from('friendships').delete().eq('id', id)
  await refreshSocial()
  return msg(error)
}

export async function friendCollection(friend: string): Promise<FriendCard[]> {
  const { data } = await supabase.rpc('friend_collection', { friend })
  return (data as FriendCard[]) ?? []
}

export async function friendWishlist(friend: string): Promise<string[]> {
  const { data } = await supabase.rpc('friend_wishlist', { friend })
  return ((data as { card_id: string }[]) ?? []).map((r) => r.card_id)
}

export type PublicProfile = {
  username: string
  display_name: string | null
  avatar_url: string | null
  items: FriendCard[]
  wish: string[]
}

/** Öffentliches Profil – auch ohne Anmeldung. null, wenn es das Profil nicht gibt oder es nicht öffentlich ist. */
export async function getPublicProfile(username: string): Promise<{ p: PublicProfile | null; error?: string }> {
  const { data, error } = await supabase.rpc('public_profile', { p_username: username.toLowerCase() })
  if (error) return { p: null, error: /public_profile/.test(error.message) ? 'missing' : error.message }
  return { p: (data as PublicProfile) ?? null }
}
