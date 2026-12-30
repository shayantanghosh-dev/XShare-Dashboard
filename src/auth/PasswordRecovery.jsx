import { useState } from 'react'
import { supabase } from '../supabase.js'
import { useAuth } from './useAuth.js'

export function PasswordRecovery() {
  const { session, finishRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password.length < 12 || new TextEncoder().encode(password).length > 72 || password !== confirm) {
      setError('Use at least 12 characters (maximum 72 UTF-8 bytes) and enter matching passwords.')
      return
    }
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setUpdated(true)
      setPassword('')
      setConfirm('')
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) setError('Password updated. Sign out before continuing.')
    } catch (err) {
      setError(err?.status === 429 ? 'Too many attempts. Please try again later.' : 'Unable to update your password. Request a new recovery link if needed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-bg" aria-hidden="true" />
      <div className="auth-card">
        <div className="auth-brand"><span className="auth-brand-mark">XShare</span></div>
        <h1 className="auth-subhead">Set a new password</h1>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {updated ? (
          <>
            <div className="auth-notice" role="status">Your password has been updated.</div>
            <button className="auth-btn-primary" disabled={busy || Boolean(session)} onClick={finishRecovery}>Return to sign in</button>
            {session && <button className="auth-link" disabled={busy} onClick={async () => {
              const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
              if (signOutError) setError(signOutError.message)
            }}>Sign out</button>}
          </>
        ) : !session ? (
          <>
            <div className="auth-notice" role="status">Your recovery link is invalid or expired. Request a new link from the sign-in screen.</div>
            <button className="auth-btn-primary" onClick={finishRecovery}>Return to sign in</button>
          </>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field">
              <span className="auth-label">New password</span>
              <input className="auth-input" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
            </label>
            <label className="auth-field">
              <span className="auth-label">Confirm password</span>
              <input className="auth-input" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} disabled={busy} />
            </label>
            <button className="auth-btn-primary" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
