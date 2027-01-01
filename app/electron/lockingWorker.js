import { Decrypter, Encrypter } from 'age-encryption'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, stat } from 'node:fs/promises'
import { pipeline as join, Readable, Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parentPort, workerData } from 'node:worker_threads'

// Locks a file with a password, or opens a locked one. This runs in its own thread, because it keeps the processor busy.
// The format is age (https://age-encryption.org/v1). InkScope has no encryption of its own.

const START = 'age-encryption.org/v1\n'
const TELL_EVERY = 100 // Milliseconds

/** A mistake that the user can understand. `lockedCopies.js` has the words for it. */
const refuse = (reason) => Object.assign(new Error(reason), { reason })

/** Passes everything on, tells how far it is, and makes a fingerprint. */
function watch(step, size) {
  const hash = createHash('sha256')
  let done = 0
  let told = 0
  const stream = new Transform({
    transform(piece, _encoding, next) {
      hash.update(piece)
      done += piece.length
      if (Date.now() - told > TELL_EVERY) {
        told = Date.now()
        parentPort.postMessage({ step, done: size ? Math.min(1, done / size) : 0 })
      }
      next(null, piece)
    },
  })
  return { stream, fingerprint: () => hash.digest('hex') }
}

/** One letter can be written in two ways in Unicode. Mac and Windows do not choose the same one. */
const plain = (password) => password.normalize('NFC')

async function lock({ source, target, password }) {
  const { size } = await stat(source)
  const before = watch('lock', size)
  const encrypter = new Encrypter()
  encrypter.setPassphrase(plain(password))
  const locked = await encrypter.encrypt(Readable.toWeb(join(createReadStream(source), before.stream, () => {})))
  await pipeline(Readable.fromWeb(locked), createWriteStream(target, { flags: 'wx', flush: true }))

  // The new file must open again, and every byte must be the same.
  const after = watch('check', size)
  await pipeline(await unlocked(target, password), after.stream, new Writable({ write: (_piece, _encoding, next) => next() }))
  if (after.fingerprint() !== before.fingerprint()) throw refuse('not the same')
  return { size: (await stat(target)).size }
}

async function unlock({ source, target, password }) {
  const { size } = await stat(source)
  const { stream } = watch('open', size)
  const content = await unlocked(source, password)
  await pipeline(content, stream, createWriteStream(target, { flags: 'wx' }))
  return {}
}

/** The content of a locked file. A part is passed on only after it was checked, so a damaged file stops in the middle with an error. */
async function unlocked(file, password) {
  await refuseOtherFiles(file)
  const decrypter = new Decrypter()
  decrypter.addPassphrase(plain(password))
  // Asked only after the password did not work.
  decrypter.addIdentity({
    unwrapFileKey: (ways) => {
      throw refuse(ways.some((way) => way.args[0] === 'scrypt') ? 'password' : 'other file')
    },
  })
  const source = createReadStream(file)
  try {
    return Readable.fromWeb(await decrypter.decrypt(Readable.toWeb(source)))
  } catch (error) {
    source.destroy()
    throw error
  }
}

async function refuseOtherFiles(file) {
  const handle = await open(file)
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(START.length), 0, START.length, 0)
    if (buffer.toString('latin1', 0, bytesRead) !== START) throw refuse('other file')
  } finally {
    await handle.close()
  }
}

/** The system gives its own mistakes a code, such as ENOSPC. Every other one comes from a file that is not complete or was changed. */
const reasonOf = (error) => error.reason ?? (typeof error.code === 'string' && /^E[A-Z]+$/.test(error.code) ? error.code : 'damaged')

const jobs = { lock, unlock }
try {
  parentPort.postMessage({ answer: await jobs[workerData.job](workerData) })
} catch (error) {
  parentPort.postMessage({ reason: reasonOf(error) })
}
