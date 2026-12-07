import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPassed, passLine, passReasons, passSummary, reasonCounts } from './pass-history.ts'

const pass = (reason: string | null, from: string | null = 'questions_sent') => ({ status: 'closed_passed', closed_reason: reason, passed_from_status: from, outcome_notes: null })
const won = { status: 'closed_won', closed_reason: null, passed_from_status: null, outcome_notes: null }

test('reads the reasons back in order', () => {
  assert.deepEqual(passReasons('Budget, Timeline'), ['Budget', 'Timeline'])
  assert.deepEqual(passReasons(null), [])
  assert.deepEqual(passReasons('Something else'), [])
})

test('says where it was passed and why', () => {
  assert.equal(passLine(pass('Budget, Timeline')), 'Passed at Questions · Budget, Timeline')
  assert.equal(passLine(pass('Not a fit', 'evaluate_ready')), 'Passed at Evaluate · Not a fit')
  assert.equal(passLine(pass('Scope', null)), 'Passed · Scope')
})

test('counts reasons, most common first', () => {
  assert.deepEqual(reasonCounts([pass('Budget'), pass('Budget, Scope'), pass('Scope'), pass('Timeline')]), [
    { reason: 'Budget', count: 2 },
    { reason: 'Scope', count: 2 },
    { reason: 'Timeline', count: 1 },
  ])
})

test('summarizes the passes among the matches, and is silent with none', () => {
  assert.equal(isPassed(won), false)
  assert.equal(passSummary([{ item: won }, { item: pass('Budget') }, { item: pass('Budget, Timeline') }]), 'You passed on 2 of the 3 closest matches: Budget ×2, Timeline ×1.')
  assert.equal(passSummary([{ item: won }]), null)
})
