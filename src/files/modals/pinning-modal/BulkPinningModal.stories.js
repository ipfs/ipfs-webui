import React from 'react'
import { action } from '@storybook/addon-actions'

import i18n from '../../../i18n.js'
import BulkPinningModal from './BulkPinningModal.js'

/**
 * @type {import('@storybook/react').Meta}
 */
export default {
  title: 'Files/Modals/Pinning (multiple items)',
  args: {
    lang: 'en',
    onCancel: action('Cancel'),
    files: [
      {
        name: 'photo.jpg',
        pinned: true,
        cid: 'QmQK3p7MmycDutWkWAzJ4hNN1YBKK9bLTDz9jTtkWf16wC'
      },
      {
        name: 'notes.txt',
        pinned: false,
        cid: 'bafkqaddjnzzxazldoqwxizltoq'
      }
    ],
    remotePins: [],
    notRemotePins: [],
    onPinningSet: action('PinningSet')
  },
  render: (args) => {
    const { lang, ...componentArgs } = args
    return (
      <BulkPinningModal t={i18n.getFixedT(args.lang, 'settings')} {...componentArgs} />
    )
  }
}

/**
 * @type {import('@storybook/react').StoryObj}
 */
export const MixedSelection = {}

export const AllPinned = {
  args: {
    files: [
      {
        name: 'photo.jpg',
        pinned: true,
        cid: 'QmQK3p7MmycDutWkWAzJ4hNN1YBKK9bLTDz9jTtkWf16wC'
      },
      {
        name: 'notes.txt',
        pinned: true,
        cid: 'bafkqaddjnzzxazldoqwxizltoq'
      }
    ]
  }
}
