import type { AnalysisKind } from '../shared/engine.ts'

/** One part of a report. `id` is also the name of its table and its graph. */
export interface Section {
  id: string
  title: string
  note?: string
  /** Shows the sentence for a paper */
  words?: boolean
}

const DRAG = 'Drag across the curve to'

/** The parts of each kind of report, from top to bottom. */
export const SECTIONS: Record<AnalysisKind, readonly Section[]> = {
  statistics: [
    { id: 'numbers', title: 'Statistics', words: true },
    { id: 'quartiles', title: 'Quartiles', note: 'A quartile between two values is read from the straight line between them, at place (n − 1) · p.' },
    { id: 'picture', title: 'Every value', note: 'The thick line is the mean. The thin line is one SD up and down. Click a point to see its row.' },
  ],
  line: [
    { id: 'numbers', title: 'Parameters', words: true },
    { id: 'quality', title: 'Quality of the fit' },
    { id: 'picture', title: 'Fitted lines', note: `${DRAG} fit another part. Click a point to exclude it.` },
    { id: 'residuals', title: 'Residuals', note: 'If a straight line suits the data, the points lie on both sides of zero without a pattern. A curve here means that a line is too simple for this range.' },
  ],
  area: [
    { id: 'numbers', title: 'Area', words: true },
    { id: 'picture', title: 'Area under the curve', note: `${DRAG} measure another part. The area is counted from zero, not from a baseline.` },
    { id: 'total', title: 'Total after each point' },
    { id: 'steps', title: 'Between the points' },
  ],
  highest: [
    { id: 'numbers', title: 'Highest values', words: true },
    { id: 'picture', title: 'Where they are', note: `${DRAG} search another part. A diamond marks the highest measured point. This is not a fitted peak.` },
    { id: 'beside', title: 'Points beside it', note: 'If the highest point is the first or last one, the real highest value may lie outside your measurement.' },
  ],
}
