import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inputsToColumns, momentToInputs, NO_INPUTS, sameInputs } from './moment-edit.ts'
import { calendarDate, formatMoment, toMoment } from './rfp-dates.ts'

test('a day only is stored as a day only, and shows back as the same day', () => {
  const cols = inputsToColumns('questions_due', { date: '2026-12-09', time: '', tz: '' })
  assert.equal(cols.questions_due_has_time, false)
  assert.equal(cols.questions_due_tz, null)
  assert.equal(cols.questions_due_text, null)
  const back = momentToInputs({ at: cols.questions_due_at as string, hasTime: false, tz: null })
  assert.deepEqual(back, { date: '2026-12-09', time: '', tz: '' })
})

test('a time with a zone is the real instant and round-trips through the form', () => {
  const cols = inputsToColumns('proposal_due', { date: '2027-01-08', time: '17:00', tz: 'America/New_York' })
  assert.equal(cols.proposal_due_at, '2027-01-08T22:00:00.000Z')
  assert.equal(cols.proposal_due_tz, 'America/New_York')
  const m = { at: cols.proposal_due_at as string, hasTime: true, tz: 'America/New_York' }
  assert.deepEqual(momentToInputs(m), { date: '2027-01-08', time: '17:00', tz: 'America/New_York' })
  assert.equal(formatMoment(m), 'Jan 8, 2027, 5:00 PM ET')
})

test('a time without a zone is kept as written and marked as having no zone', () => {
  const cols = inputsToColumns('vendor_selection', { date: '2027-02-01', time: '09:30', tz: '' })
  assert.equal(cols.vendor_selection_has_time, true)
  assert.equal(cols.vendor_selection_tz, null)
  const m = { at: cols.vendor_selection_at as string, hasTime: true, tz: null }
  assert.deepEqual(momentToInputs(m), { date: '2027-02-01', time: '09:30', tz: '' })
  assert.match(formatMoment(m), /time zone not stated/)
})

test('no day clears the date, even if a time was typed', () => {
  const cols = inputsToColumns('proposal_due', { date: '', time: '17:00', tz: 'America/New_York' })
  assert.deepEqual(cols, { proposal_due_at: null, proposal_due_has_time: false, proposal_due_tz: null, proposal_due_text: null })
  assert.deepEqual(momentToInputs(null), NO_INPUTS)
})

test('the form compares what was typed with what it started with', () => {
  const m = toMoment({ date: '2027-01-08', time: '17:00', timezone: 'America/Chicago', wording: 'Jan 8 at 5pm CT' })!
  assert.equal(calendarDate(m), '2027-01-08')
  const start = momentToInputs(m)
  assert.equal(sameInputs(start, momentToInputs(m)), true)
  assert.equal(sameInputs(start, { ...start, time: '18:00' }), false)
})
