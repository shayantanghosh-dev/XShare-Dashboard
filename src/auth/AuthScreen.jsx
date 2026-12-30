import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '../supabase.js'

export function AuthScreen({ onDemo }) {
  const [showPassword, setShowPassword] = useState(false)
  const [mode, setMode] = useState('login') // 'login' | 'register' | 'forgot'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const isForgot = mode === 'forgot'
  const isRegister = mode === 'register'

  function go(nextMode) {
    setMode(nextMode)
    setPassword('')
    setShowPassword(false)
    setError('')
    setNotice('')
  }

  async function handleEmailSubmit(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (isForgot) {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL("/reset-password", window.location.origin).href,
        })
        if (err) throw err
        setNotice('Password reset link sent. Check your inbox.')
      } else if (isRegister) {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin,
          },
        })
        if (err) throw err
        // No session => email confirmation is enabled; prompt the user.
        if (!data.session) {
          setNotice('Account created. Check your email to confirm, then sign in.')
          setMode('login')
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (err) throw err
      }
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-bg" aria-hidden="true" />
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark">XShare</span>
        </div>
        <p className="auth-tagline">
          Hackathons · Internships · Jobs · Scholarships — plus your personal resume toolkit.
        </p>

        <h1 className="auth-subhead">{isForgot ? 'Reset your password' : isRegister ? 'Create your account' : 'Welcome back'}</h1>

        {error && <div className="auth-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}

        <form className="auth-form" onSubmit={handleEmailSubmit}>
          {isRegister && (
            <label className="auth-field">
              <span className="auth-label">Full name</span>
              <input
                className="auth-input" type="text" required value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ada Lovelace" autoComplete="name"
              />
            </label>
          )}
          <label className="auth-field">
            <span className="auth-label">Email</span>
            <input
              className="auth-input" type="email" required value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com" autoComplete="email"
            />
          </label>
          {!isForgot && (
            <label className="auth-field">
              <span className="auth-label">Password</span>
              <span className="auth-password-wrap"><input
                className="auth-input" type={showPassword ? "text" : "password"} required minLength={isRegister ? 8 : undefined} value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
              /><button type="button" className="auth-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
            </label>
          )}

          <button className="auth-btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : isForgot ? 'Send reset link' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <div className="auth-foot">
          {mode === 'login' ? (
            <>
              <button type="button" className="auth-link" onClick={() => go('register')} disabled={busy}>Create account</button>
              <button type="button" className="auth-link" onClick={() => go('forgot')} disabled={busy}>Forgot password?</button>
            </>
          ) : (
            <button type="button" className="auth-link" onClick={() => go('login')} disabled={busy}>← Back to sign in</button>
          )}
        </div>
        <div className="auth-demo"><button type="button" className="auth-demo-button" disabled={busy} onClick={onDemo}>Explore sample workspace</button><p>No account required. Fictional listings, editable sample resume and local-only changes.</p></div>
      </div>
    </div>
  )
}
