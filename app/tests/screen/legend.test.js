import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layoutFigure } from '../../src/shared/figure/figureLayout.ts'
import { figureMarks } from '../../src/shared/figure/figureMarks.ts'
import { makeCurve, makeDrawing, makeSettings } from './makeGraph.js'

test('two curves of a band share one legend line only when they have the same name', () => {
  const settings = makeSettings({ bands: [['c2', 'c3']] })

  const sameDrawing = makeDrawing({
    curves: [
      makeCurve({ key: 'c2', name: 'Mean ± SD' }),
      makeCurve({ key: 'c3', name: 'Mean ± SD', y: [5, 40, 70] }),
    ],
  })
  const sameLayout = layoutFigure(settings, sameDrawing)
  assert.equal(sameLayout.legend.curves.length, 1)
  assert.equal(sameLayout.legend.names.length, 1)
  assert.equal(sameLayout.legend.curves[0].key, 'c2')
  assert.equal(sameLayout.legend.names[0], 'Mean ± SD')

  const diffDrawing = makeDrawing({
    curves: [
      makeCurve({ key: 'c2', name: 'Upper' }),
      makeCurve({ key: 'c3', name: 'Lower', y: [5, 40, 70] }),
    ],
  })
  const diffLayout = layoutFigure(settings, diffDrawing)
  assert.equal(diffLayout.legend.curves.length, 2)
  assert.equal(diffLayout.legend.names.length, 2)
  assert.deepEqual(diffLayout.legend.curves.map((c) => c.key), ['c2', 'c3'])
  assert.deepEqual(diffLayout.legend.names, ['Upper', 'Lower'])

  const marks = figureMarks(settings, diffDrawing, diffLayout)
  assert.equal(marks.legend.keys.length, 2)
  assert.equal(marks.legend.keys[0].curve, 'c2')
  assert.equal(marks.legend.keys[1].curve, 'c3')
  assert.deepEqual(marks.legend.texts.map((t) => t.text), ['Upper', 'Lower'])
  assert.ok(marks.legend.keys[0].y < marks.legend.keys[1].y)
})

test('with legend_at a long name is not shortened when it fits in the plot', () => {
  const longName = 'Sample measured at 25 degrees Celsius'
  const drawing = makeDrawing({
    curves: [makeCurve({ key: 'c2', name: longName })],
  })

  const autoLayout = layoutFigure(makeSettings({ legend_at: null }), drawing)
  assert.ok(autoLayout.legend.names[0].includes('…'))

  const placedLayout = layoutFigure(makeSettings({ legend_at: [1, 0] }), drawing)
  assert.equal(placedLayout.legend.names[0], longName)
  assert.ok(placedLayout.legend.width <= placedLayout.plot.width)
})
