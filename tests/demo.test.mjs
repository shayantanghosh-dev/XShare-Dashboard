import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDemoWorkspace, sampleOpportunities, pipelineReport } from '../src/demo/workspace.js'
import { scoreResume } from '../src/lib/atsScoring.js'

test('fixture records match validated counts, contain no application URLs', () => {
  const items = sampleOpportunities(new Date('2026-01-01T00:00:00Z'))
  assert.equal(Object.values(items).flat().length, 13)
  for (const [table, rows] of Object.entries(items)) {
    assert.equal(rows.length, pipelineReport[table].inserted)
    assert.equal(pipelineReport[table].replay_inserted, 0)
    assert.ok(rows.every(r => r.id.startsWith('sample-') && !r.url && !r.detail_url))
  }
  assert.equal(items.scholarships[0].last_date, '2026-01-21')
})

test('guest state is isolated: profile, resumes and reports', () => {
  const a = createDemoWorkspace(), b = createDemoWorkspace()
  const sample = a.getResume('sample-resume')
  const profile = a.getProfile()
  a.saveProfile({ ...profile, full_name: 'Changed' })
  const newResume = a.createResume({ title: 'Test', data: sample.data })
  a.saveResume(newResume.id, { title: 'Renamed' })
  assert.equal(a.getResume(newResume.id).title, 'Renamed')
  assert.equal(b.getProfile().full_name, 'Alex Example')
  assert.equal(b.listResumes().length, 1)
  const score = scoreResume({ structured: sample.data })
  assert.ok(Number.isFinite(score.score))
  const report = a.saveReport({ score: score.score, breakdown: score })
  assert.equal(a.listReports().length, 1)
  assert.equal(b.listReports().length, 0)
  a.deleteReport(report.id)
  a.deleteResume(newResume.id)
  assert.equal(a.listReports().length, 0)
  assert.equal(a.listResumes().length, 1)
})
