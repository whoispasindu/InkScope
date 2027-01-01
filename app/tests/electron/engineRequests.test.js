import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCopy, checkResultsCopy, checkTextCopy, checkResultsExport, checkFigureFiles, checkFigureNames, checkPageStyle, checkRequest, checkSheetExport, ENGINE_REQUESTS } from '../../electron/engineRequests.js'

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
  kind: 'line', table, x: '', ys: ['c2'], right: [], group: '', second: '', same_x: 'each', offset: 60, bins: 0, bands: [['c2', '=Gel B']],
  errors: { show: 'none', band: false, cap: 1.5, width: 0.75 }, boxes: { reach: 'near', width: 60, mean: false, points: 'all', inside: 'box' }, marks: { show: 'chosen', chosen: [['=Gel A', '=Gel B']], text: 'stars' },
  x_axis: axis, y_axis: axis, right_axis: axis, connect: 'straight', grid: false, legend: true,
  legend_at: null, frame: true, small_ticks: true, ticks: 'inside', page: { width: 120, height: 84, font: 'Arial', size: 9 }, notes: [], styles: { c2: style, '=Gel B': style }, excluded: true, fits: [],
}

test('a graph needs every setting, and a change can have only one', () => {
  assert.deepEqual(check('draw_graph', { graph }), { graph })
  const { ys: _ys, ...withoutYs } = graph
  refuses('draw_graph', { graph: withoutYs })
  const change = { graph: table, changes: { x_axis: { low: 5 }, styles: { c2: { color: '#111111' } } } }
  assert.deepEqual(check('change_graph', change), change)
})

test('strange graph settings are refused', () => {
  for (const wrong of [
    { kind: 'pie' }, { boxes: { reach: 'far' } }, { boxes: { width: 101 } }, { marks: { chosen: [['c2']] } }, { marks: { chosen: [['c2', 'evil']] } }, { marks: { text: '***' } }, { second: '../x' }, { ys: ['../x'] }, { styles: { c2: { color: 'url(x)' } } }, { styles: { evil: style } }, { styles: { c2: { ...style, path: 1 } } }, { page: { width: Infinity } },
    { x_axis: { low: NaN } }, { x_axis: { low: '1' } }, { bands: [['c2']] }, { legend_at: [0, 2] }, { notes: [{ x: 0, y: 0, text: 5 }] }, { folder: 'C:/' }, { styles: [] }, null,
  ]) refuses('change_graph', { graph: table, changes: wrong })
})

const parameter = { name: 'A', start: 1.5, low: null, high: null, fixed: false }
const curve = { function: 'own', order: 3, equation: 'A*x^b', weights: 'counts', parameters: [parameter] }
const signal = {
  smoothing: 'polynomial', width: 11, order: 2, baseline: 'points', stiffness: 6, knots: [{ curve: 'c2', x: 1, y: 2 }],
  direction: 'up', least: 3, apart: null, shape: 'none', added: [{ curve: '=Gel B', x: 4 }], removed: [],
}
const compare = { question: 'many', test: 'anova', groups: ['=Gel A', 'c4'], number: 0, second: '', side: 'two', squares: 2, pairs: 'all', control: '=Gel A', cells: 'second_in_first', correction: 'tukey' }
const analysis = { kind: 'line', table, ys: ['c2', 'c4'], x: '', group: '', range: 'x', start: 0, end: 50, percent: false, gap: 'stop', decimals: -1, curve, signal, compare }
const place = { row: 4, column: 'c2' }

test('good analysis requests pass and keep their values', () => {
  const good = {
    run_analysis: { analysis, without: [place] },
    move_analysis: { analysis, table },
    add_analysis: { name: 'Stiffness', analysis },
    change_analysis: { analysis: table, changes: { name: 'Stiffness', decimals: 2, curve: { order: 4 }, signal: { added: [] }, compare: { test: 'kruskal', control: '' } } },
    remove_analysis: { analysis: table },
    exclude_values: { table, cells: [place], reason: 'It slipped' },
    put_back_values: { table, cells: [place] },
    exclude_points: { analysis, key: '=Gel B', reason: 'It slipped' },
    graphs_for_line: { analysis: table },
    sheet_from_results: { analysis: table },
  }
  for (const [name, values] of Object.entries(good)) {
    assert.deepEqual(check(name, values), values)
    refuses(name, { ...values, path: 'C:/secret' })
  }
  assert.deepEqual(check('run_analysis', { analysis }).analysis, analysis)
  assert.deepEqual(checkResultsCopy({ analysis: table }), { analysis: table })
  assert.deepEqual(checkResultsExport({ analysis: table, name: 'Fit' }), { analysis: table, name: 'Fit' })
})

test('strange analysis requests are refused', () => {
  for (const wrong of [{ kind: 'eval' }, { table: '../x' }, { ys: ['B'] }, { ys: 'c2' }, { x: 'x' }, { range: 'some' }, { start: NaN }, { end: Infinity }, { percent: 1 }, { gap: '' }, { decimals: 1.5 }, { decimals: -2 }, { more: 1 }]) {
    refuses('run_analysis', { analysis: { ...analysis, ...wrong } })
    refuses('change_analysis', { analysis: table, changes: wrong })
  }
  for (const wrong of [{ function: 'eval' }, { order: 7 }, { equation: 'x'.repeat(1001) }, { weights: 1 }, { more: 1 }, { parameters: [{ name: 'A' }] }, { parameters: [{ ...parameter, name: '__proto__' }] }, { parameters: [{ ...parameter, start: NaN }] }, { parameters: Array(51).fill(parameter) }]) {
    refuses('run_analysis', { analysis: { ...analysis, curve: { ...curve, ...wrong } } })
    refuses('change_analysis', { analysis: table, changes: { curve: wrong } })
  }
  for (const wrong of [{ smoothing: 'more' }, { width: 1 }, { width: 5.5 }, { order: 5 }, { baseline: '' }, { stiffness: 2 }, { knots: [{ curve: 'c2', x: 1 }] }, { least: 101 }, { apart: -1 }, { shape: 'voigt' }, { added: [{ curve: '../x', x: 1 }] }, { removed: Array(501).fill({ curve: 'c2', x: 1 }) }]) {
    refuses('run_analysis', { analysis: { ...analysis, signal: { ...signal, ...wrong } } })
    refuses('change_analysis', { analysis: table, changes: { signal: wrong } })
  }
  for (const wrong of [{ question: 'best' }, { test: 'auto' }, { groups: ['../x'] }, { groups: '=A' }, { groups: Array(101).fill('c2') }, { number: NaN }, { second: 'x' }, { side: 'both' }, { squares: 4 }, { squares: 1.5 }, { pairs: '' }, { control: 'Gel A' }, { cells: 'all' }, { correction: 'auto' }, { more: 1 }]) {
    refuses('run_analysis', { analysis: { ...analysis, compare: { ...compare, ...wrong } } })
    refuses('change_analysis', { analysis: table, changes: { compare: wrong } })
  }
  const { ys: _ys, ...withoutYs } = analysis
  refuses('add_analysis', { name: 'Fit', analysis: withoutYs })
  for (const cells of [[], [{ row: -1, column: 'c2' }], [{ row: 1.5, column: 'c2' }], [{ row: 1 }], [{ ...place, value: 1 }], Array(10_001).fill(place)]) {
    refuses('exclude_values', { table, cells, reason: 'x' })
    refuses('put_back_values', { table, cells })
  }
  refuses('exclude_values', { table, cells: [place], reason: 'a'.repeat(1001) })
  refuses('exclude_points', { analysis, key: '../x', reason: 'x' })
  assert.throws(() => checkResultsCopy({ analysis: 'bad' }), /not allowed/)
  assert.equal(checkTextCopy('\\meanA{}'), '\\meanA{}')
  for (const bad of [{}, null, 5, 'x'.repeat(20_001)]) assert.throws(() => checkTextCopy(bad), /not allowed/)
  assert.throws(() => checkResultsExport({ analysis: table, name: 'Fit', path: 'C:/' }), /not allowed/)
})

const figure = 'fedcba987654'
const panel = { graph: '112233445566', changes: { kind: 'scatter', styles: { c2: { color: '#112233' } } } }
const emptyPanel = { graph: '', changes: {} }
const panels = [panel, emptyPanel, emptyPanel, emptyPanel, emptyPanel, emptyPanel]
const figureChanges = {
  font: 'Arial', size: 9, letters: '(a)', colors: 'safe', layout: 'two', width: 170, panel_height: 55, gap: 8,
  align: true, share_x: false, caption: 'Figure 1.', panels,
}
const box = { left: 10, top: 12, width: 50, height: 35 }
const lines = { color: '#000000', width: 0.5, ends: [[10, 12, 60, 12]] }
const markText = { x: 12, y: 14, text: 'Time (s)', size: 9, color: '#111111', bold: false, align: 'middle', turn: 'none' }
const legend = { box: { left: 40, top: 15, width: 18, height: 10 }, keys: [{ curve: 'c2', left: 41, right: 46, y: 18 }], texts: [markText] }
const marks = {
  panels: [{ place: 0, plot: box, bar_width: 3, grid: lines, frame: lines, marks: lines, legend, texts: [markText] }],
  texts: [markText],
}

test('good page, export and style requests pass and keep their values', () => {
  assert.deepEqual(check('add_figure', { name: 'Fig 1', changes: figureChanges }), { name: 'Fig 1', changes: figureChanges })
  const renamed = { figure, changes: { ...figureChanges, name: 'Renamed' } }
  assert.deepEqual(check('change_figure', renamed), renamed)
  const boxEdit = { figure, place: 2, changes: { kind: 'violin', boxes: { mean: true }, marks: { text: 'p' } } }
  assert.deepEqual(check('change_panel', boxEdit), boxEdit)
  refuses('change_panel', { figure, place: 2, changes: { second: 'c2' } })
  const panelEdit = { figure, place: 2, changes: { legend: false, y_axis: { low: 0 } } }
  assert.deepEqual(check('change_panel', panelEdit), panelEdit)
  assert.deepEqual(check('change_panel', { figure, place: 5, changes: null }), { figure, place: 5, changes: null })
  assert.deepEqual(check('remove_figure', { figure }), { figure })
  assert.deepEqual(check('draw_figure', { figure, width: 0 }), { figure, width: 0 })
  assert.deepEqual(check('draw_figure', { figure, width: 170 }), { figure, width: 170 })
  const finalRequest = { figure, width: 170, marks, dpi: 300, transparent: false }
  assert.deepEqual(check('final_figure', finalRequest), finalRequest)

  assert.deepEqual(checkFigureNames({ folder: 0, names: ['Fig 1.png'] }), { folder: 0, names: ['Fig 1.png'] })
  const exportRequest = {
    folder: 1, dpi: 600, transparent: true, svg_text: false, old: 'ask',
    figures: [{ figure, width: 170, name: 'Fig 1', marks, kinds: ['pdf', 'png'] }],
  }
  assert.deepEqual(checkFigureFiles(exportRequest), exportRequest)
  assert.deepEqual(checkSheetExport({ table, name: 'Tensile' }), { table, name: 'Tensile' })
  const pageStyle = { name: 'Nature', font: 'Arial', size: 8, letters: '(a)', colors: 'safe' }
  assert.deepEqual(checkPageStyle(pageStyle), pageStyle)
})

test('bad page requests are refused', () => {
  refuses('add_figure', { name: 'Fig', changes: {}, extra: 1 })
  refuses('add_figure', { name: 5, changes: {} })
  refuses('add_figure', { name: 'a'.repeat(1001), changes: {} })

  for (const wrong of [
    { secret: true }, { align: 'yes' }, { font: 'Helvetica' }, { letters: 'b' }, { colors: 'rgb' }, { layout: 'grid' },
    { width: NaN }, { width: Infinity }, { panel_height: -Infinity }, { gap: NaN }, { name: 'a'.repeat(1001) },
    { caption: 'a'.repeat(10_001) }, { panels: [...panels, emptyPanel] }, { panels: panels.slice(0, 5) },
    { panels: [{ graph: '../bad', changes: {} }, ...panels.slice(1)] },
  ]) refuses('change_figure', { figure, changes: wrong })

  refuses('change_panel', { figure, place: -1, changes: null })
  refuses('change_panel', { figure, place: 6, changes: {} })
  refuses('change_panel', { figure, place: 1.5, changes: null })
  refuses('change_panel', { figure, place: '0', changes: {} })
  refuses('change_panel', { figure, place: 0, changes: [] })
  refuses('change_panel', { figure, place: 0, changes: { table } })
  refuses('change_panel', { figure, place: 0, changes: { page: { width: 10 } } })

  for (const wrongId of ['../secret', '', '0123456789AB', `${figure}\n`, null, 12]) {
    refuses('change_figure', { figure: wrongId, changes: {} })
    refuses('change_panel', { figure: wrongId, place: 0, changes: null })
    refuses('remove_figure', { figure: wrongId })
    refuses('draw_figure', { figure: wrongId, width: 170 })
    refuses('final_figure', { figure: wrongId, width: 170, marks, dpi: 300, transparent: false })
  }

  refuses('remove_figure', { figure, force: true })
  for (const width of [-0.1, 300.1, NaN, Infinity, '170']) {
    refuses('draw_figure', { figure, width })
    refuses('final_figure', { figure, width, marks, dpi: 300, transparent: false })
  }
  for (const dpi of [49, 601, 150.5, NaN, '300']) {
    refuses('final_figure', { figure, width: 170, marks, dpi, transparent: false })
  }
  refuses('final_figure', { figure, width: 170, marks, dpi: 300, transparent: 'no' })
  refuses('final_figure', { figure, width: 170, marks, dpi: 300, transparent: false, path: 'C:/secret' })
})

test('bad marks in final_figure are refused', () => {
  const basePanel = marks.panels[0]
  const badMarks = [
    null,
    { panels: [] },
    { ...marks, extra: 1 },
    { ...marks, panels: Array(7).fill(basePanel) },
    { ...marks, panels: [{ ...basePanel, place: -1 }] },
    { ...marks, panels: [{ ...basePanel, place: 6 }] },
    { ...marks, panels: [{ ...basePanel, plot: { left: 0, top: 0, width: 10 } }] },
    { ...marks, panels: [{ ...basePanel, plot: { ...box, left: NaN } }] },
    { ...marks, panels: [{ ...basePanel, plot: { ...box, width: Infinity } }] },
    { ...marks, panels: [{ ...basePanel, bar_width: -Infinity }] },
    { ...marks, panels: [{ ...basePanel, grid: { ...lines, width: NaN } }] },
    { ...marks, panels: [{ ...basePanel, grid: { ...lines, ends: [[1, 2, 3]] } }] },
    { ...marks, panels: [{ ...basePanel, grid: { ...lines, ends: [[0, 0, Infinity, 1]] } }] },
    { ...marks, panels: [{ ...basePanel, legend: { ...legend, keys: [{ curve: 'evil', left: 0, right: 1, y: 2 }] } }] },
    { ...marks, panels: [{ ...basePanel, texts: Array(5001).fill(markText) }] },
    { ...marks, texts: Array(5001).fill(markText) },
    { ...marks, texts: [{ ...markText, text: 'a'.repeat(1001) }] },
    { ...marks, texts: [{ ...markText, x: NaN }] },
    { ...marks, texts: [{ ...markText, size: Infinity }] },
    { ...marks, texts: [{ ...markText, align: 'center' }] },
    { ...marks, texts: [{ ...markText, turn: 'left' }] },
  ]
  for (const wrong of badMarks) refuses('final_figure', { figure, width: 170, marks: wrong, dpi: 300, transparent: false })
})

test('bad export and style checks are refused', () => {
  assert.throws(() => checkFigureNames({ folder: -1, names: [] }), /not allowed/)
  assert.throws(() => checkFigureNames({ folder: 0, names: ['a'.repeat(301)] }), /not allowed/)
  assert.throws(() => checkFigureNames({ folder: 0, names: [], path: 'C:/' }), /not allowed/)

  const baseFigure = { figure, width: 170, name: 'Fig 1', marks, kinds: ['png'] }
  const baseFiles = { folder: 0, dpi: 300, transparent: false, svg_text: true, old: 'keep', figures: [baseFigure] }
  for (const bad of [
    { folder: -1 }, { dpi: 49 }, { dpi: 1201 }, { dpi: 150.5 }, { old: 'overwrite' }, { figures: [] }, { path: 'C:/' },
    { figures: [{ ...baseFigure, width: -1 }] }, { figures: [{ ...baseFigure, width: 301 }] },
    { figures: [{ ...baseFigure, name: 'a'.repeat(201) }] }, { figures: [{ ...baseFigure, kinds: [] }] }, { figures: [{ ...baseFigure, kinds: ['jpg'] }] },
  ]) assert.throws(() => checkFigureFiles({ ...baseFiles, ...bad }), /not allowed/)

  assert.throws(() => checkSheetExport({ table: 'bad', name: 'Sheet' }), /not allowed/)
  assert.throws(() => checkSheetExport({ table, name: 'a'.repeat(1001) }), /not allowed/)
  assert.throws(() => checkSheetExport({ table, name: 'Sheet', path: 'C:/' }), /not allowed/)

  const baseStyle = { name: 'Paper', font: 'Arial', size: 9, letters: 'a', colors: 'own' }
  for (const bad of [{ name: 'a'.repeat(61) }, { font: 'Courier' }, { size: 3.9 }, { size: 36.1 }, { size: NaN }, { letters: '1' }, { colors: 'cmyk' }, { extra: 1 }]) {
    assert.throws(() => checkPageStyle({ ...baseStyle, ...bad }), /not allowed/)
  }
})

test('a file name never leads to another folder', () => {
  for (const name of ['a/b', 'a\\b', '../secret', 'bad\x00name', 'bad\nname']) {
    assert.throws(() => checkFigureNames({ folder: 0, names: [name] }), /not allowed/)
    assert.throws(() => checkFigureFiles({
      folder: 0, dpi: 300, transparent: false, svg_text: true, old: 'ask', figures: [{ figure, width: 170, name, marks, kinds: ['png'] }],
    }), /not allowed/)
  }
})
