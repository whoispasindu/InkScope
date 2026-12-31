import assert from 'node:assert/strict'
import { test } from 'node:test'
import { exportPlan } from '../../src/export/exportPlan.ts'
import { figureFacts } from '../../src/export/figureFacts.ts'
import { defaultFileName, fileNameError } from '../../src/export/fileNames.ts'
import { filesToMake, pixelsOf, typesOf } from '../../src/export/filesToMake.ts'
import { layoutPage, pageMarks } from '../../src/shared/figure/pageLayout.ts'
import { makeAxis, makeCurve, makeDrawing, makeFigure, makePanel, makeSettings, makeStyle } from './makeGraph.js'

function makeChoices(overrides = {}) {
  const items = overrides.items ?? [
    { id: 'f1', name: 'Figure 1', isPage: true, icon: 'layout', color: 'var(--icon-purple)', label: '2 panels', ownWidth: 180, ownHeight: null },
    { id: 'g1', name: 'Graph 1', isPage: false, icon: 'both', color: 'var(--icon-blue)', label: 'Line and symbol', ownWidth: 120, ownHeight: 84 },
  ]
  const names = overrides.names ?? {}
  const widths = overrides.widths ?? {}
  return {
    openId: items[0]?.id ?? '',
    ticked: { f1: true, g1: false },
    types: typesOf(['pdf']),
    dpi: 600,
    transparent: false,
    svgText: true,
    csv: false,
    widths,
    names,
    folder: { id: 0, text: 'Project › figures' },
    items,
    openItem: items[0] ?? null,
    set: () => {},
    toggleTicked: () => {},
    toggleType: () => {},
    usePdfOnly: () => {},
    setWidth: () => {},
    setName: () => {},
    saveInProject: () => {},
    widthOf: (id) => widths[id] ?? 0,
    nameOf: (id) => names[id] ?? items.find((item) => item.id === id)?.name ?? '',
    ...overrides,
  }
}

test('defaultFileName turns strange titles into valid file names', () => {
  const strangeTitles = [
    '',
    ' ',
    '   ',
    '.',
    '..',
    '...',
    ' . . . ',
    'CON',
    'con',
    'PRN',
    'aux',
    'NUL',
    'com1',
    'com1.x',
    'COM9.csv',
    'lpt1',
    'LPT3.pdf',
    'con.a.b',
    '  CON  ',
    'com1.   ',
    'CON\n',
    'a<b>c:d"e/f\\g|h?i*j',
    '???',
    'a/b\\c:d',
    '\u0000',
    '\u0007bell',
    'line1\nline2',
    'tab\there',
    '\u001f\u007f',
    'a\u0085b',
    'Figure 1...',
    'Figure 1 . . ',
    'plot. ',
    'x'.repeat(120),
    'a/b'.repeat(60),
    'a'.repeat(79) + '...',
    ' '.repeat(90) + 'Title',
    'График α-β',
    '図1',
    '데이터_1',
    'Δσ curve',
    'résumé',
    '中文标题',
    'Ελληνικά',
    '📈'.repeat(50),
    'a' + '📈'.repeat(50),
    '.hidden',
  ]

  assert.ok(strangeTitles.length >= 40)
  assert.equal(defaultFileName('...'), 'Figure')
  assert.equal(defaultFileName(' . . '), 'Figure')
  assert.equal(defaultFileName('CON'), '_CON')
  assert.equal(defaultFileName('com1.x'), '_com1.x')

  for (const title of strangeTitles) {
    const name = defaultFileName(title)
    assert.equal(fileNameError(name, []), '', `defaultFileName(${JSON.stringify(title)}) gave bad name ${JSON.stringify(name)}`)
  }
})

test('fileNameError returns each error sentence and catches names differing only in capitals', () => {
  assert.equal(fileNameError('   ', []), 'Type a file name.')
  assert.equal(fileNameError('a:b', []), 'File names cannot contain :')
  assert.equal(fileNameError('a\u0007b', []), 'This name has a hidden letter. Type it again.')
  assert.equal(fileNameError('plot.', []), 'File names cannot end with a full stop.')
  assert.equal(fileNameError('a'.repeat(101), []), 'File names cannot be longer than 100 letters.')
  assert.equal(fileNameError('CON', []), 'Windows does not allow this name.')
  assert.equal(fileNameError('Figure 1', ['figure 1']), 'Another figure already uses this name.')
  assert.equal(fileNameError('Figure 1', ['Figure 2']), '')
})

test('pixelsOf converts millimetres at dpi into rounded pixels', () => {
  assert.equal(pixelsOf(85, 600), 2008)
  assert.equal(pixelsOf(180, 300), 2126)
})

test('filesToMake keeps figure and kind order, skips unticked figures, pairs csv with a figure type, and sets row texts', () => {
  const items = [
    { id: 'f1', name: 'Figure 1', isPage: true, icon: 'layout', color: 'var(--icon-purple)', label: '2 panels', ownWidth: 180, ownHeight: null },
    { id: 'g1', name: 'Graph 1', isPage: false, icon: 'both', color: 'var(--icon-blue)', label: 'Line and symbol', ownWidth: 120, ownHeight: 84 },
    { id: 'g2', name: 'Graph 2', isPage: false, icon: 'line', color: 'var(--icon-blue)', label: 'Line', ownWidth: 100, ownHeight: 70 },
  ]
  const drawn = (id) => (id === 'f1' ? makeFigure({ id: 'f1', width: 180, height: 120 }) : null)

  assert.deepEqual(
    filesToMake(makeChoices({ items, ticked: { f1: true, g1: false, g2: true }, types: typesOf([]), csv: true }), drawn),
    [],
  )

  const files = filesToMake(
    makeChoices({
      items,
      ticked: { f1: true, g1: false, g2: true },
      types: typesOf(['tiff', 'pdf', 'png', 'svg']),
      csv: true,
    }),
    drawn,
  )
  assert.deepEqual(
    files.map((f) => f.name),
    [
      'Figure 1.pdf', 'Figure 1.svg', 'Figure 1.png', 'Figure 1.tiff', 'Figure 1_data.csv',
      'Graph 2.pdf', 'Graph 2.svg', 'Graph 2.png', 'Graph 2.tiff', 'Graph 2_data.csv',
    ],
  )

  const graphFiles = filesToMake(
    makeChoices({
      items,
      ticked: { f1: false, g1: true, g2: false },
      types: typesOf(['pdf', 'svg', 'png', 'tiff']),
      csv: true,
    }),
    drawn,
  )
  const byKind = Object.fromEntries(graphFiles.map((f) => [f.kind, f]))
  assert.deepEqual(byKind.pdf, {
    figureId: 'g1', from: 'Graph 1', kind: 'pdf', name: 'Graph 1.pdf',
    paper: '120 × 84 mm', pixels: 'Sharp at any size', background: 'White', text: 'Text', info: '120 × 84 mm',
  })
  assert.deepEqual(byKind.svg, {
    figureId: 'g1', from: 'Graph 1', kind: 'svg', name: 'Graph 1.svg',
    paper: '120 × 84 mm', pixels: 'Sharp at any size', background: 'White', text: 'Text', info: '120 × 84 mm',
  })
  assert.deepEqual(byKind.png, {
    figureId: 'g1', from: 'Graph 1', kind: 'png', name: 'Graph 1.png',
    paper: '120 × 84 mm', pixels: '2,835 × 1,984', background: 'White', text: 'Pixels', info: '2,835 × 1,984 px',
  })
  assert.deepEqual(byKind.tiff, {
    figureId: 'g1', from: 'Graph 1', kind: 'tiff', name: 'Graph 1.tiff',
    paper: '120 × 84 mm', pixels: '2,835 × 1,984', background: 'White', text: 'Pixels', info: '2,835 × 1,984 px',
  })
  assert.deepEqual(byKind.csv, {
    figureId: 'g1', from: 'Graph 1', kind: 'csv', name: 'Graph 1_data.csv',
    paper: '–', pixels: '–', background: '–', text: '–', info: 'Numbers',
  })

  const shapesTransparent = filesToMake(
    makeChoices({
      items,
      ticked: { f1: false, g1: true, g2: false },
      types: typesOf(['pdf', 'svg']),
      transparent: true,
      svgText: false,
    }),
    drawn,
  )
  assert.equal(shapesTransparent[0].background, 'Transparent')
  assert.equal(shapesTransparent[0].text, 'Text')
  assert.equal(shapesTransparent[1].background, 'Transparent')
  assert.equal(shapesTransparent[1].text, 'Shapes')
})

test('exportPlan returns null request when blocked and FigureExport without old when ready', () => {
  const figure = makeFigure({ id: 'f1', width: 180, height: 120 })
  const layout = layoutPage(figure)
  const marks = pageMarks(figure, layout)
  const prepared = { f1: { key: 'k', figure, layout, marks, problem: '' } }
  const fresh = { prepared, busy: false, isFresh: () => true }

  assert.equal(exportPlan(makeChoices({ types: typesOf([]), csv: true }), fresh).request, null)
  assert.equal(exportPlan(makeChoices({ ticked: { f1: false, g1: false } }), fresh).request, null)
  assert.equal(exportPlan(makeChoices({ names: { f1: 'bad?' } }), fresh).request, null)
  assert.equal(exportPlan(makeChoices(), { prepared, busy: true, isFresh: () => false }).request, null)

  const plan = exportPlan(makeChoices({ names: { f1: '  My Figure  ' } }), fresh)
  assert.ok(plan.request !== null)
  assert.equal('old' in plan.request, false)
  assert.deepEqual(Object.keys(plan.request).sort(), ['dpi', 'figures', 'folder', 'svg_text', 'transparent'])
  assert.deepEqual(Object.keys(plan.request.figures[0]).sort(), ['figure', 'kinds', 'marks', 'name', 'width'])
  assert.equal(plan.request.figures[0].name, 'My Figure')
})

test('figureFacts reports smallest text with superscript, thinnest line and number of shown colors', () => {
  const settings = makeSettings({
    kind: 'both',
    grid: true,
    errors: { show: 'sd', band: false, cap: 1.5, width: 0.4 },
    page: { width: 120, height: 84, font: 'Arial', size: 10 },
  })
  const drawing = makeDrawing({
    x_axis: makeAxis({ title: 'Area (mm^2)' }),
    errors_from: 'columns',
    curves: [
      makeCurve({ key: 'c2', style: makeStyle({ color: '#087AFF', width: 1.2, show: true }) }),
      makeCurve({ key: 'c3', style: makeStyle({ color: '#087aff', width: 0.8, show: true }) }),
      makeCurve({ key: 'c4', style: makeStyle({ color: '#f0523a', width: 0.2, show: false }) }),
      makeCurve({ key: 'c5', style: makeStyle({ color: '#11aa22', width: 0.9, show: true }) }),
    ],
  })
  const figure = makeFigure({
    width: 120,
    height: 84,
    size: 10,
    panels: [makePanel({ width: 120, height: 84, settings, drawing })],
  })
  const marks = pageMarks(figure, layoutPage(figure))
  const facts = Object.fromEntries(figureFacts(figure, marks, 600))

  assert.equal(facts.Size, '120 × 84 mm')
  assert.equal(facts.Panels, '1')
  assert.equal(facts.Font, 'Arial')
  assert.equal(facts.Text, '10 pt')
  assert.equal(facts['Smallest text'], '7.2 pt')
  assert.equal(facts['Thinnest line'], '0.4 pt')
  assert.equal(facts.Colors, '2')
  assert.equal(facts['Pixels at 600 dpi'], '2,835 × 1,984')
})
