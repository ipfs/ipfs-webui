/* global it, expect */
import { countPinnedAt, isTicked, isPartial, nextChoice, buildPinningChanges } from './bulk-pinning.js'

const createMockFiles = (...pinned) => pinned.map((isPinned, i) => ({ name: `item-${i}`, cid: `cid-${i}`, pinned: isPinned }))
const noRemote = (files) => files.map(() => [])

it('untouched choices on a mixed selection change nothing (bulk-file-pinning AC4)', () => {
  const files = createMockFiles(true, false, false)
  expect(buildPinningChanges(files, noRemote(files), ['local'], {})).toEqual([])
  expect(buildPinningChanges(files, noRemote(files), ['local'], { local: 'keep' })).toEqual([])
})

it('pin on a partly used local service pins only the missing items (bulk-file-pinning AC5)', () => {
  const files = createMockFiles(true, false, false)
  expect(buildPinningChanges(files, noRemote(files), ['local'], { local: 'pin' })).toEqual([
    { file: files[1], services: ['local'], wasLocallyPinned: false, previousRemotePins: [] },
    { file: files[2], services: ['local'], wasLocallyPinned: false, previousRemotePins: [] }
  ])
})

it('unpin on a fully pinned service unpins every item (bulk-file-pinning AC3)', () => {
  const files = createMockFiles(true, true, true)
  const changes = buildPinningChanges(files, noRemote(files), ['local'], { local: 'unpin' })
  expect(changes).toHaveLength(3)
  changes.forEach((change, i) => {
    expect(change).toEqual({ file: files[i], services: [], wasLocallyPinned: true, previousRemotePins: [] })
  })
})

it('a remote pin keeps each item\'s local state (bulk-file-pinning AC10)', () => {
  const files = createMockFiles(true, false)
  expect(buildPinningChanges(files, noRemote(files), ['local', 'svc'], { svc: 'pin' })).toEqual([
    { file: files[0], services: ['local', 'svc'], wasLocallyPinned: true, previousRemotePins: [] },
    { file: files[1], services: ['svc'], wasLocallyPinned: false, previousRemotePins: [] }
  ])
})

it('should leave remote pins of other services alone and skip items already pinned remotely', () => {
  const files = createMockFiles(false, false)
  const remote = [['svc', 'other'], []]
  expect(countPinnedAt(files, remote, 'svc')).toBe(1)
  expect(countPinnedAt(files, remote, 'other')).toBe(1)
  expect(buildPinningChanges(files, remote, ['local', 'svc', 'other'], { svc: 'pin' })).toEqual([
    { file: files[1], services: ['svc'], wasLocallyPinned: false, previousRemotePins: [] }
  ])
  expect(buildPinningChanges(files, remote, ['local', 'svc', 'other'], { other: 'unpin' })).toEqual([
    { file: files[0], services: ['svc'], wasLocallyPinned: false, previousRemotePins: ['svc', 'other'] }
  ])
})

it('partly used service cycles keep → pin → unpin → keep (bulk-file-pinning AC11)', () => {
  // partly used: 1 of 3
  expect(isTicked('keep', 1, 3)).toBe(false)
  expect(isPartial('keep', 1, 3)).toBe(true)
  expect(nextChoice('keep', 1, 3)).toBe('pin')
  expect(isTicked('pin', 1, 3)).toBe(true)
  expect(isPartial('pin', 1, 3)).toBe(false)
  expect(nextChoice('pin', 1, 3)).toBe('unpin')
  expect(isTicked('unpin', 1, 3)).toBe(false)
  expect(isPartial('unpin', 1, 3)).toBe(false)
  expect(nextChoice('unpin', 1, 3)).toBe('keep')

  // fully used: plain toggle
  expect(isTicked('keep', 3, 3)).toBe(true)
  expect(isPartial('keep', 3, 3)).toBe(false)
  expect(nextChoice('keep', 3, 3)).toBe('unpin')
  expect(nextChoice('unpin', 3, 3)).toBe('pin')
  expect(nextChoice('pin', 3, 3)).toBe('unpin')

  // unused: plain toggle
  expect(isTicked('keep', 0, 3)).toBe(false)
  expect(isPartial('keep', 0, 3)).toBe(false)
  expect(nextChoice('keep', 0, 3)).toBe('pin')
  expect(nextChoice('pin', 0, 3)).toBe('unpin')
  expect(nextChoice('unpin', 0, 3)).toBe('pin')
})

it('an item without a pinned flag counts as not pinned locally (bulk-file-pinning AC5)', () => {
  const files = [{ name: 'a', cid: 'cid-a' }, { name: 'b', cid: 'cid-b' }]
  expect(countPinnedAt(files, noRemote(files), 'local')).toBe(0)
  expect(buildPinningChanges(files, noRemote(files), ['local'], {})).toEqual([])
  const changes = buildPinningChanges(files, noRemote(files), ['local'], { local: 'pin' })
  expect(changes).toHaveLength(2)
  changes.forEach(change => expect(change.wasLocallyPinned).toBe(false))
})
