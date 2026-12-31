import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { drawExample, EXAMPLES } from '../../electron/examples.js'

const data = path.join(import.meta.dirname, '../../../fixtures/real')

/** An engine that only remembers what it was asked */
function makeEngine() {
  const asked = []
  const answers = {
    suggest_graph: ({ table }) => ({ graph: { table, x: 'c1', x_axis: { title: 'X', log: false }, y_axis: { title: 'Y', log: false }, grid: false } }),
    add_graph: () => ({ graph: `graph ${asked.filter(([name]) => name === 'add_graph').length}` }),
  }
  const ask = async (name, values) => {
    asked.push([name, values])
    return answers[name]?.(values) ?? {}
  }
  return { asked, ask, of: (wanted) => asked.filter(([name]) => name === wanted).map(([, values]) => values) }
}

test('every file of an example is in the test data', () => {
  for (const { files } of Object.values(EXAMPLES)) for (const file of files) assert.ok(existsSync(path.join(data, file)), file)
})

test('the gravitational wave gets six graphs in the order of its page', async () => {
  const { of, ask } = makeEngine()
  await drawExample(ask, EXAMPLES.wave, ['h1', 'l1'])
  const graphs = of('add_graph')
  assert.deepEqual(graphs.map(({ name }) => name), ['H1 observed', 'L1 observed', 'H1 calculated', 'L1 calculated', 'H1 residual', 'L1 residual'])
  assert.deepEqual(graphs.map(({ graph }) => graph.table), ['h1', 'l1', 'h1', 'l1', 'h1', 'l1'])
  assert.deepEqual(graphs[0].graph.x_axis, { title: 'Time (s)', log: false, low: 0.25, high: 0.46, step: 0.05 })
  const [{ name, changes }] = of('add_figure')
  assert.equal(name, 'GW150914')
  assert.deepEqual(changes.panels.map(({ graph }) => graph), ['graph 1', 'graph 2', 'graph 3', 'graph 4', 'graph 5', 'graph 6'])
})

test('an example without ready-made graphs asks the engine for nothing', async () => {
  const { asked, ask } = makeEngine()
  await drawExample(ask, EXAMPLES.penguins, ['p'])
  assert.deepEqual(asked, [])
})
