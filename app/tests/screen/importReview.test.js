import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedWays, chosenWay, countChanges, defaultCollection, initialLeftOut, paperNote, reviewLines, rowWhat, visibleRange } from '../../src/library/review/reviewChoices.ts'

const way = (id, what, key, changes) => ({ id, title: id, text: '', what, key, changes })
const row = (id, ways, more = {}) => ({ id, key: id, title: id, by: '', head: '', text: '', note: '', can: true, on: true, facts: [], ways, in_paper: false, lines: [], ...more })
const SAME = row('1', [way('same', 'Keep yours', 'Sun2012', false), way('new', 'Add as new', 'Sun2012b', true)])
const NEW = row('2', [way('new', 'Add', 'Gong2010', true)])
const OFF = row('3', [way('new', 'Add', 'Old1900', true)], { on: false })
const BAD = row('4', [way('bad', 'Left out', '', false)], { can: false, on: false })
const review = (groups, more = {}) => ({ name: 'My Library.bib', again: false, at: '', count: 4, same: 0, groups, stamp: 's', ...more })
const FIRST = review([{ id: 'ask', rows: [SAME] }, { id: 'new', rows: [NEW, OFF] }, { id: 'bad', rows: [BAD] }])

test('the first way is used until the user chooses another one', () => {
  const out = initialLeftOut(FIRST)
  assert.deepEqual([...out], ['3'])
  assert.equal(countChanges(FIRST, {}, out), 1)
  assert.equal(countChanges(FIRST, { 1: 'new' }, out), 2)
  assert.equal(countChanges(FIRST, { 1: 'new' }, new Set(['1', '2', '3'])), 0)
  assert.equal(chosenWay(SAME, { 1: 'new' }).key, 'Sun2012b')
  assert.equal(rowWhat(OFF, {}, out), 'Left out')
  assert.deepEqual(changedWays(FIRST, { 1: 'new', 2: 'new' }), { 1: 'new' })
  assert.deepEqual(changedWays(FIRST, { 1: 'same' }), {})
})

test('the sentence about the paper is true', () => {
  const cited = (id) => row(id, [way('file', 'Update', id, true), way('mine', 'Keep yours', id, false)], { in_paper: true })
  const again = review([{ id: 'ask', rows: [cited('1'), cited('2')] }], { again: true })
  assert.equal(paperNote(FIRST, {}, new Set(), 'refs.bib'), 'Your paper and refs.bib stay as they are.')
  assert.equal(paperNote(again, {}, new Set(), 'refs.bib'), 'In refs.bib only the entries of 2 cited items change. No key changes.')
  assert.equal(paperNote(again, { 1: 'mine' }, new Set(), 'refs.bib'), 'In refs.bib only the entry of 1 cited item changes. No key changes.')
  assert.equal(paperNote(again, {}, new Set(['1', '2']), ''), 'Your paper and refs.bib stay as they are. No key changes.')
})

test('only the lines on the screen are drawn', () => {
  const { lines, height } = reviewLines(review([{ id: 'new', rows: Array.from({ length: 10_000 }, (_, at) => row(`r${at}`, [way('new', 'Add', '', true)])) }], { same: 2, again: true }))
  assert.equal(lines.length, 10_002)
  assert.equal(height, 33 + 10_000 * 46 + 33)
  assert.equal(lines.at(-1).count, '2 other items are the same as last time.')
  assert.deepEqual(visibleRange(lines, 0, 460, 0), [0, 11])
  const [start, end] = visibleRange(lines, 33 + 500 * 46, 460, 0)
  assert.deepEqual([lines[start].id, end - start], ['r500', 10])
  assert.deepEqual(visibleRange([], 0, 460), [0, 0])
})

test('the name of the collection comes from the file', () => {
  assert.equal(defaultCollection('My Library.bib'), 'My Library')
  assert.equal(defaultCollection('a.b.BIBTEX'), 'a.b')
})
