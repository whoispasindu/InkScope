import type { Paper, PaperNumber, PaperReview, PaperVersion } from '../shared/manuscript/paperEngine.ts'
import { many } from '../shared/text.ts'

export const INPUT_LINE = '\\input{generated/results}'
export const RESULTS_FILE = 'results.tex'

/** “\meanA{}”: with the braces, LaTeX keeps the space after the number. */
export const commandOf = (name: string) => `\\${name}{}`

export const figureFile = (name: string) => `generated/figures/${name}.pdf`
export const includeLine = (name: string) => `\\includegraphics{${figureFile(name)}}`

const SPECIAL: Record<string, string> = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '|': '\\textbar{}' }
/** Plain words, safe for LaTeX */
export const latexText = (text: string) => text.replace(/[\\~^|%$#&_{}]/g, (letter) => SPECIAL[letter] ?? `\\${letter}`)

/** The text for a new figure. When it is in the paper, the words are the author's. */
export const figureCode = (name: string, title: string, label = `fig:${name}`) => `\\begin{figure}[ht]\n  \\centering\n  ${includeLine(name)}\n  \\caption{${latexText(title)}.}\n  \\label{${label}}\n\\end{figure}`

export const numbersAndFigures = (numbers: number, figures: number) => [...(numbers || !figures ? [many(numbers, 'number')] : []), ...(figures ? [many(figures, 'figure')] : [])].join(' and ')

export function versionTitle({ number, note, back_to }: PaperVersion): string {
  return note || (back_to ? `Back to version ${back_to}` : number === 1 ? 'First version' : 'Without a note')
}

export function versionSummary({ number, back_to, numbers, figures, numbers_changed, figures_changed }: PaperVersion): string {
  if (back_to) return `Same numbers as version ${back_to}`
  return number === 1 ? numbersAndFigures(Object.keys(numbers).length, Object.keys(figures).length) : `${numbersAndFigures(numbers_changed, figures_changed)} changed`
}

export const clock = (date: Date) => date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** The same rules as `engine/inkscope/latex_names.py`, to help while the user types. The engine decides. */
export function nameProblem(name: string, review: PaperReview, own?: PaperNumber): string {
  if (!/^[A-Za-z]+$/.test(name)) return 'Use only the letters A to Z. LaTeX does not allow numbers or spaces in a name.'
  if (review.taken.includes(name)) return `LaTeX or your paper already uses \\${name}. Choose another name.`
  return review.numbers.some((number) => number.name === name && number.id !== own?.id) ? 'Another linked number has this name.' : ''
}

/** The text in the paper. Someone may have changed it there by hand. */
export const inPaper = (number: PaperNumber, review: PaperReview) =>
  review.changed_files.find((changed) => changed.file === RESULTS_FILE)?.lines.find((line) => line.name === number.name)?.theirs || number.old || '–'

/** Linked numbers and graphs that the project cannot make any more. The paper keeps the last ones. */
export const withoutValue = (review: PaperReview) => [...review.numbers, ...review.figures].filter((link) => link.problem)

interface PaperCheck {
  good: boolean
  text: string
  more: string
  /** What the button does */
  action?: { copy: string } | { show: PaperNumber } | 'write'
}

const MOST_TYPED = 8

/** What would surprise the author in the finished paper */
export function paperChecks(paper: Paper): PaperCheck[] {
  const { review, loads, main } = paper
  const checks: PaperCheck[] = []
  if (!paper.problem) {
    checks.push(loads ? { good: true, text: 'The paper loads the linked numbers', more: `${loads.file}, line ${loads.line}: ${INPUT_LINE}` } : { good: false, text: `${main} does not load the linked numbers yet`, more: `Add this line before \\begin{document}: ${INPUT_LINE}`, action: { copy: INPUT_LINE } })
    for (const { name, file, line } of review.unknown) checks.push({ good: false, text: `\\${name} is in your text, but it is not linked any more`, more: `${file}, line ${line}. The paper will not compile until you take it out or link a number with this name.` })
    const used = review.numbers.filter((number) => number.places)
    if (used.length && !review.unknown.length) checks.push({ good: true, text: 'Every linked name in the text is known', more: `${many(used.length, 'name')} in ${many(review.places.length, 'place')}` })
  }
  for (const number of review.numbers.filter((one) => one.problem)) checks.push({ good: false, text: `\\${number.name} has no value now`, more: `${number.problem} The paper keeps ${number.old || 'nothing'}.`, action: { show: number } })
  for (const figure of review.figures.filter((one) => one.problem)) checks.push({ good: false, text: `${figure.name}.pdf cannot be drawn now`, more: `${figure.problem} The paper keeps the last picture.` })
  if (review.missing_files.length) checks.push({ good: false, text: `${review.missing_files.map((name) => `generated/${name}`).join(', ')} ${review.missing_files.length === 1 ? 'is' : 'are'} missing or older than version ${review.version}`, more: 'InkScope can write the files of this version again.', action: 'write' })
  for (const { number, file, line, words, link } of review.typed.slice(0, MOST_TYPED)) {
    const linked = review.numbers.find((one) => one.id === link)!
    const plain = linked.old.replace(/^= /, '')
    checks.push({
      good: false, text: `This number looks typed by hand: ${number}`,
      more: `${file}, line ${line}: “${words}” ${plain === number ? `It is the same as \\${linked.name} now, but it will not change with your data.` : `The linked number \\${linked.name} is ${linked.old} now.`}`,
      action: { copy: commandOf(linked.name) },
    })
  }
  if (review.typed.length > MOST_TYPED) checks.push({ good: false, text: `${many(review.typed.length - MOST_TYPED, 'more number')} that look typed by hand`, more: 'Correct the first ones, and the others appear here.' })
  if (!paper.problem) {
    for (const number of review.numbers.filter((one) => !one.places)) checks.push({ good: false, text: `\\${number.name} is not used`, more: 'You can use it in your text, or remove the link.', action: { show: number } })
    for (const figure of review.figures.filter((one) => !one.places.length)) checks.push({ good: false, text: `${figure.name}.pdf is not used`, more: 'You can put it in your text, or remove the link.', action: { copy: includeLine(figure.name) } })
  }
  return checks
}
