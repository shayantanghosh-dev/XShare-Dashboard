import { useState, useEffect } from 'react'
import { supabase } from '../supabase.js'
import { AuthContext } from './auth-context.js'

/**
 * Tracks the Supabase auth session and exposes it to the app.
 *   { session, user, loading, signOut }
 * `loading` is true until the initial getSession() resolves so we can show a
 * splash instead of flashing the login screen for already-signed-in users.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [recovering, setRecovering] = useState(() =>
    window.location.pathname === '/reset-password' ||
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
  )

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data?.session ?? null)
      setLoading(false)
    }).catch(() => { if (active) setLoading(false) })

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(newSession)
      setLoading(false)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const value = {
    session,
    user: session?.user ?? null,
    loading,
    recovering,
    finishRecovery: () => {
      window.history.replaceState(null, '', '/')
      setRecovering(false)
    },
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
