import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EngineProblem } from '../../src/shared/engine.ts'
import { PaperPdf } from '../../src/shared/manuscript/paperPdf.ts'
import { PaperTexts } from '../../src/shared/manuscript/paperTexts.ts'

/** Files on a pretended disk, with the same rules as `engine/inkscope/paper_source.py` */
function disk(files) {
  const mark = (name) => `mark of ${files[name]}`
  const kept = []
  const asked = []
  const ask = async (operation, { known, file, text, mark: read }) => {
    asked.push(operation)
    await new Promise((resolve) => setImmediate(resolve))
    if (operation === 'paper_source') return { main: 'main.tex', files: Object.keys(files).map((name) => ({ name, mark: mark(name), text: known[name] === mark(name) ? null : files[name], locked: name.startsWith('generated/'), used: true })) }
    if (operation === 'keep_paper_text') return { copy: `paper/kept/${kept.push(text)}` }
    if (operation === 'add_paper_text') return Object.assign({ name: file }, void (files[file] = ''))
    if (text.includes('☃')) throw new Error('This file has no ☃.')
    if (file in files && mark(file) !== read) return { saved: false, mark: mark(file), text: files[file], changed: '2027-01-01T10:41:00+00:00' }
    files[file] = text
    return { saved: true, mark: mark(file) }
  }
  return { files, kept, asked, ask }
}
const open = async (files) => {
  const paper = disk(files)
  const texts = new PaperTexts(paper.ask, 5)
  await texts.read()
  return { ...paper, texts, file: (name) => texts.now().files.find((one) => one.name === name) }
}

test('what the user types is saved after a short rest', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a' })
  texts.type('main.tex', 'ab')
  assert.equal(file('main.tex').waits, true)
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.deepEqual([files['main.tex'], file('main.tex').waits], ['ab', false])
})

test('typing while the file is saved is not lost', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a' })
  texts.type('main.tex', 'ab')
  const saving = texts.save()
  await new Promise((resolve) => queueMicrotask(resolve))
  texts.type('main.tex', 'abc')
  await saving
  assert.equal(await texts.save(), true)
  assert.deepEqual([files['main.tex'], file('main.tex').text, file('main.tex').waits], ['abc', 'abc', false])
})

test('a change of another program is shown by itself', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a', 'b.tex': 'b' })
  assert.equal(await texts.read(), false)
  files['main.tex'] = 'new'
  delete files['b.tex']
  assert.equal(await texts.read(), true)
  assert.deepEqual([file('main.tex').text, file('b.tex')], ['new', undefined])
})

test('two changes are never saved over each other, and the other text is kept', async () => {
  for (const [which, end, copy] of [['mine', 'mine', 'theirs, later'], ['other', 'theirs, later', 'mine']]) {
    const { texts, files, file, kept } = await open({ 'main.tex': 'a' })
    texts.type('main.tex', 'mine')
    files['main.tex'] = 'theirs'
    assert.equal(await texts.save(), false)
    assert.deepEqual([files['main.tex'], file('main.tex').other.text, file('main.tex').text], ['theirs', 'theirs', 'mine'])
    files['main.tex'] = 'theirs, later'
    await texts.read()
    await texts.save()
    assert.equal(files['main.tex'], 'theirs, later')
    await texts.keep('main.tex', which)
    assert.deepEqual([files['main.tex'], file('main.tex').text, kept, file('main.tex').other, file('main.tex').waits], [end, end, [copy], null, false])
  }
})

test('the same change in both programs asks nothing', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a' })
  texts.type('main.tex', 'same')
  files['main.tex'] = 'same'
  assert.equal(await texts.save(), true)
  assert.equal(file('main.tex').other, null)
})

test('a file that was removed while the user typed in it comes back', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a', 'b.tex': 'b' })
  texts.type('b.tex', 'bb')
  delete files['b.tex']
  await texts.read()
  assert.equal(file('b.tex').text, 'bb')
  await texts.save()
  assert.equal(files['b.tex'], 'bb')
})

test('a text that cannot be saved says why, and waits', async () => {
  const { texts, files, file } = await open({ 'main.tex': 'a', 'generated/results.tex': 'r' })
  texts.type('main.tex', '☃')
  assert.equal(await texts.save(), false)
  assert.deepEqual([file('main.tex').problem, file('main.tex').waits, files['main.tex']], ['This file has no ☃.', true, 'a'])
  texts.type('main.tex', 'snow')
  assert.equal(await texts.save(), true)
  texts.type('generated/results.tex', 'x')
  assert.equal(file('generated/results.tex').text, 'r')
})

const answer = (changes) => ({ pdf: null, at: '', log: 'log', said: '', late: false, ...changes })
const PDF = new Uint8Array([1])

test('the last good PDF stays when the paper has a mistake', async () => {
  const answers = [answer({ pdf: PDF, at: '2027-01-01T10:42:00Z' }), answer({ log: '! No.' })]
  const pdf = new PaperPdf({ compile: async () => answers.shift(), last: async () => null, save: async () => {} })
  await pdf.compile()
  assert.deepEqual([pdf.now().failed, pdf.now().at.toISOString()], [false, '2027-01-01T10:42:00.000Z'])
  await pdf.compile()
  assert.deepEqual([pdf.now().failed, pdf.now().pdf, pdf.now().made.log, pdf.now().busy], [true, PDF, '! No.', false])
})

test('the texts are saved before LaTeX starts, and a new start stops the old one', async () => {
  const steps = []
  const compile = (_values, signal) => new Promise((resolve) => {
    steps.push('compile')
    signal.addEventListener('abort', () => steps.push('stopped') && resolve(answer({ log: 'old' })))
    if (steps.filter((step) => step === 'compile').length === 2) resolve(answer({ log: 'new' }))
  })
  const pdf = new PaperPdf({ compile, last: async () => null, save: async () => steps.push('save') })
  const first = pdf.compile()
  await new Promise((resolve) => setImmediate(resolve))
  await Promise.all([first, pdf.compile()])
  assert.deepEqual(steps, ['save', 'compile', 'stopped', 'save', 'compile'])
  assert.equal(pdf.now().made.log, 'new')
})

test('a compile that had to stop for a change starts again by itself', async () => {
  let count = 0
  const compile = async () => {
    if (++count === 1) throw new EngineProblem('Stopped.', true)
    return answer({ pdf: PDF, at: '2027-01-01T10:42:00Z' })
  }
  const pdf = new PaperPdf({ compile, last: async () => null, save: async () => {} }, 5)
  await pdf.compile()
  assert.deepEqual([pdf.now().busy, pdf.now().problem, pdf.now().pdf], [false, '', null])
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.deepEqual([count, pdf.now().pdf], [2, PDF])
})

test('it compiles after a rest, but only if the user wants it', async () => {
  let count = 0
  const pdf = new PaperPdf({ compile: async () => ++count && answer(), last: async () => ({ pdf: PDF, at: '2027-01-01T10:42:00Z' }), save: async () => {} }, 5)
  await pdf.open()
  assert.equal(pdf.now().pdf, PDF)
  pdf.soon()
  pdf.soon()
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.equal(count, 1)
  pdf.soon()
  pdf.setAuto(false)
  pdf.soon()
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.equal(count, 1)
})

test('before the app closes everything is saved, and a text with two versions is kept once as a copy', async () => {
  const { texts, files, kept } = await open({ 'main.tex': 'a', 'other.tex': 'b' })
  texts.type('main.tex', 'ab')
  assert.equal(await texts.leave(), 'saved')
  assert.equal(files['main.tex'], 'ab')
  files['main.tex'] = 'from another program'
  texts.type('main.tex', 'abc')
  texts.type('other.tex', 'bc')
  assert.equal(await texts.leave(), 'kept')
  assert.equal(await texts.leave(), 'kept')
  assert.deepEqual([files['main.tex'], files['other.tex'], kept], ['from another program', 'bc', ['abc']])
})

test('a text that cannot be kept is reported as lost', async () => {
  const paper = await open({ 'main.tex': 'a' })
  const texts = new PaperTexts(async (operation, values) => {
    if (operation !== 'paper_source') throw new Error('The disk is full.')
    return paper.ask(operation, values)
  }, 5)
  await texts.read()
  texts.type('main.tex', 'ab')
  assert.equal(await texts.leave(), 'lost')
})
