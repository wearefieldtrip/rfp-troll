import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanCheck, pickSources, whatHappened, type PastRfp } from './history-check.ts'
import { profileFromTags } from './similarity.ts'

const now = new Date(2026, 11, 7)
const tag = (tag_group: string, value: string) => ({ tag_group, value })
const past = (id: string, over: Partial<PastRfp>): PastRfp => ({
  id, client_name: id, title: id, status: 'closed_lost', outcome: 'lost', furthest_stage: null, submission_year: 2025, created_at: '2025-03-01T00:00:00Z',
  closed_reason: null, passed_from_status: null, outcome_notes: null, tags: [], ...over,
})
const current = profileFromTags([tag('services', 'Website'), tag('sector', 'K-12'), tag('client_type', 'Public')], 2026)

test('says how each past RFP turned out', () => {
  assert.equal(whatHappened(past('a', { status: 'closed_passed', outcome: null, closed_reason: 'Budget, Timeline', passed_from_status: 'questions_sent' })), 'Passed at Questions · Budget, Timeline')
  assert.equal(whatHappened(past('a', { outcome: 'lost', furthest_stage: 'finalist' })), 'Lost · Finalist')
  assert.equal(whatHappened(past('a', { status: 'closed_won', outcome: 'won', furthest_stage: 'pitched' })), 'Won')
})

test('picks the closest past RFPs, drops weak and self matches, and numbers them', () => {
  const rows = [
    past('close', { tags: [tag('services', 'Website'), tag('sector', 'K-12'), tag('client_type', 'Public')] }),
    past('passed', { status: 'closed_passed', outcome: null, closed_reason: 'Budget', passed_from_status: 'evaluate_ready', outcome_notes: 'Too\n small  ', tags: [tag('services', 'Website')] }),
    past('weak', { tags: [tag('services', 'Signage')] }),
    past('me', { tags: [tag('services', 'Website')] }),
  ]
  const { sources, lines } = pickSources(current, rows, 'me', now)
  assert.deepEqual(sources.map((s) => [s.n, s.rfp_id]), [[1, 'close'], [2, 'passed']])
  assert.match(lines[1], /^\[2\] passed \(2025\), \d+% similar\. Result: Passed at Evaluate · Budget\./)
  assert.match(lines[1], /Team note: "Too small"/)
})

test('keeps only cited points with real source numbers, within the limits', () => {
  const out = cleanCheck(
    { headline: '  Two similar\nRFPs were passed. ', points: [
      { text: 'Budget was the reason.', sources: [2, 2, 9, 1.5] },
      { text: 'No source.', sources: [] },
      { text: 'Out of range only.', sources: [7] },
      { text: 'a', sources: [1] }, { text: 'b', sources: [1] }, { text: 'c', sources: [1] },
    ] },
    3,
  )
  assert.equal(out.headline, 'Two similar RFPs were passed.')
  assert.deepEqual(out.points.map((p) => p.text), ['Budget was the reason.', 'a', 'b'])
  assert.deepEqual(out.points[0].sources, [2])
  assert.deepEqual(cleanCheck('nonsense', 3), { headline: '', points: [] })
})
