import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { AppSettings } from '../../electron/appSettings.js'
import { ChosenFiles } from '../../electron/chosenFiles.js'
import { Projects } from '../../electron/projects.js'

let folder
beforeEach(() => (folder = mkdtempSync(path.join(tmpdir(), 'inkscope-unit-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

test('a chosen file gets an ID, and its path stays hidden', async () => {
  const file = path.join(folder, 'a.csv')
  writeFileSync(file, '1,2')
  const files = new ChosenFiles()
  const [added] = await files.add([file, folder, 'a.csv', path.join(folder, 'missing.csv'), 7])
  assert.deepEqual({ ...added, id: '' }, { id: '', name: 'a.csv', size: 3 })
  assert.equal(files.path(added.id), file)
  assert.equal((await files.add([file]))[0].id, added.id)
  assert.throws(() => files.path('other'), /Choose this file again/)
})

test('settings come back after a restart', () => {
  const settings = new AppSettings(folder)
  assert.equal(settings.appearance, 'system')
  settings.appearance = 'dark'
  settings.remember({ name: 'One', folder: 'C:/one', tables: 1 })
  settings.remember({ name: 'Two', folder: 'C:/two', tables: 2 })
  settings.remember({ name: 'One', folder: 'C:/one', tables: 3 })
  const again = new AppSettings(folder)
  assert.equal(again.appearance, 'dark')
  assert.deepEqual(again.recent.map((item) => [item.name, item.tables]), [['One', 3], ['Two', 2]])
  assert.throws(() => (again.appearance = 'pink'))
})

test('damaged settings do not stop the app', () => {
  const file = path.join(folder, 'settings.json')
  writeFileSync(file, '{"appearance":')
  assert.equal(new AppSettings(folder).appearance, 'system')
  writeFileSync(file, JSON.stringify({ appearance: 'pink', recent: [{ id: 1 }, null, 'x'] }))
  assert.equal(new AppSettings(folder).appearance, 'system')
  assert.deepEqual(new AppSettings(folder).recent, [])
})

/** An engine that only makes the folder and remembers what it was asked. */
function makeProjects() {
  const asked = []
  const ask = async (operation, values) => {
    asked.push([operation, values])
    const place = values.folder ?? path.join(values.parent, values.name)
    mkdirSync(place, { recursive: true })
    writeFileSync(path.join(place, 'project.json'), '{}')
    return { name: path.basename(place), folder: place, tables: [] }
  }
  const settings = new AppSettings(folder)
  return { asked, settings, projects: new Projects({ ask, settings, examplesFolder: folder, defaultParent: path.join(folder, 'InkScope') }) }
}

test('a new project gets a free name and joins the recent list', async () => {
  const { projects } = makeProjects()
  await projects.create('Rubber', 0)
  assert.equal(projects.freeName('Rubber'), 'Rubber 2')
  assert.equal(projects.current.name, 'Rubber')
  assert.deepEqual(projects.list().map((item) => [item.name, item.found]), [['Rubber', true]])
  await assert.rejects(projects.create('Other', 5), /Choose the folder again/)
  await assert.rejects(projects.create({ name: 'x' }, 0), /Type a name/)
})

test('a default folder that cannot be made gives a clear message', async () => {
  const { projects, asked } = makeProjects()
  writeFileSync(path.join(folder, 'InkScope'), 'a file in the way')
  await assert.rejects(projects.create('Rubber', 0), /does not let InkScope make the folder/)
  assert.deepEqual(asked, [])
})

test('removing a project from the list keeps its folder and can be undone', async () => {
  const { projects } = makeProjects()
  const { folder: place } = await projects.create('Rubber', 0)
  projects.forget(projects.list()[0].id)
  assert.deepEqual(projects.list(), [])
  assert.ok(existsSync(place))
  projects.bringBack()
  assert.equal(projects.list().length, 1)
})

test('only projects from the list and known examples open by ID', async () => {
  const { projects, asked } = makeProjects()
  assert.throws(() => projects.openRecent('C:/secret'), /not in the list/)
  await assert.rejects(projects.openExample('toString'), /does not exist/)
  assert.deepEqual(asked, [])
})

test('the settings file holds no data of a project', async () => {
  const { projects } = makeProjects()
  await projects.create('Rubber', 0)
  const saved = JSON.parse(readFileSync(path.join(folder, 'settings.json'), 'utf8'))
  assert.deepEqual(Object.keys(saved.recent[0]).sort(), ['folder', 'id', 'name', 'opened', 'tables'])
})
