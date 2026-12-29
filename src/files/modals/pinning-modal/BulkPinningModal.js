import React, { useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { withTranslation } from 'react-i18next'
import { humanSize } from '../../../lib/files.js'
import Button from '../../../components/button/button.tsx'
import Checkbox from '../../../components/checkbox/Checkbox.js'
import GlyphPin from '../../../icons/GlyphPin.js'
import Icon from '../../../icons/StrokePinCloud.js'
import { Modal, ModalActions, ModalBody } from '../../../components/modal/modal'
import { complianceReportsHomepage } from '../../../constants/pinning.js'
import { connect } from 'redux-bundler-react'
import { PinIcon } from './PinningModal.js'
import { LOCAL, KEEP, countPinnedAt, isTicked, isPartial, nextChoice, buildPinningChanges } from './bulk-pinning.js'
import './PinningModal.css'

// Pinning dialog for two or more selected items. Each item is pinned or unpinned
// on its own; a service the user does not touch leaves every item as it is.
export const BulkPinningModal = ({ t, tReady, onCancel, onPinningSet, files, pinningServices, remotePins, notRemotePins, pendingPins, doGetFileSizeThroughCid, doSelectRemotePinsForFile, doFetchPinningServices, doFetchRemotePins, className, ...props }) => {
  const remoteServicesByFile = useMemo(() => files.map(file => doSelectRemotePinsForFile(file, remotePins, notRemotePins, pendingPins)), [doSelectRemotePinsForFile, files, remotePins, notRemotePins, pendingPins])
  // serviceKey -> 'keep' | 'pin' | 'unpin'; kept apart from the fetched pin state,
  // so a late remote status update never overrides what the user clicked
  const [choices, setChoices] = useState({})
  const [size, setSize] = useState(null)

  useEffect(() => {
    doFetchPinningServices()
    const fetchSize = async () => {
      const sizes = await Promise.all(files.map(file => doGetFileSizeThroughCid(file.cid)))
      setSize(sizes.reduce((total, s) => total + (s || 0), 0))
    }
    fetchSize()
    doFetchRemotePins(files)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files])

  const services = [
    { key: LOCAL, name: t('pinningModal.localNode') },
    ...pinningServices.map(({ name, icon }) => ({ key: name, name, icon }))
  ]
  const totalCount = files.length

  const apply = () => onPinningSet(buildPinningChanges(files, remoteServicesByFile, services.map(s => s.key), choices))

  return (
    <Modal {...props} className={className} onCancel={onCancel} >
      <ModalBody title={t('pinningModal.title')} Icon={Icon}>
        <div className="pinningModalContainer">
          { services.map(({ key, name, icon }, index) => {
            const choice = choices[key] || KEEP
            const pinnedCount = countPinnedAt(files, remoteServicesByFile, key)
            return (
              <button className="flex items-center pa1 hoverable-button" key={key} data-testid="bulk-pinning-service" data-service={key} onClick={() => setChoices({ ...choices, [key]: nextChoice(choice, pinnedCount, totalCount) })}>
                <Checkbox className='pv3 pl3 pr1 flex-none' checked={isTicked(choice, pinnedCount, totalCount)} style={{ pointerEvents: 'none' }}/>
                { key === LOCAL
                  ? <GlyphPin fill="currentColor" width={32} height={32} className="mr1 aqua flex-shrink-0"/>
                  : <PinIcon index={index - 1} icon={icon}/> }
                <p className="f5 w-100">{ name }</p>
                { isPartial(choice, pinnedCount, totalCount) &&
                  <span className="f6 charcoal-muted nowrap pr2" data-testid="bulk-pinning-partial">{ t('pinningModal.partiallyPinned', { pinnedCount, totalCount }) }</span> }
              </button>
            )
          })}
        </div>
        <a className="mb1 tl f7 charcoal-muted no-underline underline-hover" target="_blank" rel="noreferrer" href={complianceReportsHomepage}>{ t('pinningModal.complianceLabel') }</a>
        <p className="f6 charcoal">{t('pinningModal.totalSize', { size: humanSize(size) })}</p>
      </ModalBody>

      <ModalActions>
        <Button className='ma2 tc' bg='bg-gray' onClick={onCancel}>{t('app:actions.cancel')}</Button>
        <Button className='ma2 tc' bg='bg-teal' onClick={apply}>{t('app:actions.apply')}</Button>
      </ModalActions>
    </Modal>
  )
}

BulkPinningModal.propTypes = {
  onCancel: PropTypes.func.isRequired,
  onPinningSet: PropTypes.func.isRequired,
  t: PropTypes.func.isRequired,
  files: PropTypes.array.isRequired
}

BulkPinningModal.defaultProps = {
  className: ''
}

export default connect(
  'selectPinningServices',
  'selectRemotePins',
  'selectPendingPins',
  'selectNotRemotePins',
  'doSelectRemotePinsForFile',
  'doGetFileSizeThroughCid',
  'doFetchPinningServices',
  'doFetchRemotePins',
  withTranslation('files')(BulkPinningModal)
)
