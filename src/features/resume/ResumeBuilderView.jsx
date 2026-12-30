import { useState, useEffect, useMemo, useCallback } from 'react'
import { supabase } from '../../supabase.js'
import { useAuth } from '../../auth/useAuth.js'
import { scoreResume } from '../../lib/atsScoring.js'
import { ScoreRing } from '../../components/ScoreRing.jsx'
import { FileText } from 'lucide-react'

const clone = d => JSON.parse(JSON.stringify(d))

const makeBlank = () => ({
  contact: { name: '', email: '', phone: '', location: '', links: { github: '', linkedin: '', portfolio: '' } },
  summary: '', experience: [], education: [], projects: [], skills: [], certifications: [], achievements: [],
})

function fromProfile(p) {
  const b = makeBlank()
  if (!p) return b
  b.contact.name = p.full_name || ''
  b.contact.email = p.email || ''
  b.contact.phone = p.phone || ''
  b.contact.location = p.location || ''
  b.contact.links = { github: p.links?.github || '', linkedin: p.links?.linkedin || '', portfolio: p.links?.portfolio || '' }
  b.summary = p.bio || ''
  b.skills = Array.isArray(p.skills) ? [...p.skills] : []
  b.education = Array.isArray(p.education)
    ? p.education.map(e => ({ school: e.school || '', degree: e.degree || '', field: e.field || '', start: e.start || '', end: e.end || '', grade: e.grade || '' }))
    : []
  return b
}

function normalizeData(raw) {
  const b = makeBlank()
  if (!raw || typeof raw !== 'object') return b
  const arr = v => (Array.isArray(v) ? v : [])
  return {
    contact: { ...b.contact, ...(raw.contact || {}), links: { ...b.contact.links, ...((raw.contact || {}).links || {}) } },
    summary: raw.summary || '',
    experience: arr(raw.experience).map(e => ({ company: '', role: '', location: '', start: '', end: '', ...e, bullets: arr(e.bullets) })),
    education: arr(raw.education).map(e => ({ school: '', degree: '', field: '', start: '', end: '', grade: '', ...e })),
    projects: arr(raw.projects).map(p => ({ name: '', link: '', ...p, tech: arr(p.tech), bullets: arr(p.bullets) })),
    skills: Array.isArray(raw.skills) ? raw.skills : (typeof raw.skills === 'string' ? raw.skills.split(',').map(s => s.trim()).filter(Boolean) : []),
    certifications: arr(raw.certifications).map(c => ({ name: '', issuer: '', date: '', ...c })),
    achievements: arr(raw.achievements),
  }
}

function ResumePreview({ data: d }) {
  const c = d.contact || {}
  const links = c.links || {}
  const contactBits = [c.email, c.phone, c.location].filter(Boolean)
  const linkBits = [links.portfolio, links.github, links.linkedin].filter(Boolean)
  const skills = (d.skills || []).filter(Boolean)
  const ach = (d.achievements || []).filter(b => b && b.trim())
  const bl = arr => (arr || []).filter(b => b && b.trim())

  return (
    <div className="resume-paper">
      <div className="rp-name">{c.name || 'Your Name'}</div>
      {contactBits.length > 0 && <div className="rp-contact">{contactBits.join('  |  ')}</div>}
      {linkBits.length > 0 && <div className="rp-contact rp-links">{linkBits.join('  |  ')}</div>}

      {d.summary && d.summary.trim() && (<><div className="rp-h2">Summary</div><div className="rp-text">{d.summary}</div></>)}

      {(d.experience || []).length > 0 && (<>
        <div className="rp-h2">Experience</div>
        {d.experience.map((e, i) => (
          <div key={i} className="rp-item">
            <div className="rp-row">
              <span className="rp-role">{[e.role, e.company].filter(Boolean).join(' · ') || 'Role'}</span>
              <span className="rp-dates">{[e.start, e.end].filter(Boolean).join(' – ')}</span>
            </div>
            {e.location && <div className="rp-org">{e.location}</div>}
            {bl(e.bullets).length > 0 && <ul className="rp-bullets">{bl(e.bullets).map((b, j) => <li key={j}>{b}</li>)}</ul>}
          </div>
        ))}
      </>)}

      {(d.projects || []).length > 0 && (<>
        <div className="rp-h2">Projects</div>
        {d.projects.map((p, i) => (
          <div key={i} className="rp-item">
            <div className="rp-row">
              <span className="rp-role">{p.name || 'Project'}</span>
              {p.link && <span className="rp-dates">{p.link.replace(/^https?:\/\//, '')}</span>}
            </div>
            {(p.tech || []).filter(Boolean).length > 0 && <div className="rp-org">{p.tech.filter(Boolean).join(', ')}</div>}
            {bl(p.bullets).length > 0 && <ul className="rp-bullets">{bl(p.bullets).map((b, j) => <li key={j}>{b}</li>)}</ul>}
          </div>
        ))}
      </>)}

      {(d.education || []).length > 0 && (<>
        <div className="rp-h2">Education</div>
        {d.education.map((e, i) => (
          <div key={i} className="rp-item">
            <div className="rp-row">
              <span className="rp-role">{[[e.degree, e.field].filter(Boolean).join(', '), e.school].filter(Boolean).join(' — ') || 'Education'}</span>
              <span className="rp-dates">{[e.start, e.end].filter(Boolean).join(' – ')}</span>
            </div>
            {e.grade && <div className="rp-org">{e.grade}</div>}
          </div>
        ))}
      </>)}

      {skills.length > 0 && (<><div className="rp-h2">Skills</div><div className="rp-text">{skills.join('  ·  ')}</div></>)}

      {(d.certifications || []).length > 0 && (<>
        <div className="rp-h2">Certifications</div>
        {d.certifications.map((cert, i) => (
          <div key={i} className="rp-text">{[cert.name, cert.issuer, cert.date].filter(Boolean).join(' — ')}</div>
        ))}
      </>)}

      {ach.length > 0 && (<><div className="rp-h2">Achievements</div><ul className="rp-bullets">{ach.map((b, i) => <li key={i}>{b}</li>)}</ul></>)}
    </div>
  )
}

/**
 * Resume builder. Sectioned editor on the left, live preview + ATS score on the
 * right. Resumes are rows in `resumes` (data is JSON). Explicit save; switching
 * resumes flushes unsaved edits first. PDF export uses @react-pdf for real text.
 */
export function ResumeBuilderView({ demoStore }) {
  const { user } = useAuth()
  const [resumes, setResumes] = useState([])
  const [profile, setProfile] = useState(null)
  const [currentId, setCurrentId] = useState(null)
  const [title, setTitle] = useState('')
  const [data, setData] = useState(makeBlank)
  const [skillInput, setSkillInput] = useState('')
  const [loadingList, setLoadingList] = useState(true)
  const [loadingDoc, setLoadingDoc] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState('') // '' | 'saved' | 'error'

  const scoring = useMemo(() => scoreResume({ structured: data }), [data])

  useEffect(() => {
    let active = true
    async function init() {
      const [{ data: list }, { data: prof }] = demoStore ? [{ data: demoStore.listResumes() }, { data: demoStore.getProfile() }] : await Promise.all([
        supabase.from('resumes').select('id,title,updated_at').eq('user_id', user.id).order('updated_at', { ascending: false }),
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      ])
      if (!active) return
      setProfile(prof || null)
      setResumes(list || [])
      if (list && list.length) {
        const { data: doc } = demoStore ? { data: demoStore.getResume(list[0].id) } : await supabase.from('resumes').select('*').eq('id', list[0].id).single()
        if (active && doc) {
          setCurrentId(doc.id)
          setTitle(doc.title || 'Untitled Resume')
          setData(normalizeData(doc.data))
        }
      }
      setLoadingList(false)
    }
    init()
    return () => { active = false }
  }, [user, demoStore])

  const save = useCallback(async () => {
    if (!currentId) return
    setSaving(true)
    const payload = { title: title || 'Untitled Resume', data, updated_at: new Date().toISOString() }
    const { error } = demoStore ? (demoStore.saveResume(currentId, payload), {}) : await supabase.from('resumes')
      .update(payload)
      .eq('id', currentId)
    setSaving(false)
    if (error) { setStatus('error'); console.error('resume save error:', error); return }
    setDirty(false)
    setStatus('saved')
    setResumes(rs => rs.map(r => (r.id === currentId ? { ...r, title: title || 'Untitled Resume' } : r)))
  }, [currentId, title, data, demoStore])

  // ── mutation helpers ──
  const mutate = fn => { setDirty(true); setStatus(''); setData(d => { const c = clone(d); fn(c); return c }) }
  const setTitleSafe = v => { setTitle(v); setDirty(true); setStatus('') }
  const setContact = (k, v) => mutate(d => { d.contact[k] = v })
  const setLink = (k, v) => mutate(d => { d.contact.links[k] = v })
  const setSummary = v => mutate(d => { d.summary = v })

  const addExp = () => mutate(d => { d.experience.push({ company: '', role: '', location: '', start: '', end: '', bullets: [] }) })
  const setExp = (i, k, v) => mutate(d => { d.experience[i][k] = v })
  const setExpBullets = (i, text) => mutate(d => { d.experience[i].bullets = text.split('\n') })
  const rmExp = i => mutate(d => { d.experience.splice(i, 1) })

  const addProj = () => mutate(d => { d.projects.push({ name: '', link: '', tech: [], bullets: [] }) })
  const setProj = (i, k, v) => mutate(d => { d.projects[i][k] = v })
  const setProjTech = (i, text) => mutate(d => { d.projects[i].tech = text.split(',').map(s => s.trim()).filter(Boolean) })
  const setProjBullets = (i, text) => mutate(d => { d.projects[i].bullets = text.split('\n') })
  const rmProj = i => mutate(d => { d.projects.splice(i, 1) })

  const addEdu = () => mutate(d => { d.education.push({ school: '', degree: '', field: '', start: '', end: '', grade: '' }) })
  const setEdu = (i, k, v) => mutate(d => { d.education[i][k] = v })
  const rmEdu = i => mutate(d => { d.education.splice(i, 1) })

  const addCert = () => mutate(d => { d.certifications.push({ name: '', issuer: '', date: '' }) })
  const setCert = (i, k, v) => mutate(d => { d.certifications[i][k] = v })
  const rmCert = i => mutate(d => { d.certifications.splice(i, 1) })

  const setAchievements = text => mutate(d => { d.achievements = text.split('\n') })

  const addSkills = raw => {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean)
    if (!parts.length) return
    mutate(d => {
      const seen = new Set(d.skills.map(s => s.toLowerCase()))
      for (const p of parts) if (!seen.has(p.toLowerCase())) { d.skills.push(p); seen.add(p.toLowerCase()) }
    })
    setSkillInput('')
  }
  const removeSkill = s => mutate(d => { d.skills = d.skills.filter(x => x !== s) })

  // ── document lifecycle ──
  async function loadDoc(id) {
    setLoadingDoc(true)
    const { data: doc, error } = demoStore ? { data: demoStore.getResume(id) } : await supabase.from('resumes').select('*').eq('id', id).single()
    setLoadingDoc(false)
    if (error || !doc) { console.error('resume load error:', error); return }
    setCurrentId(doc.id)
    setTitle(doc.title || 'Untitled Resume')
    setData(normalizeData(doc.data))
    setDirty(false)
    setStatus('')
  }

  async function selectResume(id) {
    if (id === currentId) return
    if (dirty) await save()
    await loadDoc(id)
  }

  async function createResume(usingProfile) {
    if (dirty) await save()
    const blank = usingProfile ? fromProfile(profile) : makeBlank()
    const guess = usingProfile && profile?.full_name ? `${profile.full_name.split(' ')[0]}'s Resume` : 'Untitled Resume'
    const { data: row, error } = demoStore ? { data: demoStore.createResume({ title: guess, data: blank }) } : await supabase.from('resumes')
      .insert({ user_id: user.id, title: guess, data: blank })
      .select('id,title,updated_at').single()
    if (error) { setStatus('error'); console.error('resume create error:', error); return }
    setResumes(rs => [row, ...rs])
    setCurrentId(row.id)
    setTitle(row.title)
    setData(blank)
    setDirty(false)
    setStatus('')
  }

  async function deleteResume() {
    if (!currentId) return
    if (!window.confirm('Delete this resume? This cannot be undone.')) return
    const id = currentId
    const { error } = demoStore ? (demoStore.deleteResume(id), {}) : await supabase.from('resumes').delete().eq('id', id)
    if (error) { console.error('resume delete error:', error); return }
    const rest = resumes.filter(r => r.id !== id)
    setResumes(rest)
    setDirty(false)
    if (rest.length) { await loadDoc(rest[0].id) }
    else { setCurrentId(null); setTitle(''); setData(makeBlank()) }
  }

  async function exportPdf() {
    setExporting(true)
    try {
      const [{ pdf }, { ResumePDF }] = await Promise.all([
        import('@react-pdf/renderer'), import('./ResumePDF.jsx')
      ])
      const blob = await pdf(<ResumePDF data={data} />).toBlob()
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = `${(title || 'resume').replace(/[^\w]+/g, '_')}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(href), 1500)
    } catch (e) {
      console.error('PDF export failed:', e)
      window.alert('Sorry — PDF export failed. Please try again.')
    }
    setExporting(false)
  }

  if (loadingList) return <div className="feature-loading">Loading your resumes…</div>

  const topFixes = scoring.categories
    .filter(c => c.status !== 'pass')
    .sort((a, b) => a.score - b.score)
    .slice(0, 4)

  return (
    <div className="resume-wrap">
      <div className="card resume-toolbar">
        <input
          className="resume-title-input"
          value={title}
          onChange={e => setTitleSafe(e.target.value)}
          placeholder="Resume title"
          disabled={!currentId}
        />
        {resumes.length > 1 && (
          <select className="filter-select" value={currentId || ''} onChange={e => selectResume(e.target.value)}>
            {resumes.map(r => <option key={r.id} value={r.id}>{r.title || 'Untitled Resume'}</option>)}
          </select>
        )}
        <div className="resume-toolbar-spacer" />
        <span className="resume-dirty">
          {saving ? 'Saving…' : status === 'saved' && !dirty ? '✓ Saved' : status === 'error' ? '⚠ Save failed' : dirty ? 'Unsaved changes' : ''}
        </span>
        <button className="feature-btn-ghost" onClick={() => createResume(!!profile)}>+ New</button>
        {currentId && <button className="feature-btn-ghost" onClick={deleteResume}>Delete</button>}
        {currentId && <button className="feature-btn-primary" onClick={save} disabled={saving || !dirty}>Save</button>}
        {currentId && <button className="btn btn-export" onClick={exportPdf} disabled={exporting}>{exporting ? 'Building…' : '↓ Export PDF'}</button>}
      </div>

      {!currentId ? (
        <div className="card resume-empty">
          <div className="resume-empty-icon"><FileText size={40} strokeWidth={1.5} /></div>
          <p>No resume yet — let’s build an ATS-friendly one.</p>
          <div className="resume-empty-actions">
            <button className="feature-btn-primary" onClick={() => createResume(true)} disabled={!profile}>
              Create from my profile
            </button>
            <button className="feature-btn-ghost" onClick={() => createResume(false)}>Start blank</button>
          </div>
          {!profile && <div className="resume-empty-hint">Fill in your Profile first to auto-populate contact &amp; skills.</div>}
        </div>
      ) : loadingDoc ? (
        <div className="feature-loading">Loading resume…</div>
      ) : (
        <div className="resume-grid">
          {/* EDITOR */}
          <div className="resume-editor">
            <div className="card feature-section">
              <div className="feature-section-title">Contact</div>
              <div className="feature-grid-2">
                <input className="feature-input" value={data.contact.name} onChange={e => setContact('name', e.target.value)} placeholder="Full name" />
                <input className="feature-input" value={data.contact.email} onChange={e => setContact('email', e.target.value)} placeholder="Email" />
                <input className="feature-input" value={data.contact.phone} onChange={e => setContact('phone', e.target.value)} placeholder="Phone" />
                <input className="feature-input" value={data.contact.location} onChange={e => setContact('location', e.target.value)} placeholder="Location" />
                <input className="feature-input" value={data.contact.links.portfolio} onChange={e => setLink('portfolio', e.target.value)} placeholder="Portfolio URL" />
                <input className="feature-input" value={data.contact.links.github} onChange={e => setLink('github', e.target.value)} placeholder="GitHub URL" />
                <input className="feature-input" value={data.contact.links.linkedin} onChange={e => setLink('linkedin', e.target.value)} placeholder="LinkedIn URL" />
              </div>
            </div>

            <div className="card feature-section">
              <div className="feature-section-title">Summary</div>
              <textarea className="feature-textarea" rows={3} value={data.summary} onChange={e => setSummary(e.target.value)} placeholder="2–3 lines: who you are, your focus, and what you bring." />
            </div>

            <div className="card feature-section">
              <div className="feature-section-head">
                <div className="feature-section-title">Experience</div>
                <button className="feature-btn-ghost" onClick={addExp}>+ Add</button>
              </div>
              {data.experience.length === 0 && <div className="feature-empty-row">No experience added.</div>}
              {data.experience.map((e, i) => (
                <div key={i} className="entry-block">
                  <button className="entry-remove" onClick={() => rmExp(i)} aria-label="Remove">✕</button>
                  <div className="feature-grid-2">
                    <input className="feature-input" value={e.role} onChange={ev => setExp(i, 'role', ev.target.value)} placeholder="Role / Title" />
                    <input className="feature-input" value={e.company} onChange={ev => setExp(i, 'company', ev.target.value)} placeholder="Company" />
                    <input className="feature-input" value={e.location} onChange={ev => setExp(i, 'location', ev.target.value)} placeholder="Location" />
                    <div className="feature-grid-2 tight">
                      <input className="feature-input" value={e.start} onChange={ev => setExp(i, 'start', ev.target.value)} placeholder="Start" />
                      <input className="feature-input" value={e.end} onChange={ev => setExp(i, 'end', ev.target.value)} placeholder="End / Present" />
                    </div>
                  </div>
                  <textarea className="feature-textarea" rows={3} value={(e.bullets || []).join('\n')} onChange={ev => setExpBullets(i, ev.target.value)} placeholder="One achievement per line. Start with a verb, add a number." />
                </div>
              ))}
            </div>

            <div className="card feature-section">
              <div className="feature-section-head">
                <div className="feature-section-title">Projects</div>
                <button className="feature-btn-ghost" onClick={addProj}>+ Add</button>
              </div>
              {data.projects.length === 0 && <div className="feature-empty-row">No projects added.</div>}
              {data.projects.map((p, i) => (
                <div key={i} className="entry-block">
                  <button className="entry-remove" onClick={() => rmProj(i)} aria-label="Remove">✕</button>
                  <div className="feature-grid-2">
                    <input className="feature-input" value={p.name} onChange={ev => setProj(i, 'name', ev.target.value)} placeholder="Project name" />
                    <input className="feature-input" value={p.link} onChange={ev => setProj(i, 'link', ev.target.value)} placeholder="Link (optional)" />
                  </div>
                  <input className="feature-input" value={(p.tech || []).join(', ')} onChange={ev => setProjTech(i, ev.target.value)} placeholder="Tech used (comma separated)" />
                  <textarea className="feature-textarea" rows={2} value={(p.bullets || []).join('\n')} onChange={ev => setProjBullets(i, ev.target.value)} placeholder="One highlight per line." />
                </div>
              ))}
            </div>

            <div className="card feature-section">
              <div className="feature-section-head">
                <div className="feature-section-title">Education</div>
                <button className="feature-btn-ghost" onClick={addEdu}>+ Add</button>
              </div>
              {data.education.length === 0 && <div className="feature-empty-row">No education added.</div>}
              {data.education.map((e, i) => (
                <div key={i} className="entry-block">
                  <button className="entry-remove" onClick={() => rmEdu(i)} aria-label="Remove">✕</button>
                  <div className="feature-grid-2">
                    <input className="feature-input" value={e.school} onChange={ev => setEdu(i, 'school', ev.target.value)} placeholder="Institution" />
                    <input className="feature-input" value={e.degree} onChange={ev => setEdu(i, 'degree', ev.target.value)} placeholder="Degree" />
                    <input className="feature-input" value={e.field} onChange={ev => setEdu(i, 'field', ev.target.value)} placeholder="Field" />
                    <input className="feature-input" value={e.grade} onChange={ev => setEdu(i, 'grade', ev.target.value)} placeholder="GPA / % (optional)" />
                    <input className="feature-input" value={e.start} onChange={ev => setEdu(i, 'start', ev.target.value)} placeholder="Start" />
                    <input className="feature-input" value={e.end} onChange={ev => setEdu(i, 'end', ev.target.value)} placeholder="End" />
                  </div>
                </div>
              ))}
            </div>

            <div className="card feature-section">
              <div className="feature-section-title">Skills</div>
              <div className="chip-input">
                {data.skills.map(s => (
                  <span key={s} className="chip">{s}<button type="button" className="chip-x" onClick={() => removeSkill(s)} aria-label={`Remove ${s}`}>×</button></span>
                ))}
                <input
                  className="chip-input-field" value={skillInput}
                  onChange={e => setSkillInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkills(skillInput) } }}
                  onBlur={() => addSkills(skillInput)}
                  placeholder={data.skills.length ? 'Add a skill…' : 'React, Python, SQL…'}
                />
              </div>
            </div>

            <div className="card feature-section">
              <div className="feature-section-head">
                <div className="feature-section-title">Certifications</div>
                <button className="feature-btn-ghost" onClick={addCert}>+ Add</button>
              </div>
              {data.certifications.length === 0 && <div className="feature-empty-row">No certifications added.</div>}
              {data.certifications.map((c, i) => (
                <div key={i} className="entry-block">
                  <button className="entry-remove" onClick={() => rmCert(i)} aria-label="Remove">✕</button>
                  <div className="feature-grid-2">
                    <input className="feature-input" value={c.name} onChange={ev => setCert(i, 'name', ev.target.value)} placeholder="Certification" />
                    <input className="feature-input" value={c.issuer} onChange={ev => setCert(i, 'issuer', ev.target.value)} placeholder="Issuer" />
                  </div>
                  <input className="feature-input" value={c.date} onChange={ev => setCert(i, 'date', ev.target.value)} placeholder="Date (optional)" />
                </div>
              ))}
            </div>

            <div className="card feature-section">
              <div className="feature-section-title">Achievements</div>
              <textarea className="feature-textarea" rows={3} value={(data.achievements || []).join('\n')} onChange={e => setAchievements(e.target.value)} placeholder="One achievement per line (awards, ranks, milestones)." />
            </div>
          </div>

          {/* SIDE: score + preview */}
          <div className="resume-side">
            <div className="card resume-score-card">
              <ScoreRing score={scoring.score} sub={scoring.grade} />
              <div className="resume-score-fixes">
                <div className="resume-score-title">Live ATS score</div>
                {topFixes.length === 0
                  ? <div className="resume-score-allgood">Looking great — all checks pass. ✓</div>
                  : topFixes.map(c => (
                    <div key={c.key} className={`resume-fix fix-${c.status}`}>
                      <span className="resume-fix-dot" />{c.fixes[0] || c.message}
                    </div>
                  ))}
              </div>
            </div>
            <div className="card resume-preview-card">
              <div className="resume-preview-label">Preview</div>
              <ResumePreview data={data} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
