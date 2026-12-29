import { test, expect, generateUUID } from './setup/coverage.js'
import { fixtureData } from './fixtures/index.js'
import { files, explore, nav, dismissImportNotification } from './setup/locators.js'
import { selectViewMode, toggleSearchFilter } from '../helpers/grid'
import all from 'it-all'
import filesize from 'filesize'
import * as kuboRpcModule from 'kubo-rpc-client'
import http from 'node:http'

test.describe('Files screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/files')
    // dismiss any lingering import notification from previous tests
    await dismissImportNotification(page)
  })

  test('should have the active Add menu', async ({ page }) => {
    const importButton = files.importButton(page)
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(files.addFileOption(page)).toBeVisible()
    await expect(files.addFolderOption(page)).toBeVisible()
    await expect(files.addByPathOption(page)).toBeVisible()
    await expect(files.addNewFolderOption(page)).toBeVisible()
    await expect(page.getByText('Bulk import')).toBeVisible()

    // close menu with Escape key
    await page.keyboard.press('Escape')
  })

  test('should allow for a successful import of two files', async ({ page }) => {
    const importButton = files.importButton(page)
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(files.addFileOption(page)).toBeVisible()

    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      files.addFileOption(page).click()
    ])

    // select static text files via fileChooser
    const file1 = fixtureData('file.txt')
    const file2 = fixtureData('file2.txt')
    await fileChooser.setFiles([file1.path, file2.path])

    // expect files to be added to the file list
    const fileRow1 = page.getByTestId('file-row').filter({ hasText: 'file.txt' })
    const fileRow2 = page.getByTestId('file-row').filter({ hasText: 'file2.txt' })
    await expect(fileRow1).toBeVisible()
    await expect(fileRow2).toBeVisible()

    // expect valid CID to be present on the page
    const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
    const [result1, result2] = await all(ipfs.addAll([file1.data, file2.data]))
    await expect(page.getByText(result1.cid.toString()).first()).toBeVisible()
    await expect(page.getByText(result2.cid.toString()).first()).toBeVisible()

    // expect human readable sizes in format from ./src/lib/files.js#humanSize
    const human = (b) => (b
      ? filesize(b, {
        standard: 'iec',
        base: 2,
        round: b >= 1073741824 ? 1 : 0
      })
      : '-')

    // only check the files we just uploaded
    for (const fileName of ['file.txt', 'file2.txt']) {
      const stat = await ipfs.files.stat(`/${fileName}`)
      const fileRow = page.getByTestId('file-row').filter({ hasText: fileName })
      await expect(fileRow).toBeVisible()
      await expect(fileRow.getByText(human(stat.size))).toBeVisible()
    }
  })

  test('should have active Context menu that allows Inspection of the DAG', async ({ page }) => {
    // dedicated test file to make this isolated from the rest
    const testFilename = 'explorer-context-menu-test.txt'
    const testCid = 'bafkqaddjnzzxazldoqwxizltoq'

    // first: create a test file via "Add by path"
    const importButton = files.importButton(page)
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(files.addByPathOption(page)).toBeVisible()
    await files.addByPathOption(page).click()

    // wait for dialog inputs to be visible (dialog may have animation)
    const pathInput = files.dialogInput(page, 'path')
    await expect(pathInput).toBeVisible()

    await pathInput.fill(`/ipfs/${testCid}`)
    await files.dialogInput(page, 'name').fill(testFilename)
    await page.keyboard.press('Enter')

    // expect file with matching filename to be added to the file list
    const fileRow = page.getByTestId('file-row').filter({ hasText: testFilename })
    await expect(fileRow).toBeVisible()

    // open context menu
    const contextButton = files.contextMenuButton(page, testFilename)
    await expect(contextButton).toBeVisible()
    await contextButton.click()

    const inspectMenuItem = files.contextMenuItem(page, 'Inspect')
    await expect(inspectMenuItem).toBeVisible()

    // click on Inspect option
    await inspectMenuItem.click()

    // confirm Explore screen was opened with correct CID
    await page.waitForURL(`/#/explore/${testCid}`)
    await expect(page.getByText('CID info')).toBeVisible()
  })

  test('should successfully import file via Add by path', async ({ page }) => {
    // bafkqac3imvwgy3zao5xxe3de is the inlined CID for "hello world"
    const testCid = 'bafkqac3imvwgy3zao5xxe3de'
    const testPath = `/ipfs/${testCid}`
    const testFilename = 'add-by-path-test.txt'

    // Open Import menu and click "From IPFS"
    const importButton = files.importButton(page)
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(files.addByPathOption(page)).toBeVisible()
    await files.addByPathOption(page).click()

    // Fill in the dialog
    const pathInput = files.dialogInput(page, 'path')
    await expect(pathInput).toBeVisible()
    await pathInput.fill(testPath)
    await files.dialogInput(page, 'name').fill(testFilename)

    // Click Import button
    const importDialogButton = page.getByRole('button', { name: 'Import' })
    await expect(importDialogButton).toBeVisible()
    await importDialogButton.click()

    // Wait for dialog to close
    await expect(pathInput).not.toBeVisible({ timeout: 10000 })

    // Verify file appears in the file list with the correct CID
    const fileRow = page.getByTestId('file-row').filter({ hasText: testFilename })
    await expect(fileRow).toBeVisible({ timeout: 30000 })
    await expect(fileRow.getByText(testCid).first()).toBeVisible()
  })

  // Regression test: trailing slash in path should be handled correctly
  test('should successfully import path with trailing slash', async ({ page }) => {
    const testCid = 'bafkqac3imvwgy3zao5xxe3de'
    // Path with trailing slash - should still work
    const testPath = `/ipfs/${testCid}/`
    const testFilename = 'trailing-slash-test.txt'

    await files.importButton(page).click()
    await files.addByPathOption(page).click()
    const pathInput = files.dialogInput(page, 'path')
    await expect(pathInput).toBeVisible()
    await pathInput.fill(testPath)
    await files.dialogInput(page, 'name').fill(testFilename)
    await page.keyboard.press('Enter')

    // Wait for dialog to close
    await expect(pathInput).not.toBeVisible({ timeout: 10000 })

    // Verify file appears with the custom filename
    const fileRow = page.getByTestId('file-row').filter({ hasText: testFilename })
    await expect(fileRow).toBeVisible({ timeout: 30000 })
  })

  test('should show error notification when importing non-existent path', async ({ page }) => {
    // bafkqac3imvwgy3zao5xxe3de is the inlined CID for "hello world" (a file, not a dir)
    // Trying to access /404 inside it fails because you can't traverse into a file
    const nonExistentPath = '/ipfs/bafkqac3imvwgy3zao5xxe3de/404'

    // Open Import menu and click "From IPFS"
    const importButton = files.importButton(page)
    await expect(importButton).toBeVisible()
    await importButton.click()

    await expect(files.addByPathOption(page)).toBeVisible()
    await files.addByPathOption(page).click()

    // Fill in the dialog with the non-existent path
    const pathInput = files.dialogInput(page, 'path')
    await expect(pathInput).toBeVisible()
    await pathInput.fill(nonExistentPath)

    // Click Import button to submit
    const importDialogButton = page.getByRole('button', { name: 'Import' })
    await expect(importDialogButton).toBeVisible()
    await importDialogButton.click()

    // Wait for the dialog to close (the path input should disappear)
    await expect(pathInput).not.toBeVisible({ timeout: 10000 })

    // Wait for any import notification to appear
    const notification = page.locator('.fileImportStatus')
    await expect(notification).toBeVisible({ timeout: 30000 })

    // The notification should show "Failed to import" instead of "Imported 0 items"
    const errorNotification = page.locator('.fileImportStatus').filter({ hasText: /Failed to import/i })
    await expect(errorNotification).toBeVisible()

    // Verify error styling is applied (red background)
    const errorContainer = page.locator('.fileImportStatusError')
    await expect(errorContainer).toBeVisible()

    // Verify the path is shown in the error details (in the fileImportStatusName span)
    await expect(notification.locator('.fileImportStatusName').filter({ hasText: nonExistentPath })).toBeVisible()

    // Verify the actual error message is displayed (in the dark-red error div)
    const errorDetail = notification.locator('.dark-red.f7')
    await expect(errorDetail).toBeVisible()
    // Verify it contains the expected error from IPFS
    await expect(errorDetail).toContainText('cp: cannot get node from path')
  })

  // Regression test: ensure previous import errors are cleared when starting a new import.
  // Without the fix in doFilesAddPath, the second (successful) import would show
  // "Failed to import 2 items" because errors from previous imports accumulate.
  test('should clear previous errors when starting new import', async ({ page }) => {
    const validPath = '/ipfs/bafkqac3imvwgy3zao5xxe3de'
    const invalidPath = '/ipfs/bafkqac3imvwgy3zao5xxe3de/404'
    // Use unique filename to avoid conflicts when tests run in parallel
    const uniqueFilename = `clear-errors-test-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`

    // First, import an invalid path to create an error
    await files.importButton(page).click()
    await files.addByPathOption(page).click()
    await files.dialogInput(page, 'path').fill(invalidPath)
    await page.getByRole('button', { name: 'Import' }).click()

    // Wait for error notification
    const notification = page.locator('.fileImportStatus')
    await expect(notification.filter({ hasText: /Failed to import 1 item/i })).toBeVisible({ timeout: 30000 })

    // Verify error styling IS present after failed import
    const errorContainer = page.locator('.fileImportStatusError')
    await expect(errorContainer).toBeVisible()

    // Now import a valid path with a unique filename to avoid conflicts with other parallel tests
    await files.importButton(page).click()
    await expect(files.addByPathOption(page)).toBeVisible()
    await files.addByPathOption(page).click()
    const pathInput = files.dialogInput(page, 'path')
    await expect(pathInput).toBeVisible()
    await pathInput.fill(validPath)
    await files.dialogInput(page, 'name').fill(uniqueFilename)
    // Press Enter to submit (notification overlaps Import button at bottom of screen)
    await page.keyboard.press('Enter')

    // Wait for success notification title - should show "Imported 1 item", not "Failed to import"
    const notificationTitle = notification.locator('.fileImportStatusButton span').first()
    await expect(notificationTitle).toHaveText('Imported 1 item', { timeout: 30000 })

    // Verify success styling - no error class on the header
    await expect(errorContainer).not.toBeVisible()

    // Expand the drawer to check items (click on the header button)
    const drawerButton = notification.locator('.fileImportStatusButton')
    // Ensure drawer is expanded (aria-expanded="true")
    const isExpanded = await drawerButton.getAttribute('aria-expanded')
    if (isExpanded !== 'true') {
      await drawerButton.click()
    }

    // Verify BOTH items shown in drawer (failed + successful)
    await expect(notification.locator('.fileImportStatusName').filter({ hasText: invalidPath })).toBeVisible()
    await expect(notification.locator('.fileImportStatusName').filter({ hasText: uniqueFilename })).toBeVisible()
  })

  test('should show error page when navigating to non-existing path', async ({ page }) => {
    // bafyaabakaieac is CIDv1 of an empty directory, so /404 inside it does not exist
    const nonExistingPath = '/ipfs/bafyaabakaieac/404'

    // enter the path in the explore form input and click Browse
    await explore.cidInput(page).fill(nonExistingPath)
    await expect(explore.browseButton(page)).toBeEnabled()
    await explore.browseButton(page).click()

    // expect error page to be displayed with the correct title
    await expect(page.getByRole('heading', { name: 'Unable to load this path' })).toBeVisible()

    // expect the path to be displayed in the error message area (below the heading)
    await expect(page.locator('p.truncate').filter({ hasText: 'bafyaabakaieac/404' })).toBeVisible()

    // expect the "Go to Files" button to be present and working
    const goToFilesButton = page.getByRole('link', { name: 'Go to Files' })
    await expect(goToFilesButton).toBeVisible()
    await goToFilesButton.click()

    // confirm navigation back to files root
    await page.waitForURL('/#/files')
  })

  test.describe('Search filter', () => {
    // inline CIDs for small text content (no network needed)
    const orangeCid = 'bafkqaddjnzzxazldoqwxizltoq'
    const appleCid = 'bafkqac3imvwgy3zao5xxe3de'
    const orangeFile = 'search-orange.txt'
    const appleFile = 'search-apple.txt'

    /**
     * Import a file via "Add by path" using an inline CID.
     */
    async function importByPath (page, cid, filename) {
      await files.importButton(page).click()
      await expect(files.addByPathOption(page)).toBeVisible()
      await files.addByPathOption(page).click()

      const pathInput = files.dialogInput(page, 'path')
      await expect(pathInput).toBeVisible()
      await pathInput.fill(`/ipfs/${cid}`)
      await files.dialogInput(page, 'name').fill(filename)
      await page.keyboard.press('Enter')

      // wait for dialog to close
      await expect(pathInput).not.toBeVisible({ timeout: 10000 })
    }

    test.beforeEach(async ({ page }) => {
      test.slow()

      // import two files with distinct names
      await importByPath(page, orangeCid, orangeFile)
      await dismissImportNotification(page)
      await importByPath(page, appleCid, appleFile)
      await dismissImportNotification(page)

      // verify both files are visible before each test
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible({ timeout: 30000 })
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).toBeVisible({ timeout: 30000 })
    })

    test('search is hidden by default', async ({ page }) => {
      await expect(files.searchInput(page)).not.toBeVisible()

      await files.searchToggle(page).click()
      await expect(files.searchInput(page)).toBeVisible()
    })

    test('filter by name in list view', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('orange')

      // only the orange file should be visible
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()

      // filtered count should show "1 /"
      await expect(page.getByText(/^1\s*\/\s*\d+$/)).toBeVisible()
    })

    test('filter by CID in list view', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      // get the CID from the orange file row
      const orangeRow = page.getByTestId('file-row').filter({ hasText: orangeFile })
      const cidText = await orangeRow.locator('div.monospace').textContent()
      // use last 10 chars of the CID to avoid shared prefix between inline CIDs
      const trimmed = cidText.trim()
      const cidFragment = trimmed.slice(-10)

      await files.searchInput(page).fill(cidFragment)

      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()
    })

    test('filter by name in grid view', async ({ page }) => {
      await selectViewMode(page, 'grid')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('apple')

      // only the apple file should be visible
      await expect(files.gridFileByName(page, appleFile)).toBeVisible()
      await expect(files.gridFileByName(page, orangeFile)).not.toBeVisible()
    })

    test('hiding search clears filter', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('orange')
      // only orange visible
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()

      // hide the search filter
      await toggleSearchFilter(page, false)

      await expect(files.searchInput(page)).not.toBeVisible()
      // both files should be visible again
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).toBeVisible()
    })

    test('pressing Escape clears the filter', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('orange')

      // only the orange file should be visible
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()

      // press Escape while focused on the search input
      await files.searchInput(page).press('Escape')

      // filter should be cleared and both files visible again
      await expect(files.searchInput(page)).toHaveValue('')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).toBeVisible()
    })

    test('pressing / opens search and auto-focuses input', async ({ page }) => {
      await selectViewMode(page, 'list')

      // search should be hidden initially
      await expect(files.searchInput(page)).not.toBeVisible()

      // press / to open search (focus must not be in an input)
      await page.keyboard.press('/')

      // search input should appear and be focused
      await expect(files.searchInput(page)).toBeVisible()
      await expect(files.searchInput(page)).toBeFocused()

      // type a filter term directly (input is focused)
      await page.keyboard.type('orange')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()
    })

    test('pressing / re-focuses input when search is visible but not focused', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('orange')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()

      // move focus out of the search input
      await files.searchInput(page).blur()
      await expect(files.searchInput(page)).not.toBeFocused()

      // press / should re-focus the input, not hide search
      await page.keyboard.press('/')
      await expect(files.searchInput(page)).toBeVisible()
      await expect(files.searchInput(page)).toBeFocused()

      // filter text should still be intact
      await expect(files.searchInput(page)).toHaveValue('orange')
    })

    test('pressing / focuses search after navigating away and back', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      // confirm search input is visible
      await expect(files.searchInput(page)).toBeVisible()

      // navigate to Status page
      await nav.status(page).click()
      await page.waitForURL('/#/')

      // navigate back to Files
      await nav.files(page).click()
      await page.waitForURL('/#/files')

      // search input should still be visible (persisted in localStorage)
      await expect(files.searchInput(page)).toBeVisible()

      // but it should NOT be focused on page load
      await expect(files.searchInput(page)).not.toBeFocused()

      // press / to focus the search input
      await page.keyboard.press('/')
      await expect(files.searchInput(page)).toBeFocused()
    })

    test('no matches message', async ({ page }) => {
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('nonexistent-file-xyz')

      await expect(page.getByText('No files match your search')).toBeVisible()
    })

    test('select all only selects filtered files in grid view', async ({ page }) => {
      await selectViewMode(page, 'grid')
      await toggleSearchFilter(page, true)

      // filter to show only the orange file
      await files.searchInput(page).fill('orange')
      await expect(files.gridFileByName(page, orangeFile)).toBeVisible()
      await expect(files.gridFileByName(page, appleFile)).not.toBeVisible()

      // click "Select all entries" checkbox (use label text since the input is absolutely positioned)
      const selectAllLabel = page.getByText('Select all entries')
      await expect(selectAllLabel).toBeVisible()
      await selectAllLabel.click()

      // the selected actions bar should show "1" (only the filtered file)
      const selectedActions = page.locator('.selectedActions')
      await expect(selectedActions).toBeVisible()
      await expect(selectedActions.getByText('Item selected')).toBeVisible()
    })

    test('select all only selects filtered files in list view', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      // filter to show only the orange file
      await files.searchInput(page).fill('orange')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()

      // click "Select all entries" checkbox via its parent label (input is absolutely positioned)
      const selectAllCheckbox = page.getByRole('checkbox', { name: 'Select all entries' })
      await expect(selectAllCheckbox).toBeVisible()
      await selectAllCheckbox.dispatchEvent('click')

      // the selected actions bar should show "1" (only the filtered file)
      const selectedActions = page.locator('.selectedActions')
      await expect(selectedActions).toBeVisible()
      await expect(selectedActions.getByText('Item selected')).toBeVisible()
    })

    test('filter persists when switching between list and grid view', async ({ page }) => {
      await selectViewMode(page, 'list')
      await toggleSearchFilter(page, true)

      await files.searchInput(page).fill('orange')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()

      // switch to grid view -- filter should persist
      await selectViewMode(page, 'grid')
      await expect(files.searchInput(page)).toBeVisible()
      await expect(files.searchInput(page)).toHaveValue('orange')
      await expect(files.gridFileByName(page, orangeFile)).toBeVisible()
      await expect(files.gridFileByName(page, appleFile)).not.toBeVisible()

      // switch back to list view -- filter should still persist
      await selectViewMode(page, 'list')
      await expect(files.searchInput(page)).toHaveValue('orange')
      await expect(page.getByTestId('file-row').filter({ hasText: orangeFile })).toBeVisible()
      await expect(page.getByTestId('file-row').filter({ hasText: appleFile })).not.toBeVisible()
    })
  })

  test.describe('Bulk pinning (bulk-file-pinning)', () => {
    const kubo = () => kuboRpcModule.create(process.env.IPFS_RPC_ADDR)

    // E2E_CASE_TOKEN (optional) prefixes the data each test creates, so a caller that
    // runs these tests side by side can tell their data apart; the random part keeps reruns apart
    const casePrefix = (process.env.E2E_CASE_TOKEN || 'bulk-pin').replace(/[^A-Za-z0-9-]/g, '-').slice(0, 24)
    const uniqueId = () => `${casePrefix}-${generateUUID().slice(0, 8)}`

    // n = AC number; pinned = indexes to pin via RPC before the page loads
    async function seedFolder (ipfs, n, count, pinned = []) {
      const id = uniqueId()
      const folder = `/bulk-pin-${id}-ac${n}`
      await ipfs.files.mkdir(folder)
      const items = []
      for (let i = 0; i < count; i++) {
        const name = `item-${i}.txt`
        const { cid } = await ipfs.add(`bulk-file-pinning ${id} AC${n} item ${i}`, { pin: false })
        await ipfs.files.cp(`/ipfs/${cid}`, `${folder}/${name}`)
        if (pinned.includes(i)) await ipfs.pin.add(cid)
        items.push({ name, cid: cid.toString() })
      }
      return { folder, items }
    }

    async function cleanUp (ipfs, folder, items) {
      for (const { cid } of items) {
        try { await ipfs.pin.rm(cid) } catch (_) { /* not pinned */ }
      }
      try { await ipfs.files.rm(folder, { recursive: true }) } catch (_) { /* already gone */ }
    }

    // full reload so the page reads fresh pins and pinning services
    async function openFolder (page, folder, mode, items) {
      await page.goto(`/#/files${folder}`)
      await page.reload()
      await selectViewMode(page, mode)
      for (const { name } of items) {
        await expect(mode === 'grid' ? files.gridFileByName(page, name) : files.fileRow(page, name)).toBeVisible()
      }
    }

    async function pinStates (ipfs, items) {
      const pins = new Set((await all(ipfs.pin.ls({ type: 'recursive' }))).map(p => p.cid.toString()))
      return items.map(({ cid }) => pins.has(cid))
    }

    const bar = (page) => page.locator('.selectedActions')
    const barAction = (page, name) => bar(page).getByRole('menuitem', { name })
    const bulkRow = (page, key) => files.dialog(page).locator(`[data-testid="bulk-pinning-service"][data-service="${key}"]`)
    const rowCheckbox = (row) => row.locator('input[type="checkbox"]')
    const singleLocalRow = (page) => files.dialog(page).getByRole('button', { name: 'Local node' })
    const apply = (page) => files.dialog(page).getByRole('button', { name: 'Apply' })

    async function selectAll (page, mode, count) {
      if (mode === 'grid') {
        await page.getByText('Select all entries').click()
      } else {
        await page.getByRole('checkbox', { name: 'Select all entries' }).dispatchEvent('click')
      }
      await expect(bar(page).getByText('Items selected')).toBeVisible()
      await expect(bar(page).getByText(String(count), { exact: true })).toBeVisible()
    }

    // minimal Pinning Service API stand-in that records every add request
    function startPinningService () {
      const pins = new Map() // cid -> PinStatus
      const adds = [] // cid of every POST /pins, in order
      const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1')
        const send = (code, body) => {
          res.writeHead(code, { 'Content-Type': 'application/json' })
          res.end(body === undefined ? '' : JSON.stringify(body))
        }
        if (req.method === 'GET' && url.pathname === '/pins') {
          const wanted = (url.searchParams.get('cid') || '').split(',').filter(Boolean)
          const results = [...pins.values()].filter(p => wanted.length === 0 || wanted.includes(p.pin.cid))
          return send(200, { count: results.length, results })
        }
        if (req.method === 'POST' && url.pathname === '/pins') {
          let raw = ''
          req.on('data', chunk => { raw += chunk })
          req.on('end', () => {
            const { cid, name } = JSON.parse(raw)
            adds.push(cid)
            const status = { requestid: `req-${adds.length}`, status: 'queued', created: new Date().toISOString(), pin: { cid, name, origins: [], meta: {} }, delegates: [] }
            pins.set(cid, status)
            send(202, status)
          })
          return
        }
        if (req.method === 'DELETE' && url.pathname.startsWith('/pins/')) {
          const requestid = url.pathname.slice('/pins/'.length)
          for (const [cid, p] of pins) {
            if (p.requestid === requestid) pins.delete(cid)
          }
          return send(202)
        }
        send(404, { error: { reason: 'NOT_FOUND' } })
      })
      return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, adds, port: server.address().port })))
    }

    test('bottom bar Set pinning is enabled for several items and opens the dialog (bulk-file-pinning AC1)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 1, 3)
      try {
        await openFolder(page, folder, 'list', items)
        await selectAll(page, 'list', 3)
        // the pin action is enabled and opens the dialog
        await expect(barAction(page, 'Set pinning')).not.toHaveClass(/disabled/)
        await barAction(page, 'Set pinning').click()
        await expect(files.dialog(page).getByText('Select where you would like to pin these items.')).toBeVisible()
        await expect(bulkRow(page, 'local')).toBeVisible()
        await expect(bulkRow(page, 'local')).toContainText('Local node')
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('bulk pin to local node pins every selected item (bulk-file-pinning AC2)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 2, 3)
      try {
        await openFolder(page, folder, 'list', items)
        await selectAll(page, 'list', 3)
        await barAction(page, 'Set pinning').click()
        await bulkRow(page, 'local').click()
        await expect(rowCheckbox(bulkRow(page, 'local'))).toBeChecked()
        await apply(page).click()
        await expect(page.getByText('Successfully pinned at Local node').first()).toBeVisible()
        // every item is pinned on the node and shows the pinned icon
        await expect.poll(() => pinStates(ipfs, items)).toEqual([true, true, true])
        for (const { name } of items) {
          await expect(files.fileRow(page, name).locator('[title="Pinned"]')).toBeVisible()
        }
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('bulk unpin in grid view when all items are pinned (bulk-file-pinning AC3)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 3, 3, [0, 1, 2])
      try {
        await openFolder(page, folder, 'grid', items)
        await selectAll(page, 'grid', 3)
        await barAction(page, 'Set pinning').click()
        // Local node starts ticked; untick and apply
        await expect(rowCheckbox(bulkRow(page, 'local'))).toBeChecked()
        await bulkRow(page, 'local').click()
        await expect(rowCheckbox(bulkRow(page, 'local'))).not.toBeChecked()
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([false, false, false])
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('mixed selection: Apply without changes changes nothing (bulk-file-pinning AC4)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 4, 3, [0])
      try {
        await openFolder(page, folder, 'list', items)
        // precondition: the first item shows as pinned
        await expect(files.fileRow(page, items[0].name).locator('[title="Pinned"]')).toBeVisible()
        await selectAll(page, 'list', 3)
        await barAction(page, 'Set pinning').click()
        // partial state: unticked with a hint
        await expect(rowCheckbox(bulkRow(page, 'local'))).not.toBeChecked()
        await expect(bulkRow(page, 'local').getByTestId('bulk-pinning-partial')).toHaveText('1 of 3 pinned')
        // record any pin change the page sends from now on
        const pinRequests = []
        page.on('request', request => {
          if (/\/api\/v0\/pin\/(add|rm)/.test(request.url())) pinRequests.push(request.url())
        })
        await apply(page).click()
        await expect(files.dialog(page)).toHaveCount(0)
        // nothing to wait for: assert no pin request is sent within a bounded time
        await expect(expect.poll(() => pinRequests.length, { timeout: 3000, intervals: [250] }).toBeGreaterThan(0)).rejects.toThrow()
        expect(await pinStates(ipfs, items)).toEqual([true, false, false])
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('mixed selection: ticking local node pins the remaining items (bulk-file-pinning AC5)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 5, 3, [0])
      const consoleMessages = []
      page.on('console', msg => consoleMessages.push(msg.text()))
      try {
        await openFolder(page, folder, 'list', items)
        await expect(files.fileRow(page, items[0].name).locator('[title="Pinned"]')).toBeVisible()
        await selectAll(page, 'list', 3)
        await barAction(page, 'Set pinning').click()
        // one click on the partial row means "pin all"
        await bulkRow(page, 'local').click()
        await expect(rowCheckbox(bulkRow(page, 'local'))).toBeChecked()
        await expect(bulkRow(page, 'local').getByTestId('bulk-pinning-partial')).toHaveCount(0)
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([true, true, true])
        // no error toast and no local pin error
        await expect(page.getByText(/Unable to set pinning/)).toHaveCount(0)
        expect(consoleMessages.filter(m => /unexpected local pin error/.test(m))).toEqual([])
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('context menu Set pinning pins only that item (bulk-file-pinning AC6)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 6, 2)
      try {
        await openFolder(page, folder, 'list', items)
        await files.contextMenuButton(page, items[0].name).click()
        await files.contextMenuItem(page, 'Set pinning').click()
        // single dialog: tick Local node and apply
        await singleLocalRow(page).click()
        await expect(rowCheckbox(singleLocalRow(page))).toBeChecked()
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([true, false])
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('list pin icon opens the dialog with the real state and unpins (bulk-file-pinning AC7)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 7, 1, [0])
      try {
        await openFolder(page, folder, 'list', items)
        await files.fileRow(page, items[0].name).locator('[title="Pinned"]').click()
        await expect(rowCheckbox(singleLocalRow(page))).toBeChecked()
        await singleLocalRow(page).click()
        await expect(rowCheckbox(singleLocalRow(page))).not.toBeChecked()
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([false])
        await expect(files.fileRow(page, items[0].name).locator('[title="Set pinning"]')).toHaveCount(1)
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('grid pin button pins a single item (bulk-file-pinning AC8)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 8, 1)
      try {
        await openFolder(page, folder, 'grid', items)
        const card = files.gridFileByName(page, items[0].name)
        await card.hover()
        await card.locator('.grid-file-pin').click()
        await expect(rowCheckbox(singleLocalRow(page))).not.toBeChecked()
        await singleLocalRow(page).click()
        await expect(rowCheckbox(singleLocalRow(page))).toBeChecked()
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([true])
        await expect(card.locator('[title="Pinned"]')).toBeVisible()
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('other bar actions keep their single/multi rules (bulk-file-pinning AC9)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 9, 2)
      try {
        await openFolder(page, folder, 'list', items)
        await selectAll(page, 'list', 2)
        // single-item actions stay dimmed for two items
        for (const name of ['Inspect', 'Rename']) {
          await expect(barAction(page, name)).toHaveClass(/disabled/)
          await expect(barAction(page, name)).toHaveAttribute('title', 'Only available for individual files')
        }
        // multi-item actions are enabled
        for (const name of ['Share link', 'Download', 'Set pinning']) {
          await expect(barAction(page, name)).not.toHaveClass(/disabled/)
        }
        // with one item left selected, Set pinning is still enabled
        await files.fileRow(page, items[1].name).locator('input[type="checkbox"]').dispatchEvent('click')
        await expect(bar(page).getByText('Item selected')).toBeVisible()
        await expect(barAction(page, 'Set pinning')).not.toHaveClass(/disabled/)
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })

    test('bulk remote pin sends one request per item and pending pins are retried after reload (bulk-file-pinning AC10)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 10, 2)
      const { server, adds, port } = await startPinningService()
      const serviceName = `bulkpin-${uniqueId()}`
      try {
        await ipfs.pin.remote.service.add(serviceName, { endpoint: new URL(`http://127.0.0.1:${port}`), key: 'bulk-file-pinning' })
        const addCounts = () => items.map(i => adds.filter(c => c === i.cid).length)

        await openFolder(page, folder, 'list', items)
        await selectAll(page, 'list', 2)
        await barAction(page, 'Set pinning').click()
        await bulkRow(page, serviceName).click()
        await expect(rowCheckbox(bulkRow(page, serviceName))).toBeChecked()
        await apply(page).click()
        // one add request per item, and both rows show the pending icon
        await expect.poll(addCounts).toEqual([1, 1])
        for (const { name } of items) {
          await expect(files.fileRow(page, name).locator('[title="Pinning remotely"]')).toBeVisible()
        }
        // wait until the pending pins are saved in the bundle cache
        await expect.poll(async () => {
          const state = JSON.stringify(await page.context().storageState({ indexedDB: true }))
          return items.every(({ cid }) => state.includes(`${serviceName}:${cid}`))
        }).toBe(true)
        // reload: the startup retry sends the pending pins again
        await page.reload()
        await expect.poll(addCounts, { timeout: 20000 }).toEqual([2, 2])
      } finally {
        await cleanUp(ipfs, folder, items)
        try { await ipfs.pin.remote.service.rm(serviceName) } catch (_) { /* not registered */ }
        server.closeAllConnections()
        await new Promise(resolve => server.close(resolve))
      }
    })

    test('partly used service cycles keep → pin → unpin → keep (bulk-file-pinning AC11)', async ({ page }) => {
      test.slow()
      const ipfs = kubo()
      const { folder, items } = await seedFolder(ipfs, 11, 3, [0])
      try {
        await openFolder(page, folder, 'list', items)
        await expect(files.fileRow(page, items[0].name).locator('[title="Pinned"]')).toBeVisible()
        await selectAll(page, 'list', 3)
        await barAction(page, 'Set pinning').click()
        const row = bulkRow(page, 'local')
        const hint = row.getByTestId('bulk-pinning-partial')
        // leave as is
        await expect(rowCheckbox(row)).not.toBeChecked()
        await expect(hint).toHaveText('1 of 3 pinned')
        // click 1: pin all
        await row.click()
        await expect(rowCheckbox(row)).toBeChecked()
        await expect(hint).toHaveCount(0)
        // click 2: unpin all
        await row.click()
        await expect(rowCheckbox(row)).not.toBeChecked()
        await expect(hint).toHaveCount(0)
        // click 3: back to leave as is
        await row.click()
        await expect(rowCheckbox(row)).not.toBeChecked()
        await expect(hint).toHaveText('1 of 3 pinned')
        // two more clicks: unpin all, then apply
        await row.click()
        await row.click()
        await expect(rowCheckbox(row)).not.toBeChecked()
        await expect(hint).toHaveCount(0)
        await apply(page).click()
        await expect.poll(() => pinStates(ipfs, items)).toEqual([false, false, false])
      } finally {
        await cleanUp(ipfs, folder, items)
      }
    })
  })
})
