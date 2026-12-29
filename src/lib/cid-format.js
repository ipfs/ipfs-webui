import { CID } from 'multiformats/cid'

/**
 * Text for showing, copying or linking a CID. With `forceV1`, a CIDv0 (Qm…)
 * becomes its base32 CIDv1 (bafy…), which is case-insensitive and fits a
 * subdomain gateway label. Display only: pins, remote pins and RPC calls are
 * matched by the node's own CID text, so they must keep using that.
 * See https://github.com/ipfs/ipfs-webui/issues/1874
 *
 * Anything else (a CIDv1, an invalid or empty value, forceV1 off) is returned
 * as its string form, and this never throws.
 *
 * @param {CID|string|null|undefined} cid - the CID object or text to format
 * @param {{ forceV1?: boolean }} opts - `forceV1` converts CIDv0 to base32 CIDv1; optional
 * @returns {string} the text to display, or '' for a missing value
 */
export function formatCid (cid, { forceV1 = false } = {}) {
  const text = cid == null ? '' : String(cid)
  if (!forceV1 || !text) return text

  try {
    const parsed = CID.asCID(cid) ?? CID.parse(text)
    return parsed.version === 0 ? parsed.toV1().toString() : text
  } catch {
    return text
  }
}
