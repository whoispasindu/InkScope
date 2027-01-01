/** Small reports for the tests, in the form that the engine sends. */
export const table = { id: '000000000001', name: 'Gels', columns: [] }
const none = { x: [], y: [], row: [] }
const units = { x: '%', y: 'kPa', slope: 'kPa/%', area: 'kPa·%' }

export const makeDataset = (changes) => ({
  key: 'c2', name: 'Gel A', letter: 'B', y: 'c2', x: 'c1', units, x_name: 'Strain', x_kind: 'number', y_name: 'Gel A', problem: '', numbers: null, missing: 0, excluded: [],
  points: { x: [0, 10], y: [0, 36], row: [1, 2] }, outside: none, more: null, ...changes,
})
