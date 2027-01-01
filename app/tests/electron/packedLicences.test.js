import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import afterPack from '../../build/afterPack.js'
import { packageLicences } from '../../build/packageLicences.js'

const packager = { appInfo: { productFilename: 'InkScope' } }
let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-licences-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

function write(name, text = 'Free to use') {
  const file = path.join(folder, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const writeLicences = (resources, names) => names.forEach((name) => write(`${resources}/licences/${name}`))
const all = ['InkScope.txt', 'screens.md', 'engine/Python.txt', 'fonts/inter-LICENSE.txt', 'fonts/roboto-mono-LICENSE.txt', 'latex/Tectonic.txt', 'latex/LaTeX files.txt', 'electron/LICENSE', 'electron/LICENSES.chromium.html']

test('an app with all licences can be packed, also on a Mac', () => {
  for (const [system, resources] of [['win32', 'resources'], ['darwin', 'InkScope.app/Contents/Resources']]) {
    writeLicences(resources, all)
    afterPack({ appOutDir: folder, electronPlatformName: system, packager })
    for (const name of ['age-encryption', '@noble ciphers']) assert.ok(existsSync(path.join(folder, resources, 'licences/packages', `${name}.txt`)), name)
  }
})

test('packing stops and names the licence that is missing', () => {
  writeLicences('resources', all.filter((name) => !name.startsWith('electron')))
  assert.throws(() => afterPack({ appOutDir: folder, electronPlatformName: 'linux', packager }), /electron\/LICENSE, electron\/LICENSES\.chromium\.html/)
})

test('a package inside a package counts too, and one without a licence stops the builder', () => {
  const needs = (...names) => JSON.stringify({ dependencies: Object.fromEntries(names.map((name) => [name, '1'])) })
  write('package.json', needs('one'))
  write('node_modules/one/package.json', needs('@a/two', 'three'))
  write('node_modules/one/LICENSE')
  write('node_modules/one/node_modules/@a/two/package.json', needs('one'))
  write('node_modules/one/node_modules/@a/two/licence.md')
  write('node_modules/three/package.json', '{}')
  assert.throws(() => packageLicences(folder), /three has no licence/)
  write('node_modules/three/COPYING')
  assert.deepEqual(Object.keys(packageLicences(folder)), ['one', '@a/two', 'three'])
})
