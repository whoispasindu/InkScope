export interface RichPiece {
  text: string
  /** 1 for superscript, -1 for subscript, 0 for baseline. */
  shift: 0 | 1 | -1
}

const GREEK: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  omicron: 'ο',
  pi: 'π',
  varpi: 'ϖ',
  rho: 'ρ',
  varrho: 'ϱ',
  sigma: 'σ',
  varsigma: 'ς',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Alpha: 'Α',
  Beta: 'Β',
  Gamma: 'Γ',
  Delta: 'Δ',
  Epsilon: 'Ε',
  Zeta: 'Ζ',
  Eta: 'Η',
  Theta: 'Θ',
  Iota: 'Ι',
  Kappa: 'Κ',
  Lambda: 'Λ',
  Mu: 'Μ',
  Nu: 'Ν',
  Xi: 'Ξ',
  Omicron: 'Ο',
  Pi: 'Π',
  Rho: 'Ρ',
  Sigma: 'Σ',
  Tau: 'Τ',
  Upsilon: 'Υ',
  Phi: 'Φ',
  Chi: 'Χ',
  Psi: 'Ψ',
  Omega: 'Ω',
}

const SCRIPT_TOKEN = /([_^])(?:\{([^}]*)\}|([-−+]?[A-Za-z0-9\u0370-\u03ff]+))|[^_^]+|[_^]/g

function replaceGreek(text: string): string {
  return text.replace(/\\([A-Za-z]+)/g, (whole, name: string) => (Object.hasOwn(GREEK, name) ? GREEK[name] : whole))
}

/** Splits axis titles and notes into baseline, superscript and subscript pieces, with Greek letters replaced. */
export function richText(text: string): RichPiece[] {
  if (!text) return []
  const replaced = replaceGreek(text)
  const pieces: RichPiece[] = []

  for (const match of replaced.matchAll(SCRIPT_TOKEN)) {
    const marker = match[1]
    const shift: 0 | 1 | -1 = marker === '^' ? 1 : marker === '_' ? -1 : 0
    const content = marker ? (match[2] ?? match[3] ?? '') : match[0]
    if (!content) continue
    const last = pieces[pieces.length - 1]
    if (shift === 0 && last && last.shift === 0) {
      last.text += content
    } else {
      pieces.push({ text: content, shift })
    }
  }

  return pieces
}

/** Readable text for screen readers, with Greek letters and without ^, _ or braces. */
export function plainText(text: string): string {
  return richText(text)
    .map((piece) => piece.text)
    .join('')
}
