import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reportCharts } from '../../src/analysis/charts.ts'
import { withGroup, withQuestion, withTest } from '../../src/analysis/compareChanges.ts'
import { checksFor, worstState } from '../../src/analysis/compareChecks.ts'
import { testFinding } from '../../src/analysis/compareSentences.ts'
import { compareWarnings } from '../../src/analysis/compareWarnings.ts'
import { detailTables } from '../../src/analysis/details.ts'
import { sectionsOf } from '../../src/analysis/sections.ts'
import { sentence } from '../../src/analysis/words.ts'
import { newAnalysis, NEW_COMPARE } from '../../src/shared/analysisKinds.ts'
import { mainNumbers } from '../../src/shared/analysisText.ts'
import { pairsName, pNumber, pText, testName, TESTS } from '../../src/shared/compareWords.ts'
import { makeDataset, table } from './makeReport.js'

const settingsOf = (compare, more) => newAnalysis('compare', { table: table.id, ys: ['c2'], group: 'c1', compare: { ...NEW_COMPARE, ...compare }, ...more })
const group = (name, count = 40) => makeDataset({
  key: `=${name}`, name, y_name: 'Body mass', units: { x: '', y: 'g', slope: '', area: '' }, points: { x: [1, 2], y: [10, 20], row: [1, 2] },
  numbers: { count, mean: 15, sd: 5, se: 1, ci95: 2, min: 10, q1: 12, median: 15, q3: 18, max: 20 },
  more: { box: { low: 10, q1: 12, median: 15, q3: 18, high: 20, mean: 15 }, violin: { x: [0.2, 1, 0.2], y: [10, 15, 20] } },
})
const pairOf = (first, second, p, level) => ({ first, second, name: `${'ABC'[first]} → ${'ABC'[second]}`, difference: 5, p, effect: 1.2, low: 1, high: 9, z: null, mark: p < 0.05 ? '*' : 'n.s.', level })
const found = (changes) => ({ value: 4.0621, p: 0.00283, effect: 1.17, df: 9, df2: null, difference: 1.58, low: 0.7, high: 2.46, exact: null, zeros: 0, ...changes })
const resultOf = (compare, names = ['A', 'B', 'C'], count = 40) => ({
  kind: 'compare', datasets: names.map((name) => group(name, count)),
  compare: {
    problem: '', all: names.map((name) => ({ key: `=${name}`, name })), levels: [[], []], at: names.map((_, i) => i), left_out: 0, normal: names.map((name) => ({ name, count, w: 0.97, p: 0.3 })),
    spread: { f: 1, p: 0.4, low: 4, high: 5, ratio: 1.25 }, places: names.map((name) => ({ name, x: [-1, 1], y: [-0.9, 1.1], row: [1, 2] })), test: null, terms: [], pairs: [], correction: 'holm', corrections: ['holm', 'none'], chance: 0, ...compare,
  },
})
const ids = (settings, result) => sectionsOf(settings, result, 0, 'look').map((section) => section.id)

test('without a chosen test there is a choice, and no result', () => {
  const [settings, result] = [settingsOf({ question: 'many' }), resultOf({})]
  assert.deepEqual(ids(settings, result), ['choose', 'picture', 'checks', 'groups', 'normal'])
  assert.deepEqual(detailTables(result, 0, settings, table), {})
  assert.equal(sentence(result, 0, settings, table), '')
  assert.equal(testName(settings.compare), '')
  assert.deepEqual(compareWarnings(result, settings), [])
  assert.match(reportCharts(result, 0, true, 'Species', settings).picture.note, /no marks, because no test is chosen/)
})

test('a problem stands instead of the cards', () => {
  const broken = resultOf({ problem: 'This question needs 3 groups.', normal: [], spread: null, places: [] }, ['A', 'B'])
  assert.deepEqual(ids(settingsOf({ question: 'many' }), broken), ['picture', 'groups'])
})

test('every test has a sentence for a paper with its number, p and effect size', () => {
  const two = ['Adelie', 'Gentoo']
  for (const [compare, test, names, start, end] of [
    [{ question: 'two', test: 'welch_t' }, found({ df: 30.27 }), two, 'Body mass was 1.580 g larger in Gentoo than in Adelie (95 % CI of the difference 0.7000 to 2.460 g; Welch’s t-test, t(30.3) = 4.06, p = 0.003, g = 1.17, n = 40 and 40).', 'The two means are 1.17 standard deviations apart.'],
    [{ question: 'two', test: 'student_t', side: 'greater' }, found({ p: 0.3, high: null }), two, 'No clear difference in body mass was found between Adelie and Gentoo (Student’s t-test, t(9) = 4.06, p = 0.300, one-sided, g = 1.17, n = 40 and 40).', 'A large p does not show that there is no difference.'],
    [{ question: 'two', test: 'mann_whitney' }, found({ value: 250, effect: -0.5, df: null, exact: false }), two, 'Gentoo had smaller values of body mass than Adelie (Mann–Whitney test, U = 250, p = 0.003, r = −0.50, n = 40 and 40).', 'in 25 % of all such pairs, the value of Gentoo is the larger one. p comes from the normal approximation.'],
    [{ question: 'one', test: 'one_t', number: 5000 }, found(), ['Gentoo'], 'The mean body mass of Gentoo was 1.580 g larger than 5000 g (95 % CI of the difference 0.7000 to 2.460 g; one-sample t-test, t(9) = 4.06, p = 0.003, g = 1.17, n = 40).', 'It counts in standard deviations.'],
    [{ question: 'many', test: 'welch_anova' }, found({ value: 317.6, p: 1e-60, effect: 0.65, df: 2, df2: 189.5, difference: null }), ['A', 'B', 'C'], 'Body mass differed between the 3 groups (Welch’s ANOVA, F(2, 189.5) = 317.60, p < 0.001, ω² = 0.65, n = 120).', 'About 65 % of the variation in body mass goes with the groups.'],
    [{ question: 'many', test: 'kruskal' }, found({ value: 1.2, p: 0.5, effect: 0.01, df: 2, difference: null }), ['A', 'B', 'C'], 'No clear difference in body mass was found between the 3 groups (Kruskal–Wallis test, H(2) = 1.20, p = 0.500, ε² = 0.01, n = 120).', 'A large p does not show that there is no difference.'],
  ]) {
    const finding = testFinding(resultOf({ test }, names), settingsOf(compare), table)
    assert.equal(finding.words, start)
    assert.ok(finding.effect.endsWith(end), finding.effect)
  }
})

test('columns as groups have no common name', () => {
  const settings = settingsOf({ question: 'pairs', test: 'paired_t' }, { group: '', ys: ['c2', 'c3'] })
  const words = testFinding(resultOf({ test: found() }, ['Drug 1', 'Drug 2'], 10), settings, table).words
  assert.ok(words.startsWith('Drug 2 was on average 1.580 g larger than Drug 1 (') && words.endsWith('n = 10 pairs).'), words)
})

test('the tables show only what a test has', () => {
  const heads = (settings, result, name) => detailTables(result, 0, settings, table)[name].heads.map((head) => head.text)
  assert.deepEqual(heads(settingsOf({ question: 'two', test: 'welch_t' }), resultOf({ test: found() }, ['A', 'B']), 'result'), ['Test', 't', 'df', 'p', 'Difference (g)', '95 % CI', 'Hedges g'])
  const pairs = [pairOf(0, 1, 0.2, 0), pairOf(0, 2, 0.01, 1)]
  const many = resultOf({ test: found({ difference: null, low: null, high: null, df2: 20 }), pairs, correction: 'tukey' })
  const settings = settingsOf({ question: 'many', test: 'anova', correction: 'tukey' })
  assert.deepEqual(heads(settings, many, 'result'), ['Test', 't', 'df 1', 'df 2', 'p', 'Hedges g'])
  assert.deepEqual(detailTables(many, 0, settings, table).pairs.rows[1], { name: 'A → C', pair: 1, cells: ['+5.000', '1.000 to 9.000', '0.0100', '1.20', '*'] })
  assert.ok(!sectionsOf(settings, many, 0, 'look').find((section) => section.id === 'pairs').note.includes('not corrected'))
  const holm = { ...many, compare: { ...many.compare, correction: 'holm' } }
  assert.match(sectionsOf(settings, holm, 0, 'look').find((section) => section.id === 'pairs').note, /intervals are not corrected/)
  assert.equal(sentence(holm, 0, settings, table, 'pairs'), 'Pairs: t-tests with Holm correction. A and B: 5.000 g, p = 0.200; A and C: 5.000 g, p = 0.010.')
  assert.deepEqual(mainNumbers(many, 0).slice(0, 3), [['Mean (g)', '15.00'], ['SD (g)', '5.000'], ['p of the test', '0.0028']])
})

test('the checks say what InkScope found and what only the user knows', () => {
  const states = (test, result, question = 'many') => Object.fromEntries(checksFor(result, settingsOf({ question }), test).map(({ title, state }) => [title, state]))
  assert.deepEqual(states('anova', resultOf({})), { 'Normal distribution': 'ok', 'Equal spread': 'ok', 'Independent values': 'you' })
  const uneven = resultOf({ spread: { f: 9, p: 0.001, low: 1, high: 9, ratio: 9 }, left_out: 2 })
  assert.deepEqual(states('anova', uneven), { 'Normal distribution': 'ok', 'Equal spread': 'bad', 'Missing values': 'ok', 'Independent values': 'you' })
  assert.equal(states('welch_anova', uneven)['Equal spread'], 'ok')
  assert.deepEqual(states('kruskal', resultOf({}, ['A', 'B', 'C'], 3)), { 'Normal distribution': 'ok', 'Same shape': 'look', Size: 'look', 'Independent values': 'you' })
  assert.equal(states('anova', resultOf({}, ['A', 'B', 'C'], 3))['Normal distribution'], 'look')
  assert.equal(states('anova', resultOf({ normal: [{ name: 'A', count: 40, w: 0.8, p: 0.001 }] }))['Normal distribution'], 'look')
  assert.deepEqual([worstState([{ state: 'look' }, { state: 'bad' }]), worstState([{ state: 'you' }])], ['bad', 'ok'])
})

test('warnings offer what solves them', () => {
  const warn = (compare, result) => compareWarnings(resultOf({ test: found(), ...result }), settingsOf(compare)).map(({ action }) => action?.name ?? '')
  const uneven = { spread: { f: 9, p: 0.001, low: 1, high: 9, ratio: 9 } }
  assert.deepEqual(warn({ question: 'many', test: 'anova' }, uneven), ['Use Welch’s ANOVA'])
  assert.deepEqual(warn({ question: 'many', test: 'welch_anova' }, uneven), [])
  assert.deepEqual(warn({ question: 'two', test: 'student_t', side: 'less' }, uneven), ['Use Welch’s t-test', 'Use both sides'])
  assert.deepEqual(warn({ question: 'many', test: 'anova' }, { pairs: [pairOf(0, 1, 0.2, 0), pairOf(0, 2, 0.01, 1)], correction: 'none', chance: 0.0975 }), ['Correct with Holm'])
  assert.deepEqual(warn({ question: 'factors', test: 'two_way', cells: 'first' }, { terms: [{ name: 'both', p: 0.01 }] }), ['Compare inside each group'])
})

test('the picture has a box, a violin or values, and the marks of the test', () => {
  const pairs = [pairOf(0, 1, 0.2, 0), pairOf(1, 2, 0.01, 0), pairOf(0, 2, 0.01, 1)]
  const result = resultOf({ test: found(), pairs })
  const settings = settingsOf({ question: 'many', test: 'anova' })
  const picture = (look, one = result) => reportCharts(one, 0, true, 'Species', settings, look).picture
  assert.deepEqual(picture('box').brackets.map(({ from, to, level, text }) => [from, to, level, text]), [[0, 1, 0, 'n.s.'], [1, 2, 0, '*'], [0, 2, 1, '*']])
  assert.deepEqual([picture('box').shapes.length, picture('violin').shapes.length, picture('values').shapes.length], [3, 6, 0])
  assert.deepEqual([picture('box').marks.length, picture('violin').marks.length], [6, 0])
  const few = picture('box', resultOf({}, ['A', 'B', 'C'], 3))
  assert.ok(few.shapes.length === 0 && few.note.startsWith('A group with fewer than five values'))
})

test('pairs are joined by a line, and a number is a dashed line', () => {
  const pairs = reportCharts(resultOf({}, ['A', 'B']), 0, true, '', settingsOf({ question: 'pairs' }, { group: '' })).picture
  assert.deepEqual(pairs.strokes.map(({ id, under }) => [id, under]), [['pair', true], ['pair', true]])
  const one = reportCharts(resultOf({}, ['A']), 0, true, '', settingsOf({ question: 'one', number: 12 })).picture
  assert.deepEqual(one.strokes.map(({ id, label }) => [id, label]), [['number', '12 g']])
})

test('another test brings its own correction, and another question its own columns', () => {
  assert.deepEqual(withTest(NEW_COMPARE, 'anova'), { test: 'anova', correction: 'tukey' })
  assert.deepEqual(withTest({ ...NEW_COMPARE, test: 'anova', correction: 'tukey' }, 'kruskal'), { test: 'kruskal', correction: 'holm' })
  assert.deepEqual(withTest({ ...NEW_COMPARE, test: 'anova', correction: 'bh' }, 'kruskal'), { test: 'kruskal' })
  const column = (id, role, unit, kind = 'number') => ({ id, role, unit, kind })
  const sheet = { ...table, columns: [column('c1', 'Label', '', 'text'), column('c2', 'Y', 'g'), column('c3', 'Y', 'mm'), column('c4', 'Y', 'g'), column('c5', 'Label', '', 'text')] }
  const settings = settingsOf({ question: 'many', test: 'anova' })
  assert.deepEqual(withQuestion(settings, 'pairs', sheet, ['c1', 'c5']), { group: '', ys: ['c2', 'c4'], compare: { question: 'pairs', test: '', groups: [], side: 'two', pairs: 'all', control: '', second: '' } })
  const factors = withQuestion(settings, 'factors', sheet, ['c1', 'c5'])
  assert.deepEqual([factors.group, factors.ys, factors.compare.second], ['c1', ['c2'], 'c5'])
})

test('a click on a group keeps what the question needs', () => {
  const all = ['a', 'b', 'c', 'd']
  assert.deepEqual(withGroup('two', ['a', 'b'], all, 'c'), ['b', 'c'])
  assert.equal(withGroup('two', ['a', 'b'], all, 'a'), null)
  assert.deepEqual(withGroup('one', ['a'], all, 'c'), ['c'])
  assert.deepEqual(withGroup('many', all, all, 'b'), ['a', 'c', 'd'])
  assert.equal(withGroup('many', ['a', 'c', 'd'], all, 'a'), null)
})

test('p and the names of the corrections', () => {
  assert.deepEqual([pText(0.0004), pText(0.0123), pText(0.9999)], ['p < 0.001', 'p = 0.012', 'p > 0.999'])
  assert.deepEqual([pNumber(1e-9), pNumber(0.00042), pNumber(0.0123), pNumber(null)], ['< 0.0001', '0.00042', '0.0123', ''])
  assert.equal(pairsName({ question: 'many', test: 'kruskal' }, 'holm'), 'Dunn’s test with Holm correction')
  assert.equal(pairsName({ question: 'many', test: 'welch_anova' }, 'games_howell'), 'Games–Howell test')
  assert.equal(Object.keys(TESTS.again).length, 1)
})
