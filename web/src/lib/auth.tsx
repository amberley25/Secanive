import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setAccessToken } from './api'

/**
 * Optional Supabase Auth. The publishable key comes from the API at runtime
 * (/api/config), so nothing is baked into the bundle and no secret key ever
 * reaches the browser. Signed-in requests carry the user's access token; the
 * API forwards it to Supabase, where row-level security scopes the data.
 */
interface AuthState {
  enabled: boolean
  ready: boolean
  session: Session | null
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  version: number
  /** Public deployment: analyses by signed-out visitors are not stored. */
  publicDemo: boolean
}

const Ctx = createContext<AuthState>({ enabled: false, ready: true, session: null, signIn: async () => 'disabled', signUp: async () => 'disabled', signOut: async () => {}, version: 0, publicDemo: false })
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<SupabaseClient | null>(null)
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [version, setVersion] = useState(0)
  const [publicDemo, setPublicDemo] = useState(false)

  useEffect(() => {
    let unsub: (() => void) | undefined
    api.get<{ supabase: { url: string; publishable_key: string } | null; public_demo?: boolean }>('/config')
      .then(async cfg => {
        setPublicDemo(!!cfg.public_demo)
        if (!cfg.supabase) return
        const c = createClient(cfg.supabase.url, cfg.supabase.publishable_key, { auth: { persistSession: true, storageKey: 'sentinelai-auth' } })
        setClient(c)
        const { data } = await c.auth.getSession()
        setAccessToken(data.session?.access_token ?? null); setSession(data.session)
        const { data: sub } = c.auth.onAuthStateChange((_e, s) => { setAccessToken(s?.access_token ?? null); setSession(s); setVersion(v => v + 1) })
        unsub = () => sub.subscription.unsubscribe()
      })
      .catch(() => { /* API offline: auth simply unavailable */ })
      .finally(() => setReady(true))
    return () => unsub?.()
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!client) return 'Accounts are not configured on this server.'
    const { error } = await client.auth.signInWithPassword({ email, password })
    return error?.message ?? null
  }, [client])
  const signUp = useCallback(async (email: string, password: string) => {
    if (!client) return 'Accounts are not configured on this server.'
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
    if (error) return error.message
    return data.session ? null : 'CHECK_EMAIL'
  }, [client])
  const signOut = useCallback(async () => { await client?.auth.signOut() }, [client])

  return <Ctx.Provider value={{ enabled: !!client, ready, session, signIn, signUp, signOut, version, publicDemo }}>{children}</Ctx.Provider>
}
