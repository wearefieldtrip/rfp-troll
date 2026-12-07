import assert from 'node:assert/strict'
import { test } from 'node:test'
import { historyRunning } from './history-status.ts'

const now = new Date('2026-12-07T15:00:00Z')

test('running only while it is recent', () => {
  assert.equal(historyRunning({ history_check_status: 'running', history_check_started_at: '2026-12-07T14:58:00Z' }, now), true)
  assert.equal(historyRunning({ history_check_status: 'running', history_check_started_at: '2026-12-07T14:50:00Z' }, now), false)
  assert.equal(historyRunning({ history_check_status: 'done', history_check_started_at: '2026-12-07T14:59:00Z' }, now), false)
  assert.equal(historyRunning(undefined, now), false)
})
