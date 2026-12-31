/** The published data in `fixtures/real`, shipped with the app, and the graphs that an example starts with. */

const RED = '#d1352b'
const BLUE = '#1b74b8'
const DARK = '#1f2937'
const GRAY = '#7b8494'

const line = (color, name, width = 0.75) => ({ color, shape: 'circle', size: 4, width, dash: 'solid', hollow: false, show: true, name })
const strain = (low, high) => ({ title: 'Strain (10^-21)', low, high, step: 0.5 })
const seconds = { title: 'Time (s)', low: 0.25, high: 0.46, step: 0.05 }

/** The three graphs of one detector. `columns` names the columns of its table. */
function detector(table, name, color, { also, wavelet, template, relativity }) {
  const graph = (title, styles, low, high, more = {}) => ({
    table, name: `${name} ${title}`,
    settings: { kind: 'line', x: '', ys: Object.keys(styles), styles, x_axis: seconds, y_axis: strain(low, high), legend_at: [0, 0], page: { width: 85, height: 60, font: 'Arial', size: 8 }, ...more },
  })
  return [
    graph('observed', { ...also, c2: line(color, `${name} observed`) }, -1.4, 2.1),
    graph('calculated', {
      ...Object.fromEntries(wavelet.map((column) => [column, line(GRAY, 'Reconstructed (wavelet)', 0.5)])),
      ...Object.fromEntries(template.map((column) => [column, line(DARK, 'Reconstructed (template)', 0.5)])),
      [relativity]: line(color, 'Numerical relativity'),
    }, -1.4, 2.1, { bands: [wavelet, template] }),
    graph('residual', { c3: line(color, 'Residual') }, -0.7, 1.05),
  ]
}

const H1 = detector(0, 'H1', RED, { wavelet: ['c5', 'c6'], template: ['c7', 'c8'], relativity: 'c10' })
const L1 = detector(1, 'L1', BLUE, { also: { c5: line(RED, 'H1 observed (shifted, inverted)') }, wavelet: ['c7', 'c8'], template: ['c9', 'c10'], relativity: 'c12' })

/**
 * `times` are the columns, for each table, that hold the X values of the columns on their right.
 * `page` is a figure with all graphs, in their order.
 */
export const EXAMPLES = {
  rubber: { name: 'Rubber tensile tests', files: ['materials/rubber.xlsx'] },
  spectra: {
    name: 'Copper chloride spectra',
    files: [
      'chemistry/Rb2CuCl4_H2O2_Absorption.csv',
      'chemistry/Rb2CuCl4_H2O2_Raman_spectrum_a.txt',
      'chemistry/Rb2CuCl4_H2O2_Raman_spectrum_b.csv.txt',
      'chemistry/Rb2CuCl4_H2O2_XRD_processed.txt',
      'chemistry/Rb2CuCl42H2O_FTIR_INGAS_3000.CSV',
      'chemistry/RbCuCl2H2O_FTIR_DTGS_5mg.CSV',
    ],
  },
  penguins: { name: 'Penguin measurements', files: ['biology/penguins.csv'] },
  wave: {
    name: 'First gravitational wave',
    files: ['physics/gw150914-h1.csv', 'physics/gw150914-l1.csv'],
    times: [['c4', 'c9'], ['c4', 'c6', 'c11']],
    graphs: H1.flatMap((graph, i) => [graph, L1[i]]),
    page: { name: 'GW150914', layout: 'six', width: 180, panel_height: 45, size: 8, share_x: true },
  },
}

/** Adds the ready-made graphs and the page of an example to the open project. `tables` are the IDs of its tables. */
export async function drawExample(ask, { times = [], graphs = [], page }, tables) {
  for (const [i, columns] of times.entries()) for (const column of columns) await ask('change_column', { table: tables[i], column, changes: { role: 'X' } })
  const start = await Promise.all(tables.slice(0, times.length).map(async (table) => (await ask('suggest_graph', { table })).graph))
  const panels = []
  for (const { table, name, settings } of graphs) {
    const graph = { ...start[table], ...settings }
    for (const axis of ['x_axis', 'y_axis']) graph[axis] = { ...start[table][axis], ...settings[axis] }
    panels.push({ graph: (await ask('add_graph', { name, graph })).graph, changes: {} })
  }
  if (page) {
    const { name, ...changes } = page
    await ask('add_figure', { name, changes: { ...changes, panels } })
  }
}
