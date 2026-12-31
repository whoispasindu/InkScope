import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkPage } from '../../src/shared/figure/pageChecks.ts'
import { layoutPage, pageMarks } from '../../src/shared/figure/pageLayout.ts'
import { makeAxis, makeCurve, makeDrawing, makeFigure, makePanel, makeSettings } from './makeGraph.js'

const insideBox = (x, y, box) => x >= box.x - 1e-6 && x <= box.x + box.width + 1e-6 && y >= box.y - 1e-6 && y <= box.y + box.height + 1e-6

function crowdedPanel(overrides = {}) {
  const names = ['Material Alpha', 'Material Beta', 'Material Gamma', 'Material Delta']
  return makePanel({
    width: 55,
    height: 50,
    settings: makeSettings({ kind: 'column', page: { width: 55, height: 50, font: 'Arial', size: 9 } }),
    drawing: makeDrawing({
      x_axis: makeAxis({ kind: 'names', low: -0.5, high: 3.5, ticks: names.map((text, at) => ({ at, text })) }),
      curves: names.map((name, i) => makeCurve({ key: `=${name}`, name, x: [i], y: [20 + i * 10] })),
    }),
    ...overrides,
  })
}

function smallPanel(overrides = {}) {
  return makePanel({
    width: 30,
    height: 25,
    settings: makeSettings({ page: { width: 30, height: 25, font: 'Arial', size: 9 } }),
    ...overrides,
  })
}

function coveredLegendPanel(overrides = {}) {
  return makePanel({
    settings: makeSettings({ legend_at: [1, 0], page: { width: 90, height: 60, font: 'Arial', size: 9 } }),
    drawing: makeDrawing({
      curves: [makeCurve({ x: [85, 86, 87, 88, 89], y: [85, 86, 87, 88, 89] })],
    }),
    ...overrides,
  })
}

test('aligned panels share plot left in a column and plot bottom in a row, while unaligned panels keep own margins', () => {
  const narrowY = makeAxis({ title: 'Y', ticks: [{ at: 0, text: '0' }, { at: 100, text: '1' }] })
  const wideY = makeAxis({ title: 'Y', ticks: [{ at: 0, text: '0' }, { at: 100, text: '100000' }] })
  const panels = [
    makePanel({
      x: 0, y: 0, width: 85, height: 55, column: 0, row: 0, letter: 'a',
      settings: makeSettings({ page: { width: 85, height: 55, font: 'Arial', size: 9 } }),
      drawing: makeDrawing({ x_axis: makeAxis({ title: '' }), y_axis: narrowY }),
    }),
    makePanel({
      x: 95, y: 0, width: 85, height: 55, column: 1, row: 0, letter: 'b',
      settings: makeSettings({ page: { width: 85, height: 55, font: 'Arial', size: 9 } }),
      drawing: makeDrawing({ x_axis: makeAxis({ title: 'Time (s)' }), y_axis: narrowY }),
    }),
    makePanel({
      x: 0, y: 65, width: 85, height: 55, column: 0, row: 1, letter: 'c',
      settings: makeSettings({ page: { width: 85, height: 55, font: 'Arial', size: 9 } }),
      drawing: makeDrawing({ x_axis: makeAxis({ title: 'Time (s)' }), y_axis: wideY }),
    }),
  ]

  const aligned = layoutPage(makeFigure({ align: true, panels }))
  assert.equal(aligned.panels[0].plot.left, aligned.panels[2].plot.left)
  assert.equal(aligned.panels[0].plot.top + aligned.panels[0].plot.height, aligned.panels[1].plot.top + aligned.panels[1].plot.height)

  const unaligned = layoutPage(makeFigure({ align: false, panels }))
  assert.ok(unaligned.panels[0].plot.left < unaligned.panels[2].plot.left)
  assert.ok(unaligned.panels[0].plot.top + unaligned.panels[0].plot.height > unaligned.panels[1].plot.top + unaligned.panels[1].plot.height)
})

test('a panel with x_hidden drops X tick texts and X title and leaves more plot height', () => {
  const drawing = makeDrawing({
    x_axis: makeAxis({
      title: 'Time (s)',
      low: 101,
      high: 103,
      ticks: [{ at: 101, text: '101' }, { at: 102, text: '102' }, { at: 103, text: '103' }],
    }),
  })
  const shownFig = makeFigure({ panels: [makePanel({ x_hidden: false, drawing })] })
  const hiddenFig = makeFigure({ panels: [makePanel({ x_hidden: true, drawing })] })

  const shownLayout = layoutPage(shownFig)
  const hiddenLayout = layoutPage(hiddenFig)
  const hiddenMarks = pageMarks(hiddenFig, hiddenLayout)

  assert.deepEqual(hiddenLayout.panels[0].xTicks, [])
  assert.equal(hiddenLayout.panels[0].titles.x, '')
  const texts = hiddenMarks.panels[0].texts.map((t) => t.text)
  for (const forbidden of ['Time (s)', '101', '102', '103']) {
    assert.ok(!texts.includes(forbidden))
  }
  assert.ok(hiddenLayout.panels[0].plot.height > shownLayout.panels[0].plot.height)
})

test('every mark of a panel stays inside its box, letters sit at top left, and empty panels have no marks', () => {
  const figure = makeFigure({
    panels: [
      makePanel({
        x: 0, y: 0, width: 85, height: 55, column: 0, row: 0, letter: 'a',
        settings: makeSettings({
          grid: true,
          ticks: 'outside',
          notes: [{ x: 40, y: 20, text: 'Note' }],
          page: { width: 85, height: 55, font: 'Arial', size: 9 },
        }),
      }),
      makePanel({
        x: 95, y: 0, width: 85, height: 55, column: 1, row: 0, letter: '',
        settings: makeSettings({ page: { width: 85, height: 55, font: 'Arial', size: 9 } }),
      }),
      makePanel({
        x: 0, y: 65, width: 85, height: 55, column: 0, row: 1, letter: 'c',
        graph: '', name: '', settings: null, drawing: null,
      }),
    ],
  })

  const layout = layoutPage(figure)
  const marks = pageMarks(figure, layout)

  assert.equal(layout.panels[2], null)
  assert.deepEqual(marks.panels.map((p) => p.place), [0, 1])

  for (const panelMarks of marks.panels) {
    const box = figure.panels[panelMarks.place]
    const { plot, grid, frame, legend, texts } = panelMarks
    assert.ok(insideBox(plot.left, plot.top, box))
    assert.ok(insideBox(plot.left + plot.width, plot.top + plot.height, box))
    for (const [x1, y1, x2, y2] of [...grid.ends, ...frame.ends]) {
      assert.ok(insideBox(x1, y1, box) && insideBox(x2, y2, box))
    }
    for (const text of texts) {
      assert.ok(insideBox(text.x, text.y, box))
    }
    assert.ok(legend !== null)
    assert.ok(insideBox(legend.box.left, legend.box.top, box))
    assert.ok(insideBox(legend.box.left + legend.box.width, legend.box.top + legend.box.height, box))
    for (const key of legend.keys) {
      assert.ok(insideBox(key.left, key.y, box) && insideBox(key.right, key.y, box))
    }
    for (const text of legend.texts) {
      assert.ok(insideBox(text.x, text.y, box))
    }
  }

  assert.deepEqual(marks.texts.map((t) => t.text), ['a', 'c'])
  assert.equal(marks.texts[0].x, 0)
  assert.ok(marks.texts[0].y > 0 && marks.texts[0].y < 10)
  assert.equal(marks.texts[0].bold, true)
  assert.equal(marks.texts[1].x, 0)
  assert.ok(marks.texts[1].y > 65 && marks.texts[1].y < 75)
})

test('checkPage reports nothing for a good page and each warning for one, two and three panels', () => {
  const good = makeFigure({ panels: [makePanel({ letter: 'a' }), makePanel({ column: 1, x: 95, letter: 'b' })] })
  assert.deepEqual(checkPage(good, layoutPage(good)), [])

  const empty = (count) => {
    const panels = Array.from({ length: count + 1 }, (_, i) =>
      i < count
        ? makePanel({ letter: `(${String.fromCharCode(97 + i)})`, graph: '', name: '', settings: null, drawing: null })
        : makePanel({ letter: `(${String.fromCharCode(97 + i)})` }),
    )
    const fig = makeFigure({ panels })
    return checkPage(fig, layoutPage(fig)).find((c) => c.what === 'empty')
  }
  assert.equal(empty(1).text, 'Panel a is empty. Add a graph, or choose a layout with fewer panels.')
  assert.equal(empty(2).text, 'Panel a and panel b are empty. Add a graph, or choose a layout with fewer panels.')
  assert.equal(empty(3).text, 'Panel a, panel b and panel c are empty. Add a graph, or choose a layout with fewer panels.')

  const singleProblem = makeFigure({ panels: [makePanel({ letter: '', problem: 'Choose a Y column.' })] })
  assert.deepEqual(checkPage(singleProblem, layoutPage(singleProblem)), [
    { what: 'problem', places: [0], text: 'Nothing can be drawn in this graph. Choose a Y column.' },
  ])
  const multiProblem = makeFigure({
    panels: [makePanel({ letter: 'a', problem: 'No data.' }), makePanel({ letter: 'b' })],
  })
  assert.equal(checkPage(multiProblem, layoutPage(multiProblem))[0].text, 'Nothing can be drawn in panel a. No data.')

  const smallText = makeFigure({ size: 5 })
  assert.deepEqual(checkPage(smallText, layoutPage(smallText)), [
    { what: 'text', places: [], text: 'Text is 5 pt. Many journals ask for 6 pt or more.' },
  ])

  const highPage = makeFigure({ height: 240 })
  assert.deepEqual(checkPage(highPage, layoutPage(highPage)), [
    { what: 'high', places: [], text: 'The page is 240 mm high. Most journal pages have room for about 230 mm.' },
  ])

  for (const [what, makeBad, sentence] of [
    ['touching', crowdedPanel, 'The names under the columns touch in '],
    ['small', smallPanel, 'Little space is left for the data in '],
    ['legend', coveredLegendPanel, 'The legend covers data in '],
  ]) {
    const one = makeFigure({ panels: [makeBad({ letter: '' })] })
    assert.equal(checkPage(one, layoutPage(one)).find((c) => c.what === what).text, `${sentence}this graph.`)

    const two = makeFigure({ panels: [makeBad({ letter: 'a' }), makeBad({ letter: 'b' })] })
    assert.equal(checkPage(two, layoutPage(two)).find((c) => c.what === what).text, `${sentence}panel a and panel b.`)

    const three = makeFigure({ panels: [makeBad({ letter: 'a' }), makeBad({ letter: 'b' }), makeBad({ letter: 'c' })] })
    assert.equal(checkPage(three, layoutPage(three)).find((c) => c.what === what).text, `${sentence}panel a, panel b and panel c.`)
  }
})
