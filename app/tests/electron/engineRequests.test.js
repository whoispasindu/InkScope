import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCopy, checkRequest, ENGINE_REQUESTS } from '../../electron/engineRequests.js'

const table = '0123456789ab'
const file = '01234567-89ab-4def-8123-456789abcdef'
const pathOf = (id) => {
  if (id !== file) throw new Error('Choose this file again.')
  return 'C:/data/tensile.csv'
}
const check = (operation, values) => checkRequest(operation, values, pathOf)
const refuses = (operation, values) => assert.throws(() => check(operation, values), /not allowed|Choose this file/)

test('unknown operations never reach the engine', () => {
  for (const name of ['create_project', 'open_project', 'close_project', 'copy_cells', 'constructor', '__proto__', 'toString', null, 5]) refuses(name, {})
})

test('a file ID becomes the path of a file that the user chose', () => {
  assert.deepEqual(check('list_sheets', { file }), { path: 'C:/data/tensile.csv' })
  assert.deepEqual(check('import_files', { files: [{ file, keep: 'copy', tables: [{ sheet: 'A' }] }] }), {
    files: [{ path: 'C:/data/tensile.csv', keep: 'copy', tables: [{ sheet: 'A' }] }],
  })
})

test('a screen cannot send a path', () => {
  refuses('list_sheets', { path: 'C:/secret.txt' })
  refuses('list_sheets', { file, path: 'C:/secret.txt' })
  refuses('list_sheets', { file: 'C:/secret.txt' })
  refuses('list_sheets', { file: file.replace('0', 'f') })
  refuses('import_files', { files: [{ path: 'C:/secret.txt', keep: 'copy', tables: [{}] }] })
  refuses('preview_import', { file, choices: { path: 'C:/secret.txt' } })
})

test('a table and a column must look like an ID', () => {
  for (const wrong of ['../../secret', '', '0123456789AB', `${table}/..`, `${table}\n`, null, 12]) refuses('column_statistics', { table: wrong, column: 'c1' })
  for (const wrong of ['c0', 'B', 'c1; drop', 'c1234567', '', 1]) refuses('column_statistics', { table, column: wrong })
})

test('numbers and long texts have limits', () => {
  const rows = { table, start: 0, count: 100, columns: ['c1'] }
  assert.deepEqual(check('read_rows', rows), rows)
  for (const change of [{ start: -1 }, { start: 1.5 }, { start: NaN }, { start: '0' }, { count: 2001 }, { columns: [] }, { columns: Array(401).fill('c1') }, { columns: 'c1' }]) {
    refuses('read_rows', { ...rows, ...change })
  }
  refuses('set_cell', { table, row: 0, column: 'c1', text: 'a'.repeat(32_768) })
  refuses('change_column', { table, column: 'c1', changes: { formula: 'a'.repeat(1001) } })
  refuses('change_column', { table, column: 'c1', changes: { stored: false } })
})

test('missing and extra parts are refused', () => {
  refuses('set_view', { table, sort: null })
  refuses('undo', { force: true })
  refuses('undo', null)
  refuses('undo', [])
  assert.throws(() => checkCopy({ table, start: 0, count: 1, columns: ['c1'], path: 'x' }), /not allowed/)
})

test('column choices of an import have a number as their name', () => {
  assert.deepEqual(check('preview_import', { file, choices: { columns: { 3: { use: false } } } }).choices, { columns: { 3: { use: false } } })
  refuses('preview_import', { file, choices: { columns: { ['__proto__x']: { use: false } } } })
  refuses('preview_import', { file, choices: { columns: { 3: { secret: 1 } } } })
})

test('the answer is a new object', () => {
  const values = { table, sort: { column: 'c1', descending: true }, filter: null }
  const checked = check('set_view', values)
  assert.deepEqual(checked, values)
  assert.notEqual(checked.sort, values.sort)
  assert.ok(Object.keys(ENGINE_REQUESTS).length > 10)
})

const axis = { title: null, low: null, high: null, step: null, log: false }
const style = { color: '#087aff', shape: 'circle', size: 4, width: 1.5, dash: 'solid', hollow: false, show: true, name: '' }
const graph = {
  kind: 'line', table, x: '', ys: ['c2'], right: [], group: '', same_x: 'each', offset: 60, bins: 0, bands: [['c2', '=Gel B']],
  errors: { show: 'none', band: false, cap: 1.5, width: 0.75 }, x_axis: axis, y_axis: axis, right_axis: axis, connect: 'straight', grid: false, legend: true,
  legend_at: null, frame: true, small_ticks: true, ticks: 'inside', page: { width: 120, height: 84, font: 'Arial', size: 9 }, notes: [], styles: { c2: style, '=Gel B': style },
}

test('a graph needs every setting, and a change can have only one', () => {
  assert.deepEqual(check('draw_graph', { graph }), { graph })
  const { ys: _ys, ...withoutYs } = graph
  refuses('draw_graph', { graph: withoutYs })
  const change = { graph: table, changes: { x_axis: { low: 5 }, styles: { c2: { color: '#111111' } } }, join: false }
  assert.deepEqual(check('change_graph', change), change)
})

test('strange graph settings are refused', () => {
  for (const wrong of [
    { kind: 'pie' }, { ys: ['../x'] }, { styles: { c2: { color: 'url(x)' } } }, { styles: { evil: style } }, { styles: { c2: { ...style, path: 1 } } }, { page: { width: Infinity } },
    { x_axis: { low: NaN } }, { x_axis: { low: '1' } }, { bands: [['c2']] }, { legend_at: [0, 2] }, { notes: [{ x: 0, y: 0, text: 5 }] }, { folder: 'C:/' }, { styles: [] }, null,
  ]) refuses('change_graph', { graph: table, changes: wrong, join: false })
})
