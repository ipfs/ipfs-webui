/* global describe, it, expect */
import { CID } from 'multiformats/cid'
import { formatCid } from './cid-format.js'

const CID_V0 = 'QmZTR5bcpQD7cFgTorqxZDYaew1Wqgfbd2ud9QqGPAkK2V'
const CID_BASE32 = 'bafybeifffq3aeaymxejo37sn5fyaf7nn7hkfmzwdxyjculx3lw4tyhk7uy'
const CID_V1_INLINE = 'bafkqaddjnzzxazldoqwxizltoq'

describe('formatCid', () => {
  it('converts a CIDv0 object to base32 CIDv1 (show-cids-as-v AC1)', () => {
    expect(formatCid(CID.parse(CID_V0), { forceV1: true })).toBe(CID_BASE32)
  })

  it('converts a CIDv0 string to base32 CIDv1 (show-cids-as-v AC1)', () => {
    expect(formatCid(CID_V0, { forceV1: true })).toBe(CID_BASE32)
  })

  it('keeps the original text when forceV1 is off (show-cids-as-v AC5)', () => {
    expect(formatCid(CID.parse(CID_V0), { forceV1: false })).toBe(CID_V0)
    expect(formatCid(CID_V0, { forceV1: false })).toBe(CID_V0)
    expect(formatCid(CID_V0)).toBe(CID_V0)
  })

  it('returns a CIDv1 unchanged (show-cids-as-v AC11)', () => {
    expect(formatCid(CID.parse(CID_V1_INLINE), { forceV1: true })).toBe(CID_V1_INLINE)
    expect(formatCid(CID_V1_INLINE, { forceV1: true })).toBe(CID_V1_INLINE)
    expect(formatCid(CID.parse(CID_BASE32), { forceV1: true })).toBe(CID_BASE32)
  })

  it('passes invalid and empty values through without throwing (show-cids-as-v AC11)', () => {
    expect(() => formatCid('not-a-cid', { forceV1: true })).not.toThrow()
    expect(() => formatCid('', { forceV1: true })).not.toThrow()
    expect(() => formatCid(null, { forceV1: true })).not.toThrow()
    expect(() => formatCid(undefined, { forceV1: true })).not.toThrow()
    expect(formatCid('not-a-cid', { forceV1: true })).toBe('not-a-cid')
    expect(formatCid('', { forceV1: true })).toBe('')
    expect(formatCid(null, { forceV1: true })).toBe('')
    expect(formatCid(undefined, { forceV1: true })).toBe('')
  })
})
