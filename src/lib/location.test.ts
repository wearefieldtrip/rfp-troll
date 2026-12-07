import assert from 'node:assert/strict'
import { test } from 'node:test'
import { locationFromTags } from './location.ts'

test('the location is the issuer\'s state, spelled out', () => {
  const tags = [
    { tag_group: 'geography', value: 'Louisville/KY' },
    { tag_group: 'geography', value: 'KY' },
    { tag_group: 'sector', value: 'Transit' },
  ]
  assert.equal(locationFromTags(tags), 'Kentucky')
  assert.equal(locationFromTags([{ tag_group: 'geography', value: 'Out of state' }, { tag_group: 'geography', value: 'IL' }]), 'Illinois')
})

test('no state tag means not stated, and an unknown code is shown as it is', () => {
  assert.equal(locationFromTags([{ tag_group: 'sector', value: 'Transit' }]), null)
  assert.equal(locationFromTags([{ tag_group: 'geography', value: 'Out of state' }]), null)
  assert.equal(locationFromTags([{ tag_group: 'geography', value: 'ZZ' }]), 'ZZ')
})
