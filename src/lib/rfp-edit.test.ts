import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planEdit, startForm, type EditableRfp } from './rfp-edit.ts'

const rfp = (over: Partial<EditableRfp> = {}): EditableRfp => ({
  title: 'Website Redesign',
  client_name: 'Riverbend',
  city: 'Louisville',
  due_date_source: 'inferred',
  manual_fields: [],
  questions_policy: 'due',
  budget_min_usd: 95000,
  budget_max_usd: 125000,
  proposal_due_at: '2027-01-08T22:00:00.000Z', proposal_due_has_time: true, proposal_due_tz: 'America/New_York', proposal_due_text: 'Jan 8, 5pm ET',
  questions_due_at: '2026-12-09T12:00:00.000Z', questions_due_has_time: false, questions_due_tz: null, questions_due_text: 'Dec 9',
  vendor_selection_at: null, vendor_selection_has_time: false, vendor_selection_tz: null, vendor_selection_text: null,
  ...over,
})

const ok = (plan: ReturnType<typeof planEdit>) => {
  assert.equal(plan.ok, true)
  return plan as Extract<ReturnType<typeof planEdit>, { ok: true }>
}

test('saving without changing anything writes nothing, so the RFP\'s own wording and sources stay', () => {
  const r = rfp()
  assert.deepEqual(ok(planEdit(r, 'KY', startForm(r, 'KY'))).patch, {})
})

test('a changed proposal time is stored as typed by the team and keeps its zone', () => {
  const r = rfp()
  const form = startForm(r, 'KY')
  form.proposal = { ...form.proposal, time: '12:00' }
  const { patch } = ok(planEdit(r, 'KY', form))
  assert.equal(patch.due_date_source, 'manual')
  assert.equal(patch.proposal_due_at, '2027-01-08T17:00:00.000Z')
  assert.equal(patch.proposal_due_tz, 'America/New_York')
  assert.equal(patch.proposal_due_text, null)
  assert.equal(patch.questions_due_at, undefined)
})

test('questions: due needs a day, not allowed clears the date, and both are remembered as typed', () => {
  const r = rfp()
  const missing = startForm(r, null)
  missing.questions = { date: '', time: '', tz: '' }
  assert.equal(planEdit(r, null, missing).ok, false)

  const none = startForm(r, null)
  none.questionsPolicy = 'not_allowed'
  const { patch } = ok(planEdit(r, null, none))
  assert.equal(patch.questions_policy, 'not_allowed')
  assert.equal(patch.questions_due_at, null)
  assert.deepEqual(patch.manual_fields, ['questions'])

  // Back to not stated: no longer a typed value.
  const typed = rfp({ manual_fields: ['questions'], questions_policy: 'not_allowed', questions_due_at: null, questions_due_text: null })
  const reset = startForm(typed, null)
  reset.questionsPolicy = 'not_stated'
  assert.deepEqual(ok(planEdit(typed, null, reset)).patch.manual_fields, [])
})

test('a vendor selection date is added and cleared', () => {
  const r = rfp()
  const form = startForm(r, null)
  form.vendor = { date: '2027-02-15', time: '', tz: '' }
  const added = ok(planEdit(r, null, form)).patch
  assert.equal(added.vendor_selection_has_time, false)
  assert.deepEqual(added.manual_fields, ['vendor_selection'])
})

test('the budget is read the way it is typed, marked as entered, and a bad one is refused', () => {
  const r = rfp()
  const form = startForm(r, null)
  form.budget = 'up to $100K'
  const plan = ok(planEdit(r, null, form))
  assert.deepEqual([plan.patch.budget_min_usd, plan.patch.budget_max_usd, plan.patch.budget_source, plan.patch.budget_wording], [null, 100000, 'manual', null])
  assert.equal(plan.budgetChanged, true)
  assert.deepEqual(plan.budget, { min: null, max: 100000 })

  const cleared = startForm(r, null)
  cleared.budget = ''
  const blank = ok(planEdit(r, null, cleared))
  assert.deepEqual([blank.patch.budget_min_usd, blank.patch.budget_source], [null, null])

  const bad = startForm(r, null)
  bad.budget = 'lots'
  assert.equal(planEdit(r, null, bad).ok, false)
})

test('location: a changed city or state is remembered, and the state change is flagged for its tag', () => {
  const r = rfp()
  const city = startForm(r, 'KY')
  city.city = 'Lexington'
  const a = ok(planEdit(r, 'KY', city))
  assert.equal(a.patch.city, 'Lexington')
  assert.deepEqual(a.patch.manual_fields, ['location'])
  assert.equal(a.stateChanged, false)

  const state = startForm(r, 'KY')
  state.state = 'OH'
  assert.equal(ok(planEdit(r, 'KY', state)).stateChanged, true)

  const cleared = startForm(rfp({ manual_fields: ['location'] }), 'KY')
  cleared.city = ''
  cleared.state = ''
  const c = ok(planEdit(rfp({ manual_fields: ['location'] }), 'KY', cleared))
  assert.equal(c.patch.city, null)
  assert.deepEqual(c.patch.manual_fields, [])
})
