import { useState, useEffect } from 'react'
import { supabase } from '../../supabase.js'
import { useAuth } from '../../auth/useAuth.js'

const EMPTY = {
  full_name: '', headline: '', email: '', phone: '', location: '',
  links: { github: '', linkedin: '', portfolio: '' },
  skills: [], education: [], bio: '',
}

const EMPTY_EDU = { school: '', degree: '', field: '', start: '', end: '', grade: '' }

function Field({ label, hint, children }) {
  return (
    <label className="feature-field">
      <span className="feature-label">{label}{hint && <em className="feature-hint"> · {hint}</em>}</span>
      {children}
    </label>
  )
}

/**
 * Profile setup. One row per user in `profiles`; loaded on mount and saved via
 * upsert. Pre-fills email / name from the auth user on first visit. Feeds the
 * resume builder (contact + skills) and is otherwise the user's home base.
 */
export function ProfileView({ demoStore }) {
  const { user } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [skillInput, setSkillInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('') // '' | 'saved' | 'error'

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const { data, error } = demoStore ? { data: demoStore.getProfile() } : await supabase
        .from('profiles').select('*').eq('id', user.id).maybeSingle()
      if (!active) return
      if (error) console.error('profile load error:', error)
      if (data) {
        setForm({
          full_name: data.full_name || '',
          headline: data.headline || '',
          email: data.email || user?.email || '',
          phone: data.phone || '',
          location: data.location || '',
          links: { github: '', linkedin: '', portfolio: '', ...(data.links || {}) },
          skills: Array.isArray(data.skills) ? data.skills : [],
          education: Array.isArray(data.education) ? data.education : [],
          bio: data.bio || '',
        })
      } else {
        setForm(f => ({
          ...f,
          email: user?.email || '',
          full_name: user?.user_metadata?.full_name || '',
        }))
      }
      setLoading(false)
    }
    load()
    return () => { active = false }
  }, [user, demoStore])

  const set = (field, value) => { setForm(f => ({ ...f, [field]: value })); setStatus('') }
  const setLink = (key, value) => { setForm(f => ({ ...f, links: { ...f.links, [key]: value } })); setStatus('') }

  function addSkills(raw) {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean)
    if (!parts.length) return
    setForm(f => {
      const seen = new Set(f.skills.map(s => s.toLowerCase()))
      const merged = [...f.skills]
      for (const p of parts) if (!seen.has(p.toLowerCase())) { merged.push(p); seen.add(p.toLowerCase()) }
      return { ...f, skills: merged }
    })
    setSkillInput('')
    setStatus('')
  }
  const removeSkill = s => { setForm(f => ({ ...f, skills: f.skills.filter(x => x !== s) })); setStatus('') }
  function onSkillKey(e) {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkills(skillInput) }
  }

  const addEdu = () => setForm(f => ({ ...f, education: [...f.education, { ...EMPTY_EDU }] }))
  const setEdu = (i, key, value) => {
    setForm(f => { const e = f.education.slice(); e[i] = { ...e[i], [key]: value }; return { ...f, education: e } })
    setStatus('')
  }
  const removeEdu = i => setForm(f => ({ ...f, education: f.education.filter((_, j) => j !== i) }))

  async function save() {
    setSaving(true); setStatus('')
    const payload = { ...form, updated_at: new Date().toISOString() }
    if (demoStore) { demoStore.saveProfile(payload); setSaving(false); setStatus('saved'); return }
    payload.id = user.id
    const { error } = await supabase.from('profiles').upsert(payload, { onConflict: 'id' })
    setSaving(false)
    setStatus(error ? 'error' : 'saved')
    if (error) console.error('profile save error:', error)
  }

  if (loading) return <div className="feature-loading">Loading your profile…</div>

  const initials = (form.full_name || form.email || '?')
    .trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="feature-wrap">
      <div className="card profile-head">
        <div className="profile-avatar">{initials}</div>
        <div className="profile-head-text">
          <div className="profile-name">{form.full_name || 'Your name'}</div>
          <div className="profile-headline">{form.headline || 'Add a headline — e.g. CS undergrad · aspiring SWE'}</div>
          <div className="profile-email">{form.email}</div>
        </div>
        <div className="profile-head-actions">
          {status === 'saved' && <span className="feature-saved-pill">✓ Saved</span>}
          {status === 'error' && <span className="feature-error-pill">Save failed</span>}
          <button className="feature-btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </div>

      {/* Basics */}
      <div className="card feature-section">
        <div className="feature-section-title">Basics</div>
        <div className="feature-grid-2">
          <Field label="Full name">
            <input className="feature-input" value={form.full_name} onChange={e => set('full_name', e.target.value)} placeholder="Ada Lovelace" />
          </Field>
          <Field label="Headline" hint="one line">
            <input className="feature-input" value={form.headline} onChange={e => set('headline', e.target.value)} placeholder="Final-year CSE · Full-stack developer" />
          </Field>
        </div>
      </div>

      {/* Contact & links */}
      <div className="card feature-section">
        <div className="feature-section-title">Contact &amp; links</div>
        <div className="feature-grid-2">
          <Field label="Email"><input className="feature-input" type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="you@example.com" /></Field>
          <Field label="Phone"><input className="feature-input" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+91 98765 43210" /></Field>
          <Field label="Location"><input className="feature-input" value={form.location} onChange={e => set('location', e.target.value)} placeholder="Bengaluru, India" /></Field>
          <Field label="Portfolio"><input className="feature-input" value={form.links.portfolio} onChange={e => setLink('portfolio', e.target.value)} placeholder="https://…" /></Field>
          <Field label="GitHub"><input className="feature-input" value={form.links.github} onChange={e => setLink('github', e.target.value)} placeholder="https://github.com/…" /></Field>
          <Field label="LinkedIn"><input className="feature-input" value={form.links.linkedin} onChange={e => setLink('linkedin', e.target.value)} placeholder="https://linkedin.com/in/…" /></Field>
        </div>
      </div>

      {/* Skills */}
      <div className="card feature-section">
        <div className="feature-section-title">Skills</div>
        <div className="chip-input">
          {form.skills.map(s => (
            <span key={s} className="chip">{s}<button type="button" className="chip-x" onClick={() => removeSkill(s)} aria-label={`Remove ${s}`}>×</button></span>
          ))}
          <input
            className="chip-input-field"
            value={skillInput}
            onChange={e => setSkillInput(e.target.value)}
            onKeyDown={onSkillKey}
            onBlur={() => addSkills(skillInput)}
            placeholder={form.skills.length ? 'Add a skill…' : 'React, Python, SQL…  (Enter or comma to add)'}
          />
        </div>
      </div>

      {/* Education */}
      <div className="card feature-section">
        <div className="feature-section-head">
          <div className="feature-section-title">Education</div>
          <button className="feature-btn-ghost" onClick={addEdu}>+ Add</button>
        </div>
        {form.education.length === 0 && <div className="feature-empty-row">No education added yet.</div>}
        {form.education.map((ed, i) => (
          <div key={i} className="edu-row">
            <div className="feature-grid-2">
              <input className="feature-input" value={ed.school} onChange={e => setEdu(i, 'school', e.target.value)} placeholder="Institution" />
              <input className="feature-input" value={ed.degree} onChange={e => setEdu(i, 'degree', e.target.value)} placeholder="Degree (B.Tech)" />
              <input className="feature-input" value={ed.field} onChange={e => setEdu(i, 'field', e.target.value)} placeholder="Field (Computer Science)" />
              <input className="feature-input" value={ed.grade} onChange={e => setEdu(i, 'grade', e.target.value)} placeholder="GPA / % (optional)" />
              <input className="feature-input" value={ed.start} onChange={e => setEdu(i, 'start', e.target.value)} placeholder="Start (2022)" />
              <input className="feature-input" value={ed.end} onChange={e => setEdu(i, 'end', e.target.value)} placeholder="End (2026 / Present)" />
            </div>
            <button className="edu-remove" onClick={() => removeEdu(i)} aria-label="Remove education">✕</button>
          </div>
        ))}
      </div>

      {/* Bio */}
      <div className="card feature-section">
        <div className="feature-section-title">About</div>
        <textarea className="feature-textarea" rows={4} value={form.bio} onChange={e => set('bio', e.target.value)} placeholder="A short professional summary (also used as your resume summary)." />
      </div>

      <div className="feature-footer-bar">
        {status === 'saved' && <span className="feature-saved-pill">✓ Saved</span>}
        {status === 'error' && <span className="feature-error-pill">Save failed — try again</span>}
        <button className="feature-btn-primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </div>
    </div>
  )
}
