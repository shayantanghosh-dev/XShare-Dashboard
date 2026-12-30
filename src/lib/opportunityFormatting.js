// Stable display of machine timestamps, without rewriting source-relative labels.
export function formatPostedAt(value) {
  if (typeof value !== 'string' || !value.trim()) return '—'
  if (!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

export function normalizeWorkMode(mode, workType, remote) {
  for (const value of [mode, workType]) {
    const label = String(value ?? '').trim().toLowerCase()
    if (/hybrid/.test(label)) return 'Hybrid'
    if (/remote/.test(label)) return 'Remote'
    if (/on[\s-]?site|in[\s-]?office/.test(label)) return 'On-site'
  }
  return remote === true || remote === 1 || /^(true|yes|1)$/i.test(String(remote)) ? 'Remote' : 'On-site'
}

export function countWorkModes(jobs) {
  return ['Remote', 'Hybrid', 'On-site'].map(name => ({
    name, value: jobs.filter(job => job.work_mode === name).length,
  }))
}
