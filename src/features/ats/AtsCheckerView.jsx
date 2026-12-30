import { useState, useEffect } from 'react'
import { supabase } from '../../supabase.js'
import { useAuth } from '../../auth/useAuth.js'
import { scoreResume } from '../../lib/atsScoring.js'
import { extractText } from '../../lib/resumeParse.js'
import { ScoreRing } from '../../components/ScoreRing.jsx'
import { UploadCloud, Paperclip } from 'lucide-react'

const STATUS_ICON = { pass: '✓', warn: '!', fail: '✕' }
const barColor = s => (s >= 80 ? '#166534' : s >= 50 ? '#92400e' : '#b91c1c')

function CategoryRow({ cat }) {
  return (
    <div className="ats-cat">
      <div className="ats-cat-head">
        <span className={`ats-cat-badge badge-${cat.status}`}>{STATUS_ICON[cat.status]}</span>
        <span className="ats-cat-label">{cat.label}</span>
        <span className="ats-cat-score" style={{ color: barColor(cat.score) }}>{cat.score}</span>
      </div>
      <div className="ats-cat-track"><div className="ats-cat-fill" style={{ width: `${cat.score}%`, background: barColor(cat.score) }} /></div>
      <div className="ats-cat-msg">{cat.message}</div>
      {cat.fixes && cat.fixes.length > 0 && (
        <ul className="ats-cat-fixes">{cat.fixes.map((f, i) => <li key={i}>{f}</li>)}</ul>
      )}
    </div>
  )
}

/**
 * ATS checker. Score an uploaded PDF/DOCX or a resume built in xShare, optionally
 * against a pasted job description. All scoring is local (lib/atsScoring). Each
 * run is saved to `ats_reports` so the user keeps a history.
 */
export function AtsCheckerView({ demoStore }) {
  const { user } = useAuth()
  const [mode, setMode] = useState(demoStore ? 'built' : 'upload') // 'upload' | 'built'

  // upload mode
  const [fileInfo, setFileInfo] = useState(null) // { name, text, words, parseable, kind }
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState('')

  // built mode
  const [resumes, setResumes] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [selectedData, setSelectedData] = useState(null)

  const [jd, setJd] = useState('')
  const [result, setResult] = useState(null)
  const [resultMeta, setResultMeta] = useState(null) // { source, label }
  const [checking, setChecking] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [history, setHistory] = useState([])

  useEffect(() => {
    let active = true
    async function init() {
      const [{ data: list }, { data: hist }] = demoStore ? [{ data: demoStore.listResumes() }, { data: demoStore.listReports() }] : await Promise.all([
        supabase.from('resumes').select('id,title').eq('user_id', user.id).order('updated_at', { ascending: false }),
        supabase.from('ats_reports').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(12),
      ])
      if (!active) return
      setResumes(list || [])
      setHistory(hist || [])
      if (demoStore && list?.length) { setSelectedId(list[0].id); setSelectedData(list[0].data) }
    }
    init()
    return () => { active = false }
  }, [user, demoStore])

  async function onFile(file) {
    if (!file || parsing) return
    setParseError('')
    setFileInfo(null)
    setParsing(true)
    setResult(null)
    try {
      const info = await extractText(file)
      setFileInfo({ name: file.name, ...info })
    } catch (e) {
      setParseError(e?.message || 'Could not read that file.')
      setFileInfo(null)
    }
    setParsing(false)
  }

  async function onPickResume(id) {
    setSelectedId(id)
    setSelectedData(null)
    setResult(null)
    if (!id) return
    const { data: doc, error } = demoStore ? { data: demoStore.getResume(id) } : await supabase.from('resumes').select('*').eq('id', id).single()
    if (error) { console.error(error); return }
    setSelectedData(doc.data)
  }

  const canCheck = mode === 'upload' ? !!fileInfo : !!selectedData

  async function runCheck() {
    if (!canCheck || parsing || checking) return
    setChecking(true)
    setHistoryError('')
    const source = mode
    const label = mode === 'upload' ? fileInfo.name : (resumes.find(r => r.id === selectedId)?.title || 'Resume')
    const res = mode === 'upload'
      ? scoreResume({ text: fileInfo.text, jobDescription: jd })
      : scoreResume({ structured: selectedData, jobDescription: jd })

    setResult(res)
    setResultMeta({ source, label })

    // Persist to history (best-effort)
    const payload = {
      resume_id: mode === 'built' ? selectedId : null,
      source,
      label,
      score: res.score,
      breakdown: res,
      job_description: jd || null,
    }
    const { data: row, error } = demoStore ? { data: demoStore.saveReport(payload) } : await supabase.from('ats_reports').insert({ ...payload, user_id: user.id }).select('*').single()
    if (error) setHistoryError('Your score is available, but the report could not be saved.')
    else setHistory(h => [row, ...h].slice(0, 12))
    setChecking(false)
  }

  function viewHistory(report) {
    setResult(report.breakdown)
    setResultMeta({ source: report.source, label: report.label })
    if (typeof report.job_description === 'string') setJd(report.job_description)
  }

  async function deleteHistory(id, e) {
    e.stopPropagation()
    const { error } = demoStore ? (demoStore.deleteReport(id), {}) : await supabase.from('ats_reports').delete().eq('id', id)
    if (error) { console.error(error); return }
    setHistory(h => h.filter(r => r.id !== id))
  }

  return (
    <div className="ats-wrap">
      <div className="ats-main">
        {/* INPUT */}
        <div className="card feature-section">
          <div className="ats-mode-tabs">
            <button className={`ats-mode-tab${mode === 'upload' ? ' active' : ''}`} onClick={() => { setMode('upload'); setResult(null) }}>Upload a resume</button>
            <button className={`ats-mode-tab${mode === 'built' ? ' active' : ''}`} onClick={() => { setMode('built'); setResult(null) }}>Use a built resume</button>
          </div>

          {mode === 'upload' ? (
            <>
              <label
                className="ats-drop"
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]) }}
              >
                <input className="ats-file-input" type="file" aria-label="Upload a resume" accept=".pdf,.docx,.txt,application/pdf,text/plain" disabled={parsing} onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
                <div className="ats-drop-icon"><UploadCloud size={30} strokeWidth={1.5} /></div>
                <div className="ats-drop-text">{parsing ? 'Reading…' : 'Drop a PDF / DOCX here, or click to browse'}</div>
                <div className="ats-drop-sub">Best results with a text-based PDF exported by xShare or your editor.</div>
              </label>
              {parseError && <div role="alert" className="auth-error" style={{ marginTop: 12 }}>{parseError}</div>}
              {fileInfo && (
                <div className={`ats-file-pill${fileInfo.parseable ? '' : ' warn'}`}>
                  <span><Paperclip size={13} /> {fileInfo.name}</span>
                  <span className="ats-file-meta">{fileInfo.words} words · {fileInfo.kind.toUpperCase()}</span>
                  {!fileInfo.parseable && <span className="ats-file-warn">Barely any text extracted — likely a scanned/image PDF.</span>}
                </div>
              )}
            </>
          ) : (
            <div className="ats-built">
              {resumes.length === 0
                ? <div className="feature-empty-row">No built resumes yet — create one in the Resume Builder.</div>
                : (
                  <select className="filter-select ats-built-select" aria-label="Select a saved resume" value={selectedId} onChange={e => onPickResume(e.target.value)}>
                    <option value="">Select a resume…</option>
                    {resumes.map(r => <option key={r.id} value={r.id}>{r.title || 'Untitled Resume'}</option>)}
                  </select>
                )}
            </div>
          )}

          <div className="ats-jd">
            <label htmlFor="ats-job-description" className="feature-label">Target job description <em className="feature-hint">· optional — paste it to score keyword match</em></label>
            <textarea id="ats-job-description" maxLength={20000} className="feature-textarea" rows={5} value={jd} onChange={e => setJd(e.target.value)} placeholder="Paste the job description here to see how well your resume matches its keywords." />
          </div>

          <button className="feature-btn-primary ats-run" onClick={runCheck} disabled={!canCheck || checking || parsing}>
            {checking ? 'Scoring…' : 'Check ATS score'}
          </button>
        </div>

        {historyError && <div className="auth-error" role="status">{historyError}</div>}
        {/* RESULT */}
        {result && (
          <div className="card feature-section ats-result">
            <div className="ats-result-head">
              <ScoreRing score={result.score} sub={result.grade} />
              <div className="ats-result-summary">
                <div className="ats-result-title">{resultMeta?.label}</div>
                <div className="ats-result-grade">ATS readiness: <b style={{ color: barColor(result.score) }}>{result.grade}</b></div>
                <div className="ats-result-sub">{result.wordCount} words · {resultMeta?.source === 'built' ? 'built in xShare' : 'uploaded file'}</div>
              </div>
            </div>

            {result.keywords && (
              <div className="ats-keywords">
                <div className="ats-kw-block">
                  <div className="ats-kw-title">✓ Matched keywords <span>({result.keywords.matched.length})</span></div>
                  <div className="ats-kw-chips">
                    {result.keywords.matched.length === 0 ? <span className="ats-kw-none">None yet</span>
                      : result.keywords.matched.map(k => <span key={k} className="ats-kw matched">{k}</span>)}
                  </div>
                </div>
                {result.keywords.missing.length > 0 && (
                  <div className="ats-kw-block">
                    <div className="ats-kw-title">✕ Missing keywords <span>({result.keywords.missing.length})</span></div>
                    <div className="ats-kw-chips">
                      {result.keywords.missing.map(k => <span key={k} className="ats-kw missing">{k}</span>)}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="ats-cats">
              {result.categories.map(c => <CategoryRow key={c.key} cat={c} />)}
            </div>
          </div>
        )}
      </div>

      {/* HISTORY */}
      <div className="ats-side">
        <div className="card feature-section">
          <div className="feature-section-title">Recent checks</div>
          {history.length === 0
            ? <div className="feature-empty-row">No checks yet.</div>
            : history.map(h => (
              <button key={h.id} className="ats-hist" onClick={() => viewHistory(h)}>
                <span className="ats-hist-score" style={{ color: barColor(h.score) }}>{h.score}</span>
                <span className="ats-hist-body">
                  <span className="ats-hist-label">{h.label || (h.source === 'built' ? 'Built resume' : 'Upload')}</span>
                  <span className="ats-hist-date">{new Date(h.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{h.job_description ? ' · vs JD' : ''}</span>
                </span>
                <span className="ats-hist-x" onClick={e => deleteHistory(h.id, e)} aria-label="Delete">✕</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  )
}
