// @ts-check
// Rules for the multi-item pinning dialog (BulkPinningModal.js), kept free of
// React so they can be unit-tested. A "choice" is what the user picked for a
// service: 'keep' (default, leave every item as it is), 'pin' or 'unpin'.

export const LOCAL = 'local'
export const KEEP = 'keep'
export const PIN = 'pin'
export const UNPIN = 'unpin'

/**
 * @typedef {{ pinned?: boolean }} PinnableFile
 * @typedef {'keep' | 'pin' | 'unpin'} Choice
 */

/**
 * @param {PinnableFile} file
 * @param {string[]} remoteServices
 * @param {string} key
 * @returns {boolean}
 */
const isPinnedAt = (file, remoteServices, key) => key === LOCAL ? Boolean(file.pinned) : remoteServices.includes(key)

/**
 * Number of selected files pinned (or pending) at `key`.
 * remoteServicesByFile[i] holds the remote services of files[i].
 * @param {PinnableFile[]} files
 * @param {string[][]} remoteServicesByFile
 * @param {string} key
 * @returns {number}
 */
export const countPinnedAt = (files, remoteServicesByFile, key) =>
  files.filter((file, i) => isPinnedAt(file, remoteServicesByFile[i], key)).length

/**
 * The box shows the result Apply produces: ticked means "pinned on every item".
 * @param {Choice} choice
 * @param {number} pinnedCount
 * @param {number} totalCount
 * @returns {boolean}
 */
export const isTicked = (choice, pinnedCount, totalCount) =>
  choice === PIN || (choice === KEEP && pinnedCount === totalCount)

/**
 * Shows the "N of M pinned" hint only while a partly used service is left as is.
 * @param {Choice} choice
 * @param {number} pinnedCount
 * @param {number} totalCount
 * @returns {boolean}
 */
export const isPartial = (choice, pinnedCount, totalCount) =>
  choice === KEEP && pinnedCount > 0 && pinnedCount < totalCount

/**
 * Partly used service: keep → pin → unpin → keep. Otherwise a plain toggle.
 * @param {Choice} choice
 * @param {number} pinnedCount
 * @param {number} totalCount
 * @returns {Choice}
 */
export const nextChoice = (choice, pinnedCount, totalCount) => {
  if (isTicked(choice, pinnedCount, totalCount)) return UNPIN
  if (choice === UNPIN && pinnedCount > 0 && pinnedCount < totalCount) return KEEP
  return PIN
}

/**
 * One doSetPinning argument set per file whose pins change. 'keep' services
 * keep each file's current state, so an untouched box never unpins anything.
 * @template {PinnableFile} F
 * @param {F[]} files
 * @param {string[][]} remoteServicesByFile
 * @param {string[]} serviceKeys
 * @param {Object<string, Choice>} choices
 * @returns {{ file: F, services: string[], wasLocallyPinned: boolean, previousRemotePins: string[] }[]}
 */
export const buildPinningChanges = (files, remoteServicesByFile, serviceKeys, choices) =>
  files.flatMap((file, i) => {
    const previousRemotePins = remoteServicesByFile[i]
    const current = serviceKeys.filter(key => isPinnedAt(file, previousRemotePins, key))
    const services = serviceKeys.filter(key => {
      const choice = choices[key] || KEEP
      return choice === PIN || (choice === KEEP && current.includes(key))
    })
    const changed = services.length !== current.length || services.some(key => !current.includes(key))
    if (!changed) return []
    return [{ file, services, wasLocallyPinned: Boolean(file.pinned), previousRemotePins }]
  })
