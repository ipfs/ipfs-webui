import { test, expect } from './setup/coverage.js'
import { fixtureData } from './fixtures/index.js'
import { files, explore, nav, dismissImportNotification } from './setup/locators.js'
import { selectViewMode, toggleSearchFilter } from '../helpers/grid'
import all from 'it-all'
import filesize from 'filesize'
import * as kuboRpcModule from 'kubo-rpc-client'
import { seedCidV0File } from '../helpers/cid.js'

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
    // CIDs are shown as base32 CIDv1 by default ("Show CIDs as CIDv1" setting)
    await expect(page.getByText(result1.cid.toV1().toString()).first()).toBeVisible()
    await expect(page.getByText(result2.cid.toV1().toString()).first()).toBeVisible()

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
  test.describe('Show CIDs as CIDv1', () => {
    // The list is virtualized, so filter by the seeded name to keep its row
    // rendered however many files other tests have added to the root folder.
    const showSeedRow = async (page, seed) => {
      await selectViewMode(page, 'list')
      await dismissImportNotification(page)
      await toggleSearchFilter(page, true)
      await files.searchInput(page).fill(seed.name)
      const row = page.getByTestId('file-row').filter({ hasText: seed.name })
      await expect(row).toBeVisible({ timeout: 30000 })
      return row
    }

    const openContextMenuItem = async (page, seed, item) => {
      await files.contextMenuButton(page, seed.name).click()
      await files.contextMenuItem(page, item).click()
    }

    test('list shows a CIDv0 file as base32 CIDv1 by default (show-cids-as-v AC1)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-list')
      try {
        await page.reload()
        const row = await showSeedRow(page, seed)
        await expect(row.locator('div.monospace')).toHaveText(seed.v1)
        // textContent includes the hidden tooltip text, so this covers it too
        await expect(row).not.toContainText(seed.v0)
        await row.locator('div.monospace').hover()
        await expect(row.getByText(seed.v1, { exact: true }).first()).toBeVisible()
      } finally {
        await seed.cleanup()
      }
    })

    test('Copy CID copies the base32 CIDv1 (show-cids-as-v AC3)', async ({ page, context }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-copy')
      try {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await page.reload()
        await showSeedRow(page, seed)
        await openContextMenuItem(page, seed, 'Copy CID')
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(seed.v1)
      } finally {
        await seed.cleanup()
      }
    })

    test('Inspect opens Explore at the CIDv1 address (show-cids-as-v AC4)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-inspect')
      try {
        await page.reload()
        await showSeedRow(page, seed)
        await openContextMenuItem(page, seed, 'Inspect')
        await page.waitForURL(`/#/explore/${seed.v1}`)
        await expect(page).not.toHaveURL(new RegExp(seed.v0))
        await expect(page.locator(`.joyride-explorer-cid [title="${seed.v1}"]`)).toBeVisible({ timeout: 30000 })
      } finally {
        await seed.cleanup()
      }
    })

    test('Settings checkbox is on by default and turning it off restores the original CID (show-cids-as-v AC5)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-setting')
      try {
        await page.goto('/#/settings')
        const box = page.getByRole('checkbox', { name: 'Show CIDs as CIDv1 (base32)' })
        await expect(box).toBeChecked()
        // the input is absolutely positioned under its label, so click it directly
        await box.dispatchEvent('click')
        await expect(box).not.toBeChecked()

        await page.goto('/#/files')
        let row = await showSeedRow(page, seed)
        await expect(row.locator('div.monospace')).toHaveText(seed.v0)

        await page.reload()
        row = await showSeedRow(page, seed)
        await expect(row.locator('div.monospace')).toHaveText(seed.v0)

        await page.goto('/#/settings')
        await expect(box).not.toBeChecked()
      } finally {
        await seed.cleanup()
      }
    })

    test('a locally pinned CIDv0 file still shows as pinned in the list (show-cids-as-v AC6)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-pinned')
      try {
        await ipfs.pin.add(seed.cid)
        await page.reload()
        const row = await showSeedRow(page, seed)
        await expect(row.getByTitle('Pinned', { exact: true })).toBeVisible()
        await expect(row.locator('div.monospace')).toHaveText(seed.v1)
      } finally {
        await seed.cleanup()
      }
    })

    test('search matches the displayed CIDv1 and the original CID (show-cids-as-v AC7)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const a = await seedCidV0File(ipfs, 'cidv1-search-a')
      const b = await seedCidV0File(ipfs, 'cidv1-search-b')
      try {
        await page.reload()
        await selectViewMode(page, 'list')
        await dismissImportNotification(page)
        await toggleSearchFilter(page, true)
        const rowA = page.getByTestId('file-row').filter({ hasText: a.name })
        const rowB = page.getByTestId('file-row').filter({ hasText: b.name })

        await files.searchInput(page).fill(a.v1.slice(-10))
        await expect(rowA).toBeVisible({ timeout: 30000 })
        await expect(rowB).not.toBeVisible()

        await files.searchInput(page).fill(a.v0.slice(-10))
        await expect(rowA).toBeVisible()
        await expect(rowB).not.toBeVisible()
      } finally {
        await a.cleanup()
        await b.cleanup()
      }
    })

    test('path share link uses the CIDv1 (show-cids-as-v AC8)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-share')
      const localGateway = `http://127.0.0.1:${process.env.IPFS_GATEWAY_PORT}`
      try {
        // read on init, so set them and reload for the gateway bundle to pick them up
        await page.evaluate((gateway) => {
          window.localStorage.setItem('ipfsShareLinkType', 'local-path')
          window.localStorage.setItem('ipfsLocalGateway', gateway)
        }, localGateway)
        await page.reload()
        await showSeedRow(page, seed)
        await openContextMenuItem(page, seed, 'Share link')
        await expect(page.locator('div[role="dialog"] input[readonly]'))
          .toHaveValue(`${localGateway}/ipfs/${seed.v1}?filename=${seed.name}`)
      } finally {
        await seed.cleanup()
      }
    })

    test('a remotely pinned CIDv0 file still shows Pinned remotely (show-cids-as-v AC9)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-remote')
      const service = `e2e-fake-${seed.name}`
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS'
      }
      // No real pinning service is available, so fake one service that reports
      // the node's own Qm… CID as pinned; the RPC API is on another origin.
      const fulfill = (route, body) => route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: cors })
        : route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body })
      try {
        await page.route('**/api/v0/pin/remote/service/ls**', route => fulfill(route,
          JSON.stringify({ RemoteServices: [{ Service: service, ApiEndpoint: 'https://pinning.example.invalid/psa' }] })))
        await page.route('**/api/v0/pin/remote/ls**', route => fulfill(route,
          JSON.stringify({ Cid: seed.v0, Name: seed.name, Status: 'pinned' }) + '\n'))
        await page.reload()
        const row = await showSeedRow(page, seed)
        // remote pin status is fetched when sorting by pin status
        // (the automatic check on load is disabled in FilesPage)
        await page.getByRole('button', { name: 'Sort items by Pin Status' }).click()
        await expect(row.getByTitle('Pinned remotely')).toBeVisible({ timeout: 30000 })
        await expect(row.locator('div.monospace')).toHaveText(seed.v1)
      } finally {
        await page.unrouteAll({ behavior: 'ignoreErrors' })
        await seed.cleanup()
      }
    })

    test('unpinning from the Files screen removes the node pin (show-cids-as-v AC10)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-unpin')
      try {
        await ipfs.pin.add(seed.cid)
        await page.reload()
        const row = await showSeedRow(page, seed)
        const pinnedIcon = row.getByTitle('Pinned', { exact: true })
        await expect(pinnedIcon).toBeVisible()
        // `has` is resolved inside each button, so it must not be scoped to the row
        await row.locator('button').filter({ has: page.getByTitle('Pinned', { exact: true }) }).click()
        await page.getByRole('button', { name: 'Local node' }).click()
        await page.getByRole('button', { name: 'Apply' }).click()
        await expect(pinnedIcon).toHaveCount(0)
        await expect.poll(async () => (await all(ipfs.pin.ls({ type: 'recursive' })))
          .some(p => p.cid.toString() === seed.v0)).toBe(false)
        await expect(row.locator('div.monospace')).toHaveText(seed.v1)
      } finally {
        await seed.cleanup()
      }
    })

    test('Publish to IPNS dialog shows the CIDv1 (show-cids-as-v AC12)', async ({ page }) => {
      const ipfs = kuboRpcModule.create(process.env.IPFS_RPC_ADDR)
      const seed = await seedCidV0File(ipfs, 'cidv1-publish')
      try {
        await page.reload()
        await showSeedRow(page, seed)
        await openContextMenuItem(page, seed, 'Publish to IPNS')
        const dialog = page.locator('div[role="dialog"]')
        await expect(dialog.locator('.monospace').first()).toHaveText(seed.v1)
        await expect(dialog).not.toContainText(seed.v0)
        await page.keyboard.press('Escape')
      } finally {
        await seed.cleanup()
      }
    })
  })
})
