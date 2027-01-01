import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PaperSubmission, stageOf } from '../../src/manuscript/submission/paperSubmission.ts'
import { changeWords, decisionOf, earlierWords, findingWords, grouped, rawName, whenWords, zipFacts } from '../../src/manuscript/submission/submissionWords.ts'
import { EngineProblem } from '../../src/shared/engine.ts'

const ANSWERS = { put_in: [], private_out: false, comments_out: false, kept: [] }
const ABOUT = { name: 'Strength.zip', stamp: 's1', answers: ANSWERS, inside: [{ name: 'main.tex', size: 10 }], bad_names: [], outside: [], more_outside: 0, ready: null, checks: [] }
const READY = { at: '2027-01-02T14:32:00', name: 'Strength.zip', size: 652_000, fingerprint: '7c1e94d208af', pages: 2, references: 'bibtex', version: 4, version_at: '2027-01-02T10:00:00', files: 8, list: null, changed: null }
const MISSING = { check: 'files', ask: false, kind: 'missing', file: 'main.tex', line: 5, name: 'a.png', picture: true, before: '\\includegraphics{', after: '}' }
const UNKNOWN = { check: 'build', ask: true, kind: 'unknown', names: ['Sun2012'], count: 1, stamp: 'k1' }

/** A check whose engine gives these answers, one after the other */
function makeCheck(...results) {
  const asked = []
  let about = ABOUT
  const texts = { save: async () => true, now: () => ({ main: 'main.tex', files: [{ name: 'main.tex', text: '\\documentclass{article}\n\\usepackage{chemfig}\n' }] }) }
  const submission = new PaperSubmission(texts, {
    ask: async (operation, values) => {
      asked.push([operation, values])
      if (operation === 'decide_submission') about = { ...about, answers: values.answers }
      return about
    },
    check: async (values, { onProgress }) => {
      asked.push(['check', values])
      onProgress?.({ step: 'cite' })
      const result = results.length > 1 ? results.shift() : results[0]
      if (result instanceof Error) throw result
      about = { ...about, ...result.about }
      return { findings: [], failed: null, ...result, about }
    },
  })
  return { asked, submission, stage: () => stageOf(submission.now()).stage, findings: () => stageOf(submission.now()).findings }
}

test('a check goes from new to found, then to repaired, and then the ZIP is ready', async () => {
  const { submission, stage, findings } = makeCheck({ findings: [MISSING] }, { findings: [] }, { about: { ready: READY } })
  await submission.look()
  assert.equal(stage(), 'new')
  const running = submission.check([])
  assert.equal(stage(), 'busy')
  await running
  assert.deepEqual([stage(), findings().length], ['found', 1])
  await submission.look() // The author repaired it. Without a compile, the ZIP is not ready yet.
  assert.equal(stage(), 'repaired')
  await submission.check([])
  assert.equal(stage(), 'ready')
})

test('a ready ZIP is old after a change of the paper', async () => {
  const { submission, stage } = makeCheck({ about: { ready: { ...READY, changed: { file: 'main.tex', at: '', is_text: true } } } })
  await submission.check([])
  assert.equal(stage(), 'old')
})

test('a missing package is no mistake of the paper, so the ZIP can be saved after a question', async () => {
  const { asked, submission, stage, findings } = makeCheck({ failed: { log: "! LaTeX Error: File `chemfig.sty' not found.\n", said: '', late: false } })
  await submission.check([])
  assert.equal(stage(), 'raw')
  assert.deepEqual([findings()[0].package, findings()[0].ask, findings()[0].place], ['chemfig', true, { file: 'main.tex', line: 2 }])
  assert.deepEqual(asked.at(-1), ['note_submission', { raw: true }])
})

test('a mistake in LaTeX must be repaired, and it is forgotten when the files are different', async () => {
  const { asked, submission, stage } = makeCheck({ failed: { log: '! Undefined control sequence.\nl.2 \\foo\n', said: '', late: false } }, { findings: [] }, { findings: [], about: { stamp: 's2' } })
  await submission.check([])
  assert.equal(stage(), 'found')
  assert.deepEqual(asked.at(-1), ['note_submission', { raw: false }])
  await submission.look()
  assert.equal(stage(), 'found')
  await submission.look()
  assert.equal(stage(), 'repaired')
})

test('an answer to a question of the compile counts at once', async () => {
  const { asked, submission, stage } = makeCheck({ findings: [UNKNOWN] }, { findings: [] })
  await submission.check([])
  assert.equal(stage(), 'found')
  await submission.decide({ kept: ['k1'] })
  assert.equal(stage(), 'repaired')
  assert.deepEqual(asked.map(([operation]) => operation), ['check', 'decide_submission', 'check'])
})

test('a stopped check and a failed one keep what was there before', async () => {
  const { submission, stage } = makeCheck(new EngineProblem('Cancelled', true), new Error('The disk is full.'))
  await submission.look()
  await submission.check([])
  assert.deepEqual([stage(), submission.now().problem], ['new', ''])
  await submission.check([])
  assert.deepEqual([stage(), submission.now().problem], ['new', 'The disk is full.'])
})

test('a stopped check changes nothing when its answer comes late', async () => {
  const { submission, stage } = makeCheck({ findings: [MISSING] })
  await submission.look()
  const running = submission.check([])
  submission.stop()
  await running
  assert.equal(stage(), 'new')
})

test('every finding has words, and no button sends more than a place', () => {
  const place = { file: 'main.tex', line: 5 }
  const around = { before: 'a ', after: ' b' }
  const findings = [
    MISSING, { ...MISSING, kind: 'outside', name: 'C:/a.png' }, { ...MISSING, kind: 'case', real: 'A.png' }, { kind: 'name', name: 'a:b.tex' }, { kind: 'edited', files: ['generated/results.tex'] }, { kind: 'unwritten', files: ['generated/results.tex'] },
    { ...place, kind: 'gone', name: 'meanA' }, { ...place, kind: 'older', version: 3, numbers: [{ what: 'Mean', old: '1.0', new: '2.0', unit: 'MPa' }], figures: ['strength'] }, { kind: 'broken', name: 'meanA', why: 'The report is gone.' },
    ...['absent', 'typo', 'lost'].map((kind) => ({ ...place, ...around, kind, key: 'Sun2012', places: 2, references: 'refs.bib', meant: 'Sun2013' })), { ...place, kind: 'twice', key: 'Sun2012', first: 1 },
    { kind: 'fields', file: 'refs.bib', count: 2, lines: [{ line: 10, field: 'annote', value: 'x', has_folder: false }, { line: 9, field: 'file', value: 'C:/x', has_folder: true }] }, { ...place, kind: 'folder', count: 2, words: 'C:/Users' },
    { kind: 'comments', count: 9, stamp: 'a', places: Array.from({ length: 9 }, () => ({ ...place, words: '% x' })) }, { kind: 'drafts', count: 1, stamp: 'b', places: [{ ...place, words: 'TODO' }] }, UNKNOWN,
    { kind: 'mistake', title: 'T', help: 'H', raw: '! x', place, package: '' }, { kind: 'mistake', title: 'T', help: 'H', raw: '', place: null, package: 'chemfig' },
  ]
  for (const finding of findings) {
    const { title, text, buttons, at, place: where } = findingWords(finding)
    assert.ok(title && text && !/undefined|NaN/.test(title + text + at), JSON.stringify(finding))
    assert.equal(Boolean(at), Boolean(where), finding.kind)
    if (finding.kind !== 'name') assert.ok(buttons.length, finding.kind)
    for (const { repair } of buttons) if (['copy', 'choose', 'correct'].includes(repair.do)) assert.deepEqual(Object.keys(repair.place), ['file', 'line', 'name'])
  }
  const fields = findingWords(findings.find((one) => one.kind === 'fields'))
  assert.deepEqual([fields.title, fields.at], ['refs.bib shows a private note and a folder of your computer', 'refs.bib, lines 9 and 10'])
  const older = findingWords(findings.find((one) => one.kind === 'older'))
  assert.deepEqual([older.title, older.pairs[0]], ['1 number and 1 figure are older than your data', { name: 'Mean', old: '1.0 MPa', now: '2.0 MPa' }])
  const comments = findingWords(findings.find((one) => one.kind === 'comments'))
  assert.deepEqual([comments.lines.length, comments.text.slice(0, 11)], [6, 'And 3 more.'])
})

test('the facts of the ZIP', () => {
  const facts = Object.fromEntries(zipFacts(READY).map(({ name, value }) => [name, value]))
  assert.deepEqual([facts.Made, facts.Size, facts.Numbers, facts.Fingerprint], ['2 January 2027, 14:32', '652 KB, 8 files', 'Version 4, approved 2 January 2027', '7c1e 94d2 08af'])
  assert.ok(!zipFacts({ ...READY, version: 0 }).some(({ name }) => name === 'Numbers'))
  const built = /Tectonic (\d+\.\d+\.\d+)/.exec(readFileSync(new URL('../../../latex/change_tectonic.py', import.meta.url), 'utf8'))[1]
  assert.ok(facts.LaTeX.endsWith(` ${built}`)) // The program that we really build
  assert.deepEqual([grouped('abcdefgh'), rawName('Strength.zip')], ['abcd efgh', 'Strength, not compiled.zip'])
  assert.equal(whenWords('2020-05-04T09:05:00'), 'on 4 May 2020 at 09:05')
})

test('what changed after the check, and what was decided', () => {
  assert.equal(changeWords({ file: '', at: '', is_text: false }, ABOUT), 'Linked numbers or graphs changed in your data.')
  assert.equal(changeWords({ file: 'main.tex', at: '', is_text: false }, ABOUT), 'main.tex is new in the paper.')
  assert.equal(changeWords({ file: 'old.tex', at: '', is_text: false }, ABOUT), 'old.tex does not go into the ZIP any more.')
  assert.equal(decisionOf('words', ANSWERS), null)
  assert.deepEqual(decisionOf('words', { ...ANSWERS, kept: ['a'] }).back, { comments_out: false, kept: [] })
  assert.deepEqual(decisionOf('private', { ...ANSWERS, private_out: true }).back, { private_out: false })
  assert.deepEqual(earlierWords({ at: '2026-12-18T15:40:00', result: 'found', problems: 2, questions: 1, saved: '', fingerprint: '' }), { title: 'Not ready, 2 problems and 1 question', about: '18 December 2026, 15:40' })
})
