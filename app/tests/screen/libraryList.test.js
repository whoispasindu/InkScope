import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allTags, effectiveGroup, groupCounts, nextSort, pickedInList, shownColumns, visibleItems } from '../../src/library/libraryList.ts'
import { COLUMNS, countKeys, FIRST_VIEW } from '../../src/shared/library/libraryView.ts'

const item = (id, more = {}) => ({ id, key: `Key${id}`, kind: 'article', title: `Title ${id}`, by: '', authors: [], year: '', place: '', volume: '', number: '', pages: '', doi: '', note: '', tags: [], collections: [], trashed: false, ...more })
const ITEMS = [item('1', { key: 'Sun2012', year: '2012', tags: ['gels'], collections: ['c'] }), item('2', { key: 'Gong2010', year: '2010', tags: ['Gels', 'networks'] }), item('10', { kind: 'book', year: '1975' }), item('4', { trashed: true, tags: ['old'] })]
const CITED = countKeys([{ key: 'Sun2012' }, { key: 'Sun2012' }, { key: 'Gong2010' }, { key: 'Lost' }])
const ids = (view) => visibleItems(ITEMS, { ...FIRST_VIEW, ...view }, CITED).map(({ id }) => id).join()

test('each group has its items, and the Trash is only in the Trash', () => {
  const counts = groupCounts(ITEMS, CITED)
  assert.deepEqual({ ...counts, collections: [...counts.collections] }, { all: 3, cited: 2, uncited: 1, unfiled: 2, trash: 1, collections: [['c', 1]] })
  for (const [group, wanted] of [['all', '1,2,10'], ['cited', '1,2'], ['uncited', '10'], ['unfiled', '2,10'], ['trash', '4'], ['c', '1']]) assert.equal(ids({ group }), wanted, group)
  assert.deepEqual(allTags(ITEMS).toSorted(), ['Gels', 'gels', 'networks'])
  assert.equal(effectiveGroup('gone', [{ id: 'c', name: 'C' }]), 'all')
})

test('search, tags and sorting', () => {
  assert.equal(ids({ words: 'gong 2010' }), '2')
  assert.equal(ids({ tag: 'networks' }), '2')
  assert.equal(ids({ sort: { column: 'year', down: false } }), '10,2,1')
  assert.equal(ids({ sort: { column: 'title', down: true } }), '10,2,1') // 10 comes after 2
  assert.equal(ids({ sort: { column: 'uses', down: true } }), '1,2,10')
  assert.equal(ids({ sort: { column: 'kind', down: false } }), '10,1,2')
})

test('a heading sorts up, down, and then not at all', () => {
  assert.deepEqual(nextSort(null, 'year'), { column: 'year', down: false })
  assert.deepEqual(nextSort({ column: 'year', down: false }, 'year'), { column: 'year', down: true })
  assert.equal(nextSort({ column: 'year', down: true }, 'year'), null)
  assert.deepEqual(nextSort(null, 'uses'), { column: 'uses', down: true })
  assert.equal(nextSort({ column: 'uses', down: false }, 'uses'), null)
})

test('a narrow list has fewer columns, but always the title', () => {
  assert.deepEqual(shownColumns(FIRST_VIEW.columns, 1000), ['title', 'by', 'year', 'place', 'key', 'uses'])
  assert.deepEqual(shownColumns(COLUMNS, 700), ['title', 'by', 'year', 'key', 'uses', 'kind', 'doi'])
  assert.deepEqual(shownColumns([], 300), ['title'])
  assert.deepEqual(pickedInList(['9', '1'], ITEMS), ['1'])
})

test('ten thousand items are sorted and searched at once', () => {
  const many = Array.from({ length: 10_000 }, (_, at) => item(`${at}`, { year: `${1900 + (at % 120)}` }))
  const start = performance.now()
  const found = visibleItems(many, { ...FIRST_VIEW, words: 'title 9', sort: { column: 'title', down: true } }, CITED)
  assert.ok(found.length > 1000 && performance.now() - start < 1000)
})
