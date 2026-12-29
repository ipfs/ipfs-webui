import { readSetting, writeSetting } from './local-storage.js'

const SETTING_KEY = 'ipfsForceCidV1'

// On unless the user turned it off: CIDv0 (Qm…) is case-sensitive and cannot
// be a subdomain gateway label, so the UI shows base32 CIDv1 by default.
// See https://github.com/ipfs/ipfs-webui/issues/1874
export const DEFAULT_FORCE_CIDV1 = true

// Only a stored boolean counts; a missing or corrupted value keeps the default,
// so the only way to turn this off is an explicit stored false.
const readForceCidV1Setting = () => {
  const setting = readSetting(SETTING_KEY)
  return typeof setting === 'boolean' ? setting : DEFAULT_FORCE_CIDV1
}

const bundle = {
  name: 'cidDisplay',

  /**
   * @param {any} state
   * @param {any} action
   * @returns {any}
   */
  reducer: (state = { forceCidV1: readForceCidV1Setting() }, action) => {
    if (action.type === 'SET_FORCE_CIDV1') {
      return { ...state, forceCidV1: action.payload }
    }

    return state
  },

  /**
   * @param {boolean} enabled - whether to show CIDv0 values as base32 CIDv1
   * @returns {function({dispatch: Function}): Promise<void>}
   */
  doSetForceCidV1: (enabled) => async ({ dispatch }) => {
    await writeSetting(SETTING_KEY, enabled)
    dispatch({ type: 'SET_FORCE_CIDV1', payload: enabled })
  },

  /**
   * Whether CIDv0 values are shown, copied and linked as base32 CIDv1.
   * @param {any} state
   * @returns {boolean}
   */
  selectForceCidV1: (state) => state.cidDisplay.forceCidV1
}

export default bundle
