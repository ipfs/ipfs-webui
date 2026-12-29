import { promisify } from 'util'
import Crypto from 'crypto'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import * as dagPb from '@ipld/dag-pb'

export async function fakeCid () {
  const randomBytesBuffer = await promisify(Crypto.randomBytes)(Math.round(Math.random() * 1000))
  const bytes = new Uint8Array(randomBytesBuffer)
  const mh = await sha256.digest(bytes)

  return CID.create(0, dagPb.code, mh)
}

/**
 * Imports unique content as a CIDv0 (Qm…) and copies it into MFS under a
 * unique name, so a test sees the legacy form whatever Kubo's
 * Import.CidVersion default is. Throws if Kubo did not return a CIDv0.
 * @param {import('kubo-rpc-client').KuboRPCClient} ipfs - Kubo RPC client
 * @param {string} prefix - start of the MFS file name
 * @param {{ pin?: boolean }} [opts] - `pin` keeps the import pinned
 */
export async function seedCidV0File (ipfs, prefix, { pin = false } = {}) {
  // Optional E2E_RUN_TOKEN: a runner that starts several copies of these
  // tests against one node sets it, so each copy's files stay its own
  const token = process.env.E2E_RUN_TOKEN ? `${process.env.E2E_RUN_TOKEN}-` : ''
  const name = `${prefix}-${token}${Crypto.randomUUID()}.txt`
  const { cid } = await ipfs.add(`${name} ${Crypto.randomUUID()}`, { cidVersion: 0, pin })
  if (cid.version !== 0) throw new Error(`expected a CIDv0, got ${cid}`)
  await ipfs.files.cp(`/ipfs/${cid}`, `/${name}`, { flush: true })
  return {
    name,
    cid,
    v0: cid.toString(),
    v1: cid.toV1().toString(),
    cleanup: async () => {
      await ipfs.files.rm(`/${name}`).catch(() => {})
      await ipfs.pin.rm(cid).catch(() => {}) // not pinned is fine
    }
  }
}
