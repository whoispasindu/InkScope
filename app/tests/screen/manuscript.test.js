import assert from 'node:assert/strict'
import { test } from 'node:test'
import { afterOf, pickedChanges, readMark } from '../../src/manuscript/reviewState.ts'
import { figureCode, inPaper, latexText, nameProblem, paperChecks, versionSummary, versionTitle } from '../../src/manuscript/paperWords.ts'

const SHEET = '00000000000a'
const OTHER = '00000000000b'
const same = (text) => ({ text, difference: '' })
const number = (changes) => ({
  id: 'n1', name: 'meanA', what: 'Mean', report: 'r', decimals: 1, digits: '14', unit: 'MPa', is_p: false, is_whole: false, old: '13.0', now: '14.0', causes: [SHEET], problem: '',
  after: { data: { text: '14.0', difference: '+1.0' }, decimals: same('13.0'), both: { text: '14.0', difference: '+1.0' } }, texts: [], places: 1, ...changes,
})
const place = (key, pieces, read_again = []) => ({ key, kind: 'Sentence', file: 'main.tex', line: 4, pieces, read_again })
const review = (changes) => ({
  version: 1, numbers: [number()], figures: [], causes: [{ id: SHEET, name: 'strength', cells: [], more: 0, notes: [], numbers: ['n1'], figures: [] }], tests: [],
  places: [place('p1', [{ text: 'The mean was ' }, { name: 'meanA' }, { text: ' MPa.' }])], typed: [], unknown: [], versions: [], file_text: '', taken: ['alpha'], changed_files: [], missing_files: [], seen: '', ...changes,
})
const draft = { later: [], read: [], note: '' }
const paper = (changes) => ({ source: 'folder', main: 'main.tex', zip_name: '', problem: '', title: '', files: ['main.tex'], loads: { file: 'main.tex', line: 2 }, review: review(), ...changes })

test('16 to 20 changes the mean and its sentence, and nothing if it waits', () => {
  const now = pickedChanges(review(), draft)
  assert.deepEqual([now.numbers.length, now.places.length, now.unread.length], [1, 1, 0])
  const later = pickedChanges(review(), { ...draft, later: [SHEET] })
  assert.deepEqual([later.picked.size, later.numbers.length, later.places.length], [0, 0, 0])
})

test('data and decimals can be approved apart from each other', () => {
  const both = number({ causes: [SHEET, 'decimals'], after: { data: same('14.0'), decimals: same('13.00'), both: same('14.00') } })
  assert.equal(afterOf(both, new Set([SHEET])).text, '14.0')
  assert.equal(afterOf(both, new Set(['decimals'])).text, '13.00')
  assert.equal(afterOf(both, new Set([SHEET, 'decimals'])).text, '14.00')
  assert.equal(afterOf(both, new Set()).text, '13.0')
  assert.equal(afterOf(number(), new Set([OTHER, 'decimals'])).text, '13.0')
})

test('a figure of two sheets goes in only with both', () => {
  const figure = { id: 'f1', name: 'strength', figure: 'g', file: '', causes: [SHEET, OTHER], problem: '', places: [] }
  const causes = [SHEET, OTHER].map((id) => ({ id, name: id, cells: [], more: 0, notes: [], numbers: [], figures: ['f1'] }))
  assert.equal(pickedChanges(review({ figures: [figure], causes }), draft).figures.length, 1)
  assert.equal(pickedChanges(review({ figures: [figure], causes }), { ...draft, later: [OTHER] }).figures.length, 0)
})

test('a sentence is read again after each new result of its test', () => {
  const words = place('p2', [{ text: 'It was significant (' }, { name: 'meanA' }, { text: ').' }], ['n2'])
  const tests = (now) => [{ link: 'n2', cause: SHEET, old: '= 0.03', now, sure: false }]
  const first = review({ places: [words], tests: tests('= 0.07') })
  assert.equal(pickedChanges(first, draft).unread.length, 1)
  const read = { ...draft, read: [readMark(words, first)] }
  assert.equal(pickedChanges(first, read).unread.length, 0)
  assert.equal(pickedChanges(review({ places: [words], tests: tests('= 0.12') }), read).unread.length, 1)
  assert.equal(pickedChanges(first, { ...draft, later: [SHEET] }).again.length, 0)
})

test('names are checked while the user types', () => {
  assert.match(nameProblem('mean1', review()), /only the letters/)
  assert.match(nameProblem('alpha', review()), /already uses/)
  assert.match(nameProblem('meanA', review()), /Another linked number/)
  assert.equal(nameProblem('meanA', review(), number()), '')
  assert.equal(nameProblem('meanB', review()), '')
})

test('a caption from a graph name is safe in LaTeX', () => {
  assert.equal(latexText('50% of A_1 & \\input{x}'), '50\\% of A\\_1 \\& \\textbackslash{}input\\{x\\}')
  assert.match(figureCode('strength', 'Strength, 5%'), /\\includegraphics\{generated\/figures\/strength\.pdf\}\n {2}\\caption\{Strength, 5\\%\.\}/)
})

test('a number changed by hand is shown as it is in the file', () => {
  const changed = [{ file: 'results.tex', lines: [{ name: 'meanA', ours: '13.0', theirs: '13.5' }] }]
  assert.equal(inPaper(number(), review({ changed_files: changed })), '13.5')
  assert.equal(inPaper(number(), review()), '13.0')
  assert.equal(inPaper(number({ old: '' }), review()), '–')
})

test('the checks name what would surprise the author', () => {
  const texts = (value) => paperChecks(value).filter((check) => !check.good).map((check) => check.text)
  assert.deepEqual(texts(paper()), [])
  assert.match(texts(paper({ loads: null }))[0], /does not load/)
  assert.match(texts(paper({ review: review({ unknown: [{ name: 'old', file: 'main.tex', line: 9 }] }) }))[0], /\\old is in your text/)
  assert.match(texts(paper({ review: review({ numbers: [number({ places: 0 })], places: [] }) }))[0], /not used/)
  const typed = Array.from({ length: 10 }, (_, i) => ({ file: 'main.tex', line: i + 1, number: '13.0', words: 'was 13.0 MPa', link: 'n1' }))
  const found = texts(paper({ review: review({ typed }) }))
  assert.equal(found.length, 9)
  assert.match(found[8], /2 more numbers/)
  assert.deepEqual(texts(paper({ problem: 'The folder is not there.', loads: null })), [])
  const empty = paper({ review: review({ numbers: [number({ now: '', causes: [], problem: 'There are no values.' })], causes: [] }) })
  assert.deepEqual(texts(empty), ['\\meanA has no value now'])
})

test('every version has a title and says what changed', () => {
  const version = (changes) => ({ number: 2, saved: '', note: '', back_to: 0, numbers_changed: 1, figures_changed: 1, numbers: { a: '1' }, figures: {}, ...changes })
  assert.deepEqual([versionTitle(version({ number: 1 })), versionSummary(version({ number: 1 }))], ['First version', '1 number'])
  assert.deepEqual([versionTitle(version({ note: 'S4 corrected' })), versionSummary(version())], ['S4 corrected', '1 number and 1 figure changed'])
  assert.deepEqual([versionTitle(version({ back_to: 1 })), versionSummary(version({ back_to: 1 }))], ['Back to version 1', 'Same numbers as version 1'])
})
