import { formulaTree, type MathPart } from '../formula.ts'

const MATH = 'http://www.w3.org/1998/Math/MathML'

function elementOf({ tag, text, attributes = {}, children = [] }: MathPart): Element {
  const element = document.createElementNS(MATH, tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  if (text !== undefined) element.textContent = text
  else element.append(...children.map(elementOf))
  return element
}

const kept = new Map<string, MathPart | null>()
const MOST_KEPT = 2000

/** The parts of a formula, or null if InkScope cannot show it. The last answers are kept, because every key asks for all formulas. */
export function formulaParts(latex: string, values: Record<string, string>, display: boolean): MathPart | null {
  const used = latex.includes('\\') ? Object.keys(values).filter((name) => latex.includes(`\\${name}`)).map((name) => [name, values[name]]) : []
  const key = JSON.stringify([latex, display, used])
  let tree = kept.get(key)
  if (tree === undefined) {
    tree = formulaTree(latex, values, display)
    if (kept.size >= MOST_KEPT) kept.clear()
    kept.set(key, tree)
  }
  return tree
}

export const drawFormula = (parts: MathPart) => elementOf(parts)
