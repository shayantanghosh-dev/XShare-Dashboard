import { useAuth } from './auth/useAuth.js'
import { PasswordRecovery } from './auth/PasswordRecovery.jsx'
import { AuthScreen } from './auth/AuthScreen.jsx'
import App from './App.jsx'

/**
 * Top-level gate: shows a splash while the session resolves, the auth screen
 * when signed out, and the full dashboard when signed in. The whole site is
 * behind the login wall by design.
 */
export default function Root() {
  const { session, loading, recovering } = useAuth()

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-spinner" />
        <span>Loading XShare…</span>
      </div>
    )
  }

  if (recovering) return <PasswordRecovery />

  return session ? <App /> : <AuthScreen />
}
