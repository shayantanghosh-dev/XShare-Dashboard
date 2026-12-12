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

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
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
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
