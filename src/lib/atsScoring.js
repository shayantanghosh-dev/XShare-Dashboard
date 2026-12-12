/* ────────────────────────────────────────────────────────────────────────────
   ATS scoring — deterministic, rule-based, 100% client-side. No AI, no network.

   scoreResume({ text, structured, jobDescription }) → {
     score,            // 0-100 overall
     grade,            // 'Excellent' | 'Good' | 'Needs work' | 'Poor'
     categories: [ { key, label, weight, score, status, message, fixes[] } ],
     keywords: { matched[], missing[], coverage },   // only when a JD is given
     wordCount,
   }

   Two input shapes feed one scoring path:
     • structured  → the resume JSON built in xShare (most accurate)
     • text        → raw text extracted from an uploaded PDF/DOCX
─────────────────────────────────────────────────────────────────────────────*/

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/
const URL_RE   = /\b((https?:\/\/)?(www\.)?(github\.com|linkedin\.com|gitlab\.com|behance\.net|[a-z0-9-]+\.(dev|me|io|com|co|in|tech|portfolio))\/[^\s)]+)/i

const ACTION_VERBS = new Set([
  'led','built','developed','designed','implemented','created','launched','improved',
  'optimized','optimised','reduced','increased','architected','engineered','automated',
  'migrated','delivered','managed','spearheaded','analyzed','analysed','streamlined',
  'shipped','drove','owned','initiated','established','coordinated','mentored','researched',
  'programmed','deployed','integrated','refactored','tested','debugged','collaborated',
  'presented','founded','scaled','boosted','accelerated','redesigned','rebuilt','built',
  'developed','authored','published','organized','organised','won','achieved','generated',
  'cut','saved','grew','transformed','enabled','pioneered','orchestrated','maintained',
  'configured','administered','trained','supervised','negotiated','forecasted','modeled',
])

const STOPWORDS = new Set([
  'the','and','for','with','you','your','our','are','will','have','has','this','that',
  'who','what','when','where','from','into','out','about','their','they','them','than',
  'then','was','were','been','being','its','it’s','not','but','all','any','can','may',
  'should','must','able','etc','via','per','use','used','using','work','working','role',
  'team','teams','years','year','experience','strong','good','excellent','knowledge',
  'skills','skill','ability','plus','well','including','include','includes','within',
  'across','able','join','looking','candidate','candidates','responsibilities','requirements',
  'preferred','required','job','company','we','a','an','to','of','in','on','as','is','be','or','at','by',
])

const SECTION_HINTS = {
  summary:    /\b(summary|objective|profile|about\s+me)\b/i,
  experience: /\b(experience|employment|work\s+history|professional\s+background)\b/i,
  education:  /\b(education|academics?|qualifications?)\b/i,
  skills:     /\b(skills|technical\s+skills|technologies|tech\s+stack|competencies)\b/i,
  projects:   /\b(projects?|portfolio)\b/i,
}

// ── helpers ──────────────────────────────────────────────────────────────────

function flattenSkills(skills) {
  if (!skills) return []
  if (Array.isArray(skills)) return skills.filter(Boolean)
  if (typeof skills === 'object') return Object.values(skills).flat().filter(Boolean)
  if (typeof skills === 'string') return skills.split(/[,;|\n]/).map(s => s.trim()).filter(Boolean)
  return []
}

export function resumeToText(s) {
  if (!s) return ''
  const parts = []
  const c = s.contact || {}
  parts.push([c.name, c.email, c.phone, c.location].filter(Boolean).join(' '))
  parts.push(Object.values(c.links || {}).filter(Boolean).join(' '))
  if (s.summary) parts.push(s.summary)
  for (const e of s.experience || []) {
    parts.push([e.role, e.company, e.location, e.start, e.end].filter(Boolean).join(' '))
    parts.push((e.bullets || []).join('\n'))
  }
  for (const ed of s.education || []) {
    parts.push([ed.degree, ed.field, ed.school, ed.grade, ed.start, ed.end].filter(Boolean).join(' '))
  }
  for (const p of s.projects || []) {
    parts.push([p.name, (p.tech || []).join(' ')].filter(Boolean).join(' '))
    parts.push((p.bullets || []).join('\n'))
  }
  parts.push(flattenSkills(s.skills).join(' '))
  for (const cert of s.certifications || []) parts.push([cert.name, cert.issuer, cert.date].filter(Boolean).join(' '))
  parts.push((s.achievements || []).join('\n'))
  return parts.filter(Boolean).join('\n')
}

function structuredBullets(s) {
  const out = []
  for (const e of s.experience || []) for (const b of e.bullets || []) if (b && b.trim()) out.push(b.trim())
  for (const p of s.projects || []) for (const b of p.bullets || []) if (b && b.trim()) out.push(b.trim())
  for (const a of s.achievements || []) if (a && a.trim()) out.push(a.trim())
  return out
}

function textBullets(text) {
  const bullets = []
  for (let line of text.split(/\r?\n/)) {
    line = line.trim()
    if (!line) continue
    const parts = line.split(/\s*[•▪◦‣·]\s*/).map(p => p.trim()).filter(Boolean)
    for (const p of parts) bullets.push(p.replace(/^[-*–—]\s+/, ''))
  }
  return bullets
}

function buildModel({ text, structured }) {
  if (structured) {
    const c = structured.contact || {}
    const links = Object.values(c.links || {}).filter(Boolean)
    const full = resumeToText(structured)
    return {
      isStructured: true,
      parseable: true,
      fullText: full,
      lowerText: full.toLowerCase(),
      wordCount: full.split(/\s+/).filter(Boolean).length,
      email: c.email || (EMAIL_RE.test(full) ? full.match(EMAIL_RE)[0] : ''),
      phone: c.phone || '',
      location: c.location || '',
      links,
      hasSummary: !!(structured.summary && structured.summary.trim()),
      hasExperience: (structured.experience || []).length > 0,
      hasEducation: (structured.education || []).length > 0,
      hasSkills: flattenSkills(structured.skills).length > 0,
      hasProjects: (structured.projects || []).length > 0,
      skills: flattenSkills(structured.skills),
      bullets: structuredBullets(structured),
    }
  }

  const t = text || ''
  const lower = t.toLowerCase()
  const links = (t.match(new RegExp(URL_RE, 'gi')) || [])
  const allBullets = textBullets(t)
  return {
    isStructured: false,
    parseable: t.split(/\s+/).filter(Boolean).length >= 40,
    fullText: t,
    lowerText: lower,
    wordCount: t.split(/\s+/).filter(Boolean).length,
    email: (t.match(EMAIL_RE) || [''])[0],
    phone: (t.match(PHONE_RE) || [''])[0],
    location: '',
    links,
    hasSummary: SECTION_HINTS.summary.test(t),
    hasExperience: SECTION_HINTS.experience.test(t),
    hasEducation: SECTION_HINTS.education.test(t),
    hasSkills: SECTION_HINTS.skills.test(t),
    hasProjects: SECTION_HINTS.projects.test(t),
    skills: [],
    bullets: allBullets,
    newlineRatio: t.length ? (t.match(/\n/g) || []).length / Math.max(1, t.length / 60) : 0,
  }
}

const statusFor = s => (s >= 80 ? 'pass' : s >= 50 ? 'warn' : 'fail')
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n))

// content bullets = long enough to be real achievements, not headings
const contentBullets = m => m.bullets.filter(b => b.split(/\s+/).length >= 4)

// ── individual category scorers ──────────────────────────────────────────────

function scoreParseable(m) {
  if (m.isStructured)
    return { score: 100, message: 'Built in xShare — clean, single-column, machine-readable.', fixes: [] }
  if (!m.parseable)
    return {
      score: 8,
      message: 'Almost no text could be extracted — this looks like a scanned or image-based PDF. ATS bots will read close to nothing.',
      fixes: ['Export a text-based PDF (File → Export, not a scan/photo).', 'Never place contact details or bullets inside images.'],
    }
  // Heuristic: a wall of text with almost no line breaks often means tables/columns
  if (m.wordCount > 150 && (m.fullText.match(/\n/g) || []).length < 8)
    return {
      score: 62,
      message: 'Text extracted, but the layout flattened oddly — multi-column or table layouts can scramble ATS parsing.',
      fixes: ['Use a single-column layout.', 'Avoid tables, text boxes and sidebars.'],
    }
  return { score: 92, message: 'Text extracted cleanly.', fixes: [] }
}

function scoreContact(m) {
  let pts = 0
  const missing = []
  if (m.email && EMAIL_RE.test(m.email)) pts += 40; else missing.push('a valid email')
  if (m.phone) pts += 25; else missing.push('a phone number')
  if (m.location) pts += 15; else if (m.isStructured) missing.push('a location')
  else pts += 8 // can't reliably detect location from raw text; don't over-penalize
  if (m.links.length) pts += 20; else missing.push('a portfolio / LinkedIn / GitHub link')
  const score = clamp(pts)
  return {
    score,
    message: missing.length ? `Add ${missing.join(', ')}.` : 'All key contact details present.',
    fixes: missing.length ? ['Recruiters and bots both expect email + phone + at least one link near the top.'] : [],
  }
}

function scoreSections(m) {
  const checks = [
    ['Summary', m.hasSummary],
    ['Experience', m.hasExperience],
    ['Education', m.hasEducation],
    ['Skills', m.hasSkills],
  ]
  const present = checks.filter(c => c[1]).length
  const score = Math.round((present / checks.length) * 100)
  const missing = checks.filter(c => !c[1]).map(c => c[0])
  return {
    score,
    message: missing.length ? `Missing standard section${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` : 'All core sections present with standard headings.',
    fixes: missing.length ? ['ATS parsers look for conventional headings — “Experience”, “Education”, “Skills”, “Summary”.'] : [],
  }
}

function scoreActionVerbs(m) {
  const cb = contentBullets(m)
  if (!cb.length)
    return { score: 30, message: 'No bullet points found to evaluate. Describe your work as achievement bullets.', fixes: ['Add 3–5 bullets under each role/project.'] }
  const strong = cb.filter(b => ACTION_VERBS.has(b.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '')))
  const rate = strong.length / cb.length
  const score = clamp(Math.round(rate * 120)) // ~83% strong starts → 100
  return {
    score,
    message: `${strong.length} of ${cb.length} bullets start with a strong action verb.`,
    fixes: score < 80 ? ['Start each bullet with a verb like Built, Led, Optimized, Reduced — not “Responsible for”.'] : [],
  }
}

function scoreQuantified(m) {
  const cb = contentBullets(m)
  if (!cb.length)
    return { score: 25, message: 'No bullets to check for measurable impact.', fixes: ['Quantify results: %, ₹, time saved, users, scale.'] }
  const quant = cb.filter(b => /\d|%|₹|\$/.test(b))
  const rate = quant.length / cb.length
  const score = clamp(Math.round((rate / 0.4) * 100)) // 40% quantified → 100
  return {
    score,
    message: `${quant.length} of ${cb.length} bullets include numbers or metrics.`,
    fixes: score < 80 ? ['Add measurable impact — “cut load time 40%”, “served 10k users”, “saved ₹2L/yr”.'] : [],
  }
}

function scoreLength(m) {
  const w = m.wordCount
  if (w < 150) return { score: 30, message: `Only ~${w} words — too thin to be competitive.`, fixes: ['Expand bullets; add projects, skills and education detail.'] }
  if (w < 350) return { score: 66, message: `~${w} words — a little light.`, fixes: ['Aim for ~400–800 words of substance.'] }
  if (w <= 800) return { score: 100, message: `~${w} words — well-judged length.`, fixes: [] }
  if (w <= 1100) return { score: 70, message: `~${w} words — slightly long.`, fixes: ['Trim to one page unless you have 8+ years of experience.'] }
  return { score: 45, message: `~${w} words — too long for ATS and recruiters.`, fixes: ['Cut to 1 page (≤ ~800 words) and keep only recent, relevant work.'] }
}

function scoreSkills(m) {
  if (m.isStructured) {
    const n = m.skills.length
    if (n >= 6) return { score: 100, message: `${n} skills listed.`, fixes: [] }
    if (n >= 1) return { score: 60, message: `Only ${n} skill${n > 1 ? 's' : ''} listed.`, fixes: ['List 8–15 relevant hard skills/tools.'] }
    return { score: 20, message: 'No skills listed.', fixes: ['Add a Skills section with your core tools and languages.'] }
  }
  return m.hasSkills
    ? { score: 82, message: 'A Skills section was detected.', fixes: [] }
    : { score: 35, message: 'No clear Skills section detected.', fixes: ['Add a dedicated “Skills” section listing tools and technologies.'] }
}

function extractKeywords(jd) {
  const tokens = jd.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []
  const freq = {}
  for (const t of tokens) {
    const w = t.replace(/^\.+|\.+$/g, '')
    if (!w || w.length < 2 || STOPWORDS.has(w) || /^\d+$/.test(w)) continue
    freq[w] = (freq[w] || 0) + 1
  }
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 30)
    .map(e => e[0])
}

function scoreKeywords(m, jd) {
  const kws = extractKeywords(jd)
  if (!kws.length) return null
  const matched = kws.filter(k => m.lowerText.includes(k))
  const missing = kws.filter(k => !m.lowerText.includes(k))
  const coverage = matched.length / kws.length
  const score = Math.round(coverage * 100)
  return {
    cat: {
      score,
      message: `Your resume matches ${matched.length} of ${kws.length} key terms from the job description (${score}%).`,
      fixes: score < 80 ? ['Mirror the exact wording of the role for skills you genuinely have — ATS does literal matching.'] : [],
    },
    keywords: { matched, missing: missing.slice(0, 15), coverage },
  }
}

// ── public API ───────────────────────────────────────────────────────────────

export function scoreResume({ text = '', structured = null, jobDescription = '' } = {}) {
  const m = buildModel({ text, structured })
  const hasJD = !!(jobDescription && jobDescription.trim().length > 20)

  const defs = [
    ['parseable', 'Format & readability', hasJD ? 12 : 15, scoreParseable(m)],
    ['contact', 'Contact information', hasJD ? 12 : 15, scoreContact(m)],
    ['sections', 'Standard sections', hasJD ? 16 : 20, scoreSections(m)],
    ['verbs', 'Action verbs', hasJD ? 12 : 15, scoreActionVerbs(m)],
    ['impact', 'Quantified impact', hasJD ? 12 : 15, scoreQuantified(m)],
    ['length', 'Length', hasJD ? 8 : 10, scoreLength(m)],
    ['skills', 'Skills', hasJD ? 8 : 10, scoreSkills(m)],
  ]

  let keywords = null
  if (hasJD) {
    const kw = scoreKeywords(m, jobDescription)
    if (kw) {
      defs.push(['keywords', 'Job-description match', 20, kw.cat])
      keywords = kw.keywords
    }
  }

  const categories = defs.map(([key, label, weight, r]) => ({
    key, label, weight,
    score: r.score,
    status: statusFor(r.score),
    message: r.message,
    fixes: r.fixes || [],
  }))

  const totalWeight = categories.reduce((s, c) => s + c.weight, 0)
  const score = Math.round(categories.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight)
  const grade = score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Needs work' : 'Poor'

  return { score, grade, categories, keywords, wordCount: m.wordCount, parseable: m.parseable }
}
