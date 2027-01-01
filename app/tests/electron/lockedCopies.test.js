import assert from 'node:assert/strict'
import { Decrypter, Encrypter, generateIdentity, identityToRecipient } from 'age-encryption'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, test } from 'node:test'
import { ChosenFiles } from '../../electron/chosenFiles.js'
import { folderName, LockedCopies } from '../../electron/lockedCopies.js'
import { Projects } from '../../electron/projects.js'

const PASSWORD = 'blue river seven'
const CONTENT = randomBytes(300_000) // More than four of the parts that age checks one by one

/** An own folder for each test, so several can run at the same time. */
function makeRoom(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'inkscope-locked-'))
  for (const name of ['out', 'projects']) mkdirSync(path.join(folder, name))
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
  const leftovers = () => readdirSync(folder, { recursive: true }).filter((name) => /\.part$|staging|copy\.zip/.test(name))
  return { folder, target: path.join(folder, 'out', 'Strength.locked.age'), leftovers }
}

/** An engine that packs the same bytes every time, and keeps what it has to unpack. */
function makeCopies(folder, content = CONTENT) {
  const asked = []
  const unpacked = []
  const ask = async (operation, values) => {
    asked.push([operation, values])
    if (operation === 'pack_project') {
      const staging = mkdtempSync(path.join(folder, 'staging-'))
      writeFileSync(path.join(staging, 'copy.zip'), content)
      return { path: path.join(staging, 'copy.zip') }
    }
    if (operation === 'unpack_project') {
      unpacked.push(readFileSync(values.path))
      return { folder: path.join(values.parent, values.name) }
    }
    return { id: 'aaaaaaaaaaaa', name: 'Strength', folder: values.folder, tables: [] }
  }
  const files = new ChosenFiles()
  const projects = new Projects({ ask, settings: { remember() {} }, examplesFolder: '', defaultParent: path.join(folder, 'projects') })
  return { asked, unpacked, files, projects, copies: new LockedCopies({ ask, files, projects, papers: { folder: 'C:\\paper' } }) }
}

const made = async ({ folder, target }) => {
  const all = makeCopies(folder)
  await all.projects.openFolder(folder)
  const answer = await all.copies.make({ way: 'all', password: PASSWORD }, async () => target)
  return { ...all, answer }
}
const openIt = async ({ copies }, file, password = PASSWORD, more = {}) => copies.open({ file: (await copies.look(file)).id, password, parent: 0 }, more)

describe('locked copies', { concurrency: 4 }, () => {
  test('a locked copy opens with its password, in InkScope and in other age programs', async (t) => {
    const room = makeRoom(t)
    const { folder, target, leftovers } = room
    const all = await made(room)
    assert.deepEqual({ name: all.answer.name, folder: all.answer.folder }, { name: 'Strength.locked.age', folder: path.dirname(target) })
    const locked = readFileSync(target)
    assert.equal(all.answer.size, locked.length)
    assert.ok(locked.subarray(0, 60).toString('latin1').startsWith('age-encryption.org/v1\n-> scrypt '))
    const other = new Decrypter()
    other.addPassphrase(PASSWORD)
    assert.ok(Buffer.from(await other.decrypt(locked)).equals(CONTENT))
    const project = await openIt(all, target)
    assert.ok(all.unpacked[0].equals(CONTENT))
    assert.equal(project.folder, path.join(folder, 'projects', 'Strength'))
    assert.deepEqual(leftovers(), [])
  })

  test('the paper outside the project goes in, and only the two known ways are allowed', async (t) => {
    const room = makeRoom(t)
    const { target } = room
    const { asked, copies } = await made(room)
    assert.deepEqual(asked.find(([operation]) => operation === 'pack_project')[1], { share: false, folder: 'C:\\paper' })
    for (const values of [{ way: 'some', password: PASSWORD }, { way: 'all', password: 'short' }, { way: 'all', password: 'x'.repeat(201) }, { way: 'all', password: 7 }, { way: 'all', password: PASSWORD, target: 'C:\\x' }]) {
      await assert.rejects(() => copies.make(values, async () => target), (error) => !error.message.includes('short') && /needs|not allowed/.test(error.message))
    }
  })

  test('a wrong password opens nothing and leaves nothing', async (t) => {
    const room = makeRoom(t)
    const { folder, target, leftovers } = room
    const all = await made(room)
    for (const wrong of ['Blue river seven', `${PASSWORD} `, 'x']) await assert.rejects(() => openIt(all, target, wrong), (error) => error.reason === 'password')
    assert.deepEqual([all.unpacked, leftovers(), readdirSync(path.join(folder, 'projects'))], [[], [], []])
  })

  test('one changed byte anywhere, a missing end or more at the end opens nothing', async (t) => {
    const room = makeRoom(t)
    const { folder, target, leftovers } = room
    const all = await made(room)
    const good = readFileSync(target)
    const bad = path.join(folder, 'bad.locked.age')
    const header = good.indexOf('\n---') + 1
    const changed = (at) => Buffer.from(good.map((byte, place) => (place === at ? byte ^ 1 : byte)))
    const cases = [changed(header + 10), changed(header + 60), changed(header + 300), changed(good.length - 1), changed(200_000), good.subarray(0, -1), good.subarray(0, -70_000), good.subarray(0, header + 70), Buffer.concat([good, Buffer.from('x')]), good.subarray(0, 30)]
    for (const data of cases) {
      writeFileSync(bad, data)
      await assert.rejects(() => openIt(all, bad), (error) => error.reason === 'damaged')
    }
    // Nobody can say which one it is if the place with the password itself is damaged.
    writeFileSync(bad, changed(header - 10))
    await assert.rejects(() => openIt(all, bad), (error) => ['password', 'damaged'].includes(error.reason))
    assert.deepEqual([all.unpacked, leftovers()], [[], []])
  })

  test('other files are refused with their own words', async (t) => {
    const { folder } = makeRoom(t)
    const all = makeCopies(folder)
    const other = path.join(folder, 'other.age')
    const byKey = new Encrypter()
    byKey.addRecipient(await identityToRecipient(await generateIdentity()))
    for (const data of ['', 'PK\x03\x04', 'age-encryption.org/v2\n-> x\n', await byKey.encrypt('hello')]) {
      writeFileSync(other, data)
      await assert.rejects(() => openIt(all, other), (error) => error.reason === 'other file' && /not a locked copy/.test(error.message))
    }
  })

  test('a password with letters from any language works, in both ways to write them', async (t) => {
    const { folder, target } = makeRoom(t)
    const all = makeCopies(folder)
    await all.projects.openFolder(folder)
    await all.copies.make({ way: 'share', password: 'caf\u00e9 \u0db8\u0dbd sieben 😀' }, async () => target)
    await openIt(all, target, 'cafe\u0301 \u0db8\u0dbd sieben 😀')
    assert.equal(all.unpacked.length, 1)
  })

  test('stopping leaves no half file, and an old copy stays as it was', async (t) => {
    const { folder, target, leftovers } = makeRoom(t)
    const all = makeCopies(folder, randomBytes(20_000_000))
    await all.projects.openFolder(folder)
    writeFileSync(target, 'the old copy')
    for (const step of ['lock', 'check']) {
      const stop = new AbortController()
      const onProgress = (state) => state.step === step && stop.abort()
      await assert.rejects(() => all.copies.make({ way: 'all', password: PASSWORD }, async () => target, { signal: stop.signal, onProgress }), (error) => error.cancelled === true)
      assert.deepEqual([leftovers(), readFileSync(target, 'utf8')], [[], 'the old copy'])
    }
    await all.copies.make({ way: 'all', password: PASSWORD }, async () => target)
    const stop = new AbortController()
    await assert.rejects(() => openIt(all, target, PASSWORD, { signal: stop.signal, onProgress: () => stop.abort() }), (error) => error.cancelled === true)
    assert.deepEqual([all.unpacked, leftovers()], [[], []])
  })

  test('no name chosen, and a name without its end', async (t) => {
    const { folder, leftovers } = makeRoom(t)
    const { copies, projects } = makeCopies(folder)
    await projects.openFolder(folder)
    assert.equal(await copies.make({ way: 'all', password: PASSWORD }, async () => null), null)
    const answer = await copies.make({ way: 'all', password: PASSWORD }, async () => path.join(folder, 'out', 'Mine'))
    assert.equal(answer.name, 'Mine.locked.age')
    await assert.rejects(() => copies.make({ way: 'all', password: PASSWORD }, async () => path.join(folder, 'out', 'Mine')), /already a file/)
    await assert.rejects(() => copies.make({ way: 'all', password: PASSWORD }, async () => path.join(folder, 'gone', 'Mine')), /not there any more/)
    assert.deepEqual(leftovers(), [])
  })

  test('the folder gets a safe and free name', async (t) => {
    const room = makeRoom(t)
    const { folder, target } = room
    const names = { 'Strength.locked.age': 'Strength', 'Strength.locked (1).age': 'Strength', 'a.age': 'a', 'con.locked.age': 'Project', '.locked.age': 'Project', 'v1. .age': 'v1', 'පර්යේෂණ.locked.age': 'පර්යේෂණ' }
    for (const [file, name] of Object.entries(names)) assert.equal(folderName(file), name)
    mkdirSync(path.join(folder, 'projects', 'Strength'))
    const all = await made(room)
    assert.equal(all.copies.placeFor((await all.copies.look(target)).id, 0), path.join(folder, 'projects', 'Strength 2'))
  })
})
