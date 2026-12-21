import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { appUrl, supabase } from './supabase'

type Auth = {
  session: Session | null
  ready: boolean
  signInWithGoogle: () => Promise<void>
  signInWithEmail: (email: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const Ctx = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
      // ?code=… aus der Adresse entfernen, nachdem der Login abgeschlossen ist
      if (window.location.search.includes('code=')) {
        const back = sessionStorage.getItem('nach-login') ?? window.location.hash
        sessionStorage.removeItem('nach-login')
        window.history.replaceState(null, '', window.location.pathname + back)
        window.dispatchEvent(new HashChangeEvent('hashchange'))
      }
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const value: Auth = {
    session,
    ready,
    async signInWithGoogle() {
      sessionStorage.setItem('nach-login', window.location.hash)
      await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl() } })
    },
    async signInWithEmail(email) {
      sessionStorage.setItem('nach-login', window.location.hash)
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl() } })
      return error ? error.message : null
    },
    async signOut() {
      await supabase.auth.signOut()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const a = useContext(Ctx)
  if (!a) throw new Error('useAuth außerhalb von AuthProvider')
  return a
}
