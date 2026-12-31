import assert from 'node:assert/strict'
import { test } from 'node:test'
import { exportChecks, exportGoodText } from '../../src/export/exportChecks.ts'
import { typesOf } from '../../src/export/filesToMake.ts'
import { layoutPage } from '../../src/shared/figure/pageLayout.ts'
import { makeFigure, makePanel, makeSettings } from './makeGraph.js'

function goodInput(overrides = {}) {
  const figure = makeFigure({ id: 'f1', name: 'Figure 1', width: 180, height: 120, size: 9 })
  const layout = layoutPage(figure)
  return {
    ticked: [{ id: 'f1', name: 'Figure 1', nameError: '', figure, layout, problem: '' }],
    types: typesOf(['pdf']),
    dpi: 600,
    transparent: false,
    openId: 'f1',
    openFigure: figure,
    openFinal: null,
    pane: 'figure',
    showLeft: true,
    showRight: true,
    ...overrides,
  }
}

test('exportChecks returns no warnings for a good export', () => {
  assert.deepEqual(exportChecks(goodInput()), [])
})

test('exportChecks reports each warning with its action', () => {
  assert.deepEqual(exportChecks(goodInput({ ticked: [], showLeft: false })), [
    { text: 'Tick at least one figure on the left.', action: { id: 'show-figures', text: 'Show the figures' } },
  ])
  assert.deepEqual(exportChecks(goodInput({ ticked: [], showLeft: true })), [
    { text: 'Tick at least one figure on the left.' },
  ])

  assert.deepEqual(exportChecks(goodInput({ types: typesOf([]) })), [
    { text: 'Choose at least one file type.', action: { id: 'use-pdf', text: 'Use PDF' } },
  ])

  assert.deepEqual(
    exportChecks(goodInput({ ticked: [{ id: 'f1', name: 'Figure 1', nameError: '', figure: null, layout: null, problem: 'Choose a Y column.' }] })),
    [{ text: 'Choose a Y column.' }],
  )

  const smallFigure = makeFigure({
    id: 'f1',
    width: 90,
    height: 60,
    panels: [makePanel({ width: 30, height: 25, settings: makeSettings({ page: { width: 30, height: 25, font: 'Arial', size: 9 } }) })],
  })
  assert.deepEqual(
    exportChecks(goodInput({ ticked: [{ id: 'f1', name: 'Figure 1', nameError: '', figure: smallFigure, layout: layoutPage(smallFigure), problem: '' }] })),
    [{ text: 'Little space is left for the data in this graph.', action: { id: 'use-180', text: 'Use 180 mm width', figureId: 'f1' } }],
  )

  assert.deepEqual(
    exportChecks(goodInput({ ticked: [{ ...goodInput().ticked[0], nameError: 'Type a file name.' }] })),
    [{ text: 'Figure 1: type a file name.', action: { id: 'show-name', text: 'Show it', figureId: 'f1' } }],
  )
  assert.deepEqual(
    exportChecks(goodInput({ pane: 'files', showRight: true, ticked: [{ ...goodInput().ticked[0], nameError: 'Windows does not allow this name.' }] })),
    [{ text: 'Figure 1: Windows does not allow this name.' }],
  )

  assert.deepEqual(exportChecks(goodInput({ types: typesOf(['png']), dpi: 150 })), [
    { text: '150 dpi is fine for a screen, but it looks rough on paper.', action: { id: 'use-600-dpi', text: 'Use 600 dpi' } },
  ])

  assert.deepEqual(exportChecks(goodInput({ types: typesOf(['tiff']), transparent: true })), [
    { text: 'Many programs show a transparent TIFF with a black background.', action: { id: 'use-white', text: 'Use white' } },
  ])

  const largeFigure = makeFigure({ id: 'f1', width: 180, height: 150 })
  assert.deepEqual(
    exportChecks(
      goodInput({
        types: typesOf(['tiff']),
        dpi: 1200,
        ticked: [{ id: 'f1', name: 'Figure 1', nameError: '', figure: largeFigure, layout: layoutPage(largeFigure), problem: '' }],
      }),
    ),
    [{ text: 'A TIFF will hold about 181 MB of pixels before compression. Check the upload limit of your journal.', action: { id: 'use-600-dpi', text: 'Use 600 dpi' } }],
  )

  assert.deepEqual(
    exportChecks(goodInput({ openFinal: { picture: '', width: 100, height: 100, font: 'Liberation Sans', cut: ['Stress (MPa)'], missing: ['Ω'] } })),
    [
      { text: '“Stress (MPa)” reaches over the edge of the page, so a part is cut off.' },
      { text: 'No font on this computer has the sign Ω. It will be an empty box in the file.' },
      { text: 'Arial is not on this computer, so the file uses Liberation Sans, which has the same widths.' },
    ],
  )

  assert.deepEqual(
    exportChecks(goodInput({ openFinal: { picture: '', width: 100, height: 100, font: 'DejaVu Sans', cut: [], missing: [] } })),
    [{ text: 'Arial is not on this computer, so the file uses DejaVu Sans.' }],
  )
})

test('exportGoodText formats the ready summary', () => {
  assert.equal(exportGoodText(null), 'Ready.')
  assert.equal(
    exportGoodText(makeFigure({ name: 'Figure 1', width: 180, height: 120.456, size: 9 })),
    'Ready. Figure 1 is 180 × 120.46 mm, with 9 pt text.',
  )
})
