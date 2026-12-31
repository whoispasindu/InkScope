import assert from 'node:assert/strict'
import { test } from 'node:test'
import { columnTag, editText, formatCell } from '../../src/shared/cells.ts'
import { moveWithKey } from '../../src/shared/sheet/gridKeys.ts'

globalThis.window = { inkscope: { system: 'win32' } }

test('numbers are short in a cell and complete while they are edited', () => {
  const automatic = { kind: 'number', decimals: -1 }
  assert.equal(formatCell(0.1 + 0.2, automatic), '0.3')
  assert.equal(formatCell(1234567.891, automatic), '1234568')
  assert.equal(formatCell(-0, automatic), '0')
  assert.equal(formatCell(6.02214076e23, automatic), '6.022141e+23')
  assert.equal(formatCell(null, automatic), '')
  assert.equal(formatCell(2.5, { kind: 'number', decimals: 3 }), '2.500')
  assert.equal(formatCell(-0.001, { kind: 'number', decimals: 1 }), '0.0')
  assert.equal(editText(0.1 + 0.2, automatic), '0.30000000000000004')
})

test('dates lose the parts that are zero', () => {
  const date = { kind: 'date', decimals: -1 }
  assert.equal(formatCell('2026-12-31T00:00:00.000000', date), '2026-12-31')
  assert.equal(formatCell('2026-12-31T08:30:00.000000', date), '2026-12-31 08:30')
  assert.equal(formatCell('2026-12-31T08:30:05.000000', date), '2026-12-31 08:30:05')
  assert.equal(formatCell('2026-12-31T00:00:05.250000', date), '2026-12-31 00:00:05.250000')
  assert.equal(columnTag({ letter: 'B', role: 'Y error' }), 'B(yEr±)')
})

test('keys move the active cell and stop at the edges', () => {
  const size = { rows: 105, dataRows: 100, columns: 4, page: 20 }
  const move = (key, from, ctrlKey = false) => Object.values(moveWithKey({ key, ctrlKey, metaKey: false }, { row: from[0], column: from[1] }, size))
  assert.deepEqual(move('ArrowUp', [0, 0]), [0, 0])
  assert.deepEqual(move('ArrowDown', [99, 1]), [100, 1])
  assert.deepEqual(move('ArrowDown', [3, 1], true), [99, 1])
  assert.deepEqual(move('ArrowRight', [3, 3]), [3, 3])
  assert.deepEqual(move('PageDown', [95, 0]), [104, 0])
  assert.deepEqual(move('End', [0, 0], true), [99, 3])
  assert.deepEqual(move('Home', [50, 3]), [50, 0])
  assert.equal(moveWithKey({ key: 'a', ctrlKey: false, metaKey: false }, { row: 0, column: 0 }, size), null)
})
