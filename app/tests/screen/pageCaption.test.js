import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bareTag, expectedSize, panelTag } from '../../src/page/layouts.ts'
import { pageCaption } from '../../src/page/pageCaption.ts'
import { onlyPanelChanges } from '../../src/page/usePanelEditor.ts'
import { makeCurve, makeDrawing, makeFigure, makePanel, makeSettings, makeStyle } from './makeGraph.js'

test('pageCaption handles empty pages, shared notes, different notes and hidden curves', () => {
  const empty = makeFigure({ panels: [makePanel({ graph: '', settings: null, drawing: null })] })
  assert.equal(pageCaption(empty), '')

  const shared = makeFigure({
    name: 'Figure 1.',
    panels: [
      makePanel({
        letter: 'a',
        name: 'Stress',
        settings: makeSettings({ kind: 'scatter' }),
        drawing: makeDrawing({ curves: [makeCurve({ key: 'c2', name: 'Sample A' }), makeCurve({ key: 'c3', name: 'Sample B' })] }),
      }),
      makePanel({
        letter: '(b)',
        name: 'Strain',
        settings: makeSettings({ kind: 'scatter' }),
        drawing: makeDrawing({ curves: [makeCurve({ key: 'c2', name: 'Sample C' })] }),
      }),
    ],
  })
  assert.equal(
    pageCaption(shared),
    'Figure 1. (a) Stress: Sample A and Sample B. (b) Strain: Sample C. Each point is one row of the table.',
  )

  const different = makeFigure({
    name: 'Figure 1',
    panels: [
      makePanel({
        letter: 'a',
        name: 'Stress',
        settings: makeSettings({ kind: 'scatter' }),
        drawing: makeDrawing({ curves: [makeCurve({ key: 'c2', name: 'Sample A' })] }),
      }),
      makePanel({
        letter: 'b',
        name: 'Spread',
        settings: makeSettings({ kind: 'histogram' }),
        drawing: makeDrawing({
          bars: { start: 0, width: 10, counts: [2, 3], auto_count: 2 },
          curves: [makeCurve({ key: 'c2', name: 'Sample B' })],
        }),
      }),
    ],
  })
  assert.equal(
    pageCaption(different),
    'Figure 1. (a) Stress: Sample A. Each point is one row of the table. (b) Spread: Sample B. Bars show the number of rows in each range (n = 5).',
  )

  const hidden = makeFigure({
    name: 'Figure 1',
    panels: [
      makePanel({
        letter: 'a',
        name: 'Graph 1',
        settings: makeSettings({ kind: 'scatter', styles: { c3: makeStyle({ show: false }) } }),
        drawing: makeDrawing({
          curves: [
            makeCurve({ key: 'c2', name: 'Alpha' }),
            makeCurve({ key: 'c3', name: 'Beta' }),
            makeCurve({ key: 'c4', name: 'Gamma' }),
          ],
        }),
      }),
    ],
  })
  assert.equal(pageCaption(hidden), 'Figure 1. (a) Graph 1: Alpha and Gamma. Each point is one row of the table.')
})

test('expectedSize computes page height from layout rows, panel height and gap', () => {
  const base = { font: 'Arial', size: 9, letters: 'a', colors: 'own', align: true, share_x: true, caption: null, panels: [] }
  assert.deepEqual(expectedSize({ ...base, layout: 'two', width: 180, panel_height: 60, gap: 8 }), { width: 180, height: 60 })
  assert.deepEqual(expectedSize({ ...base, layout: 'stack', width: 90, panel_height: 60, gap: 8 }), { width: 90, height: 128 })
  assert.deepEqual(expectedSize({ ...base, layout: 'top', width: 180, panel_height: 50, gap: 6 }), { width: 180, height: 106 })
  assert.deepEqual(expectedSize({ ...base, layout: 'six', width: 180, panel_height: 50, gap: 6 }), { width: 180, height: 162 })
})

test('bareTag and panelTag format letters and numbers', () => {
  assert.equal(bareTag('a', 0), 'a')
  assert.equal(bareTag('A', 2), 'C')
  assert.equal(bareTag('(a)', 1), 'b')
  assert.equal(bareTag('none', 0), '1')

  assert.equal(panelTag('a', 0), 'a')
  assert.equal(panelTag('A', 2), 'C')
  assert.equal(panelTag('(a)', 1), '(b)')
  assert.equal(panelTag('none', 0), '1')
})

test('onlyPanelChanges keeps panel-level settings and drops graph-only keys', () => {
  const filtered = onlyPanelChanges({
    kind: 'line',
    grid: true,
    legend: false,
    ticks: 'outside',
    x_axis: { title: 'X' },
    styles: { c2: { color: '#000000' } },
    name: 'Other',
    table: 't2',
    x: 'c9',
    ys: ['c8'],
    right: ['c8'],
    group: 'g',
    same_x: 'mean',
    offset: 20,
    bands: [['c2', 'c3']],
    page: { width: 100 },
    notes: [{ x: 1, y: 2, text: 'hi' }],
  })
  assert.deepEqual(filtered, {
    kind: 'line',
    grid: true,
    legend: false,
    ticks: 'outside',
    x_axis: { title: 'X' },
    styles: { c2: { color: '#000000' } },
  })
})
