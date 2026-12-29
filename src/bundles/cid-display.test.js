/* global describe, it, expect, beforeEach */
import { composeBundles } from 'redux-bundler'
import cidDisplayBundle from './cid-display.js'

const createStore = () => composeBundles(cidDisplayBundle)()

describe('cidDisplay bundle', () => {
  beforeEach(() => window.localStorage.clear())

  it('is on when nothing is stored (show-cids-as-v AC11)', () => {
    expect(createStore().selectForceCidV1()).toBe(true)
  })

  it('stays on for a corrupted or non-boolean stored value (show-cids-as-v AC11)', () => {
    for (const value of ['garbage', JSON.stringify('false'), '0']) {
      window.localStorage.setItem('ipfsForceCidV1', value)
      expect(createStore().selectForceCidV1()).toBe(true)
    }
  })

  it('is off only for a stored false (show-cids-as-v AC11)', () => {
    window.localStorage.setItem('ipfsForceCidV1', 'false')
    expect(createStore().selectForceCidV1()).toBe(false)
    window.localStorage.setItem('ipfsForceCidV1', 'true')
    expect(createStore().selectForceCidV1()).toBe(true)
  })

  it('doSetForceCidV1 writes the choice and a new store reads it back (show-cids-as-v AC5)', async () => {
    const store = createStore()
    await store.doSetForceCidV1(false)
    expect(store.selectForceCidV1()).toBe(false)
    expect(window.localStorage.getItem('ipfsForceCidV1')).toBe('false')
    expect(createStore().selectForceCidV1()).toBe(false)
  })
})
