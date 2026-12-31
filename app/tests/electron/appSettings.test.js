import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { AppSettings } from '../../electron/appSettings.js'

const style = (name, extra = {}) => ({ name, font: 'Arial', size: 9, letters: '(a)', colors: 'safe', ...extra })

let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-settings-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

test('styles are saved, trimmed, validated, and come back after a restart', () => {
  const settings = new AppSettings(folder)
  assert.deepEqual(settings.styles, [])

  const list = settings.saveStyle(style('  Paper  '))
  assert.deepEqual(list, [style('Paper')])
  assert.deepEqual(new AppSettings(folder).styles, [style('Paper')])

  assert.throws(() => settings.saveStyle(style('   ')), /Type a name/)
  assert.throws(() => settings.saveStyle(style('Bad', { font: 'Courier' })), /not allowed/)
  assert.throws(() => settings.saveStyle(style('Bad', { size: 40 })), /not allowed/)
})

test('saving a style with the same name is refused rather than replacing the existing one', () => {
  const settings = new AppSettings(folder)
  settings.saveStyle(style('Paper'))
  assert.throws(() => settings.saveStyle(style('Paper', { font: 'Times New Roman', size: 12 })), /already have a style with this name/)
  assert.throws(() => settings.saveStyle(style(' Paper ', { colors: 'bw' })), /already have a style with this name/)
  assert.deepEqual(settings.styles, [style('Paper')])
})

test('styles are removed and the change persists', () => {
  const settings = new AppSettings(folder)
  settings.saveStyle(style('One'))
  settings.saveStyle(style('Two'))

  assert.deepEqual(settings.removeStyle('One'), [style('Two')])
  assert.deepEqual(settings.removeStyle('Missing'), [style('Two')])
  assert.deepEqual(new AppSettings(folder).styles, [style('Two')])
})

test('at most 50 styles can be kept', () => {
  const settings = new AppSettings(folder)
  for (let i = 1; i <= 50; i++) settings.saveStyle(style(`Style ${i}`))
  assert.equal(settings.styles.length, 50)
  assert.throws(() => settings.saveStyle(style('Style 51')), /at most 50 styles/)

  settings.removeStyle('Style 1')
  settings.saveStyle(style('Style 51'))
  assert.equal(settings.styles.length, 50)
  assert.equal(new AppSettings(folder).styles.length, 50)
})

test('damaged settings files do not stop the app', () => {
  const file = path.join(folder, 'settings.json')

  writeFileSync(file, '{"styles":')
  assert.deepEqual(new AppSettings(folder).styles, [])

  writeFileSync(file, 'null')
  assert.deepEqual(new AppSettings(folder).styles, [])

  writeFileSync(file, JSON.stringify({ styles: 'not an array' }))
  assert.deepEqual(new AppSettings(folder).styles, [])

  writeFileSync(
    file,
    JSON.stringify({
      styles: [style('Valid'), style('Wrong size', { size: 100 }), style('Wrong font', { font: 'Comic Sans' }), null, 'x'],
    }),
  )
  assert.deepEqual(new AppSettings(folder).styles, [style('Valid')])

  writeFileSync(file, JSON.stringify({ styles: Array.from({ length: 55 }, (_, i) => style(`S${i}`)) }))
  assert.equal(new AppSettings(folder).styles.length, 50)
})
