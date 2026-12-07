import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeLabel, stateCodeFromTags } from './location.ts'

test('the state code is the two-letter geography tag', () => {
  const tags = [
    { tag_group: 'geography', value: 'Louisville/KY' },
    { tag_group: 'geography', value: 'KY' },
    { tag_group: 'sector', value: 'Transit' },
  ]
  assert.equal(stateCodeFromTags(tags), 'KY')
  assert.equal(stateCodeFromTags([{ tag_group: 'geography', value: 'Out of state' }]), null)
  assert.equal(stateCodeFromTags([{ tag_group: 'sector', value: 'KY' }]), null)
})

test('the place reads city, state, and falls back to what is known', () => {
  assert.equal(placeLabel('Louisville', 'KY'), 'Louisville, KY')
  assert.equal(placeLabel('  Louisville ', 'KY'), 'Louisville, KY')
  assert.equal(placeLabel(null, 'KY'), 'Kentucky')
  assert.equal(placeLabel('', 'ZZ'), 'ZZ')
  assert.equal(placeLabel('Louisville', null), 'Louisville')
  assert.equal(placeLabel(null, null), null)
})
