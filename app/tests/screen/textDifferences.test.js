import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lineDifferences } from '../../src/manuscript/editor/textDifferences.ts'

test('each changed line keeps both versions', () => {
  assert.deepEqual(lineDifferences('One\nTwo\nThree\nFour', 'One\n2\n3\nFour'), {
    differences: [
      { line: 2, mine: 'Two', other: '2' },
      { line: 3, mine: 'Three', other: '3' },
    ],
    more: 0,
  })
})

test('added lines share the position before the first original line', () => {
  assert.deepEqual(lineDifferences('c\nd', 'a\nb\nc\nd').differences, [
    { line: 1, mine: null, other: 'a' },
    { line: 1, mine: null, other: 'b' },
  ])
})

test('a line removed at the end keeps its original line number', () => {
  assert.deepEqual(lineDifferences('a\nb\nc', 'a\nb').differences, [{ line: 3, mine: 'c', other: null }])
})

test('unchanged lines separate additions from removals and changes', () => {
  assert.deepEqual(lineDifferences('a\nb\nc\nd\ne\nf', 'a\nnew\nb\nd\nE\nf\nlast').differences, [
    { line: 2, mine: null, other: 'new' },
    { line: 3, mine: 'c', other: null },
    { line: 5, mine: 'e', other: 'E' },
    { line: 7, mine: null, other: 'last' },
  ])
})

test('an empty file has no lines, a blank line is still a line', () => {
  for (const text of ['', 'a\nb\n']) assert.deepEqual(lineDifferences(text, text), { differences: [], more: 0 })
  assert.deepEqual(lineDifferences('', 'a').differences, [{ line: 1, mine: null, other: 'a' }])
  assert.deepEqual(lineDifferences('a', '').differences, [{ line: 1, mine: 'a', other: null }])
  assert.deepEqual(lineDifferences('a\r\n\r\nb\r\n', 'a\nb\n').differences, [{ line: 2, mine: '', other: null }])
})

test('the limit counts the differences left out, even when none are shown', () => {
  assert.deepEqual(lineDifferences('a\nb', 'c\nd\ne', 1), { differences: [{ line: 1, mine: 'a', other: 'c' }], more: 2 })
  assert.deepEqual(lineDifferences('a\nb', 'c\nd\ne', 0), { differences: [], more: 3 })
})

test('cut long equal ends before aligning a small change', () => {
  const edge = 'same\n'.repeat(5000)
  assert.deepEqual(lineDifferences(edge + 'a\nb\n' + edge, edge + 'new\na\n' + edge).differences, [
    { line: 5001, mine: null, other: 'new' },
    { line: 5002, mine: 'b', other: null },
  ])
})

test('a large middle skips equal pairs and counts all changes in two 2 MB texts', () => {
  const count = 32768
  const mine = ('a'.repeat(63) + '\n').repeat(count)
  const other = ('b'.repeat(63) + '\n').repeat(count)
  const { differences, more } = lineDifferences(mine, other)
  assert.equal(differences.length, 200)
  assert.equal(differences[199].line, 200)
  assert.equal(more, count - 200)
  assert.equal(lineDifferences('x\nsame\n' + mine, 'y\nsame\n' + other, 0).more, count + 1)
})
