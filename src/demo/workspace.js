import report from './pipeline-report.json' with { type: 'json' }

export const pipelineReport = report.categories

export function sampleOpportunities(now = new Date()) {
  return Object.fromEntries(Object.entries(report.opportunities).map(([table, rows]) => [
    table, rows.map((entry, i) => {
      const row = { ...entry }
      const offset = row.deadline_offset
      delete row.url
      delete row.detail_url
      delete row.deadline_offset
      const date = new Date(now.getTime() - i * 86400000).toISOString()
      const deadline = new Date(now.getTime() + (offset || 0) * 86400000).toISOString().slice(0, 10)
      // No application URLs in sample mode: these are fictional records.
      return { ...row, id: `sample-${table}-${i+1}`, created_at: date, scraped_at: date,
        ...(table === 'scholarships' ? { last_date: deadline } : {}),
        ...(table === 'jobs' ? { posted_at: date } : {}),
        ...(['hackathons', 'internships'].includes(table) ? { dates: `Apply by ${new Date(now.getTime() + Number.parseInt(row.daysLeft, 10) * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` } : {}) }
    }),
  ]))
}

const profile = {
  full_name: 'Alex Example', headline: 'Graduate software engineer', email: 'alex@example.invalid',
  phone: '', location: 'Kolkata', links: { github: '', linkedin: '', portfolio: '' },
  skills: ['Python', 'SQL', 'React', 'Java'], education: [
    { school: 'Example University', degree: 'B.Tech', field: 'Computer Science', start: '2023', end: '2027', grade: '' },
  ], bio: 'Computer science student interested in reliable data pipelines and accessible web applications.',
}
const sampleResume = {
  contact: { name: profile.full_name, email: profile.email, phone: '', location: profile.location, links: profile.links },
  summary: profile.bio, education: profile.education, skills: profile.skills, experience: [
    { company: 'Example Atlas Labs', role: 'Software Engineering Intern', location: 'Remote', start: 'Jun 2026', end: 'Aug 2026',
      bullets: ['Built a REST API with Python and SQL to validate synthetic records.', 'Added 24 regression tests to improve reliability of the ingestion workflow.'] },
  ], projects: [{ name: 'Sample Opportunity Explorer', link: '', tech: ['React', 'SQL'],
    bullets: ['Developed an interactive dashboard for 100 synthetic opportunity records.'] }],
  certifications: [], achievements: [],
}

// A fresh, memory-only store per guest session. It has no Supabase client,
// auth token, localStorage or network calls.
export function createDemoWorkspace() {
  let currentProfile = structuredClone(profile)
  let resumes = [{ id: 'sample-resume', title: 'Sample Software Engineer Resume',
    updated_at: '2026-01-01T00:00:00Z', data: structuredClone(sampleResume) }]
  let history = []
  const copy = x => structuredClone(x)
  return {
    getProfile: () => copy(currentProfile),
    saveProfile: payload => { currentProfile = copy(payload) },
    listResumes: () => copy(resumes),
    getResume: id => copy(resumes.find(r => r.id === id) || null),
    createResume: ({ title, data }) => {
      const row = { id: crypto.randomUUID(), title, data: copy(data), updated_at: new Date().toISOString() }
      resumes = [row, ...resumes]
      return copy(row)
    },
    saveResume: (id, payload) => { resumes = resumes.map(r => r.id === id ? { ...r, ...copy(payload) } : r) },
    deleteResume: id => { resumes = resumes.filter(r => r.id !== id) },
    listReports: () => copy(history),
    saveReport: payload => {
      const row = { ...copy(payload), id: crypto.randomUUID(), created_at: new Date().toISOString() }
      history = [row, ...history].slice(0, 12)
      return copy(row)
    },
    deleteReport: id => { history = history.filter(r => r.id !== id) },
  }
}
