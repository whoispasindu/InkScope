import type { Drawing, ErrorKind, FittedLine, GraphSettings } from '../../engine.ts'
import { many, whole } from '../../text.ts'
import { resultNumber } from '../../analysisText.ts'
import { curveWords, parameterList } from '../../curveWords.ts'
import { SHAPE_NAMES, signalText } from '../../signalWords.ts'
import { curveName, curveStyle, isSpread, isXY } from '../../figure/curves.ts'
import { groupText, marksText } from './groupCaption.ts'

const ERROR_TEXT: Record<Exclude<ErrorKind, 'none'>, string> = {
  sd: 'the standard deviation',
  se: 'the standard error',
  ci95: 'the 95% confidence interval',
}

function sampleRange(settings: GraphSettings, drawing: Drawing): [number, number] | null {
  const shown = drawing.curves.filter((curve) => curveStyle(settings, curve).show)
  const curves = shown.length > 0 ? shown : drawing.curves
  let low = Infinity
  let high = -Infinity
  for (const curve of curves) {
    if (!curve.n) continue
    for (const count of curve.n) {
      if (count > 0) {
        if (count < low) low = count
        if (count > high) high = count
      }
    }
  }
  return low <= high ? [low, high] : null
}

function sampleText(range: [number, number] | null): string {
  if (!range) return ''
  const [low, high] = range
  return low === high ? ` (n = ${whole(low)})` : ` (n = ${whole(low)} to ${whole(high)})`
}

/** What an analysis adds to a curve. `ofCurve` is empty, or “ of Gel A”. */
function fitText(fit: FittedLine, ofCurve: string): string {
  switch (fit.kind) {
    case 'line': {
      const { slope, intercept, r2, count } = fit.numbers
      const equation = `y = ${resultNumber(slope)}·x ${intercept < 0 ? '−' : '+'} ${resultNumber(Math.abs(intercept))}`
      return `The line${ofCurve} is a linear fit: ${equation}${r2 === null ? '' : `, R² = ${r2.toFixed(4)}`}, n = ${whole(count)}.`
    }
    case 'curve': {
      const { r2, count } = fit.numbers
      const { inText, equation } = curveWords(fit.settings.curve)
      return `The fitted curve${ofCurve} is ${/^[aeio]/.test(inText) ? 'an' : 'a'} ${inText}: ${equation}, with ${parameterList(fit.parameters)} (value ± SE${r2 === null ? '' : `, R² = ${r2.toFixed(4)}`}, n = ${whole(count)}).`
    }
    case 'peaks': {
      const { r2, peaks } = fit.numbers
      const { signal } = fit.settings
      const sum = fit.x.length ? ` The fitted curve is the sum of ${many(peaks, `${SHAPE_NAMES[signal.shape]} peak`)}${r2 === null ? '' : ` (R² = ${r2.toFixed(4)})`}.` : ''
      return `The numbers beside the curve${ofCurve} are the positions of its peaks (${signalText(signal, fit.curve)}).${sum}`
    }
    case 'smooth':
      return `The new curve${ofCurve} was made from the measured one (${signalText(fit.settings.signal, fit.curve)}).`
  }
}

/** One sentence for each analysis, and one for points that are not used. */
function addedText(settings: GraphSettings, drawing: Drawing): string {
  const shown = drawing.curves.filter((curve) => curveStyle(settings, curve).show)
  const lines = drawing.fits.flatMap((fit) => {
    const curve = shown.find((item) => item.key === fit.curve)
    return curve ? [fitText(fit, shown.length > 1 ? ` of ${curveName(settings, curve)}` : '')] : []
  })
  if (settings.excluded && shown.some((curve) => curve.excluded.length)) lines.push('Crossed open symbols were excluded from every calculation.')
  return lines.map((line) => ` ${line}`).join('')
}

/** A ready-to-paste caption that describes the points, the error bars and what analyses add. */
export const caption = (settings: GraphSettings, drawing: Drawing) => dataText(settings, drawing) + marksText(settings, drawing.marks) + addedText(settings, drawing)

function dataText(settings: GraphSettings, drawing: Drawing): string {
  if (settings.kind === 'histogram') {
    const total = drawing.bars
      ? drawing.bars.counts.reduce((sum, count) => sum + count, 0)
      : drawing.curves.reduce((sum, curve) => sum + curve.points, 0)
    return total > 0 ? `Bars show the number of rows in each range (n = ${whole(total)}).` : 'Bars show the number of rows in each range.'
  }

  if (isSpread(settings.kind)) return groupText(settings, drawing)

  const show = settings.errors.show
  const range = sampleRange(settings, drawing)
  const fromRows = drawing.errors_from === 'rows'
  // One measurement has no spread, so it has no error bar.
  const errorLabel = show === 'none' || (fromRows && range && range[1] < 2) ? null : ERROR_TEXT[show]
  const single = errorLabel && fromRows && range && range[0] < 2 ? ' A single measurement has no error bar.' : ''
  const nText = drawing.errors_from === 'columns' ? '' : sampleText(range)

  if (settings.kind === 'column') {
    if (errorLabel && drawing.errors_from !== 'nothing') {
      return `Columns show the mean of each group. Error bars show ${errorLabel}${nText}.${single}`
    }
    return `Columns show the mean of each group${nText}.`
  }

  if (isXY(settings.kind) && settings.kind !== 'stacked') {
    const drawKind = settings.errors.band ? 'The shaded band shows' : 'Error bars show'
    if (drawing.errors_from === 'rows') {
      const meanText =
        range && range[0] === range[1]
          ? `Points show the mean of ${many(range[0], 'row')} with the same X`
          : 'Points show the mean of rows with the same X'
      if (errorLabel) return `${meanText}. ${drawKind} ${errorLabel}${nText}.${single}`
      return `${meanText}${nText}.`
    }
    if (drawing.errors_from === 'columns' && errorLabel) {
      return `${drawKind} ${errorLabel}.`
    }
  }

  return 'Each point is one row of the table.'
}
