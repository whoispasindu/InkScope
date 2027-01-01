import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import checkLicences from '../../build/checkLicences.js'

const packager = { appInfo: { productFilename: 'InkScope' } }
let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-licences-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

function writeLicences(resources, names) {
  for (const name of names) {
    const file = path.join(folder, resources, 'licences', name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, 'Free to use')
  }
}
const all = ['InkScope.txt', 'screens.md', 'engine/Python.txt', 'fonts/inter-LICENSE.txt', 'fonts/roboto-mono-LICENSE.txt', 'latex/Tectonic.txt', 'latex/LaTeX files.txt', 'electron/LICENSE', 'electron/LICENSES.chromium.html']

test('an app with all licences can be packed, also on a Mac', () => {
  writeLicences('resources', all)
  checkLicences({ appOutDir: folder, electronPlatformName: 'win32', packager })
  writeLicences('InkScope.app/Contents/Resources', all)
  checkLicences({ appOutDir: folder, electronPlatformName: 'darwin', packager })
})

test('packing stops and names the licence that is missing', () => {
  writeLicences('resources', all.filter((name) => !name.startsWith('electron')))
  assert.throws(() => checkLicences({ appOutDir: folder, electronPlatformName: 'linux', packager }), /electron\/LICENSE, electron\/LICENSES\.chromium\.html/)
})
