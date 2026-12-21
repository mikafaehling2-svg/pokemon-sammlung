import { createClient } from '@supabase/supabase-js'

// Beide Werte sind öffentlich; den Schutz der Daten übernehmen die Zugriffsregeln in supabase/schema.sql.
const URL = 'https://rsrxtbafimxtbhlpzscg.supabase.co'
const KEY = 'sb_publishable_2Ads_C9Qo50Yk2T3_dDX3g_BLeirtAS'

export const supabase = createClient(URL, KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** Adresse, zu der Login-Links zurückführen (ohne #-Pfad, damit der HashRouter nicht stört). */
export const appUrl = () => window.location.origin + import.meta.env.BASE_URL
