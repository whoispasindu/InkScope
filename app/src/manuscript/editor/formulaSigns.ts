/** The signs, names and sizes of LaTeX formulas, and how they look. Used by `formula.ts`. */
export type MathStyle =
  | 'default'
  | 'roman'
  | 'italic'
  | 'bold'
  | 'bold-italic'
  | 'script'
  | 'double-struck'
  | 'sans'
  | 'mono'

export type LimitsMode = 'none' | 'display' | 'always'

export const LOWER_GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  varkappa: 'ϰ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο',
  pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς',
  tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
}

export const UPPER_GREEK: Record<string, string> = {
  Alpha: 'Α', Beta: 'Β', Gamma: 'Γ', Delta: 'Δ', Epsilon: 'Ε', Zeta: 'Ζ',
  Eta: 'Η', Theta: 'Θ', Iota: 'Ι', Kappa: 'Κ', Lambda: 'Λ', Mu: 'Μ',
  Nu: 'Ν', Xi: 'Ξ', Omicron: 'Ο', Pi: 'Π', Rho: 'Ρ', Sigma: 'Σ',
  Tau: 'Τ', Upsilon: 'Υ', Phi: 'Φ', Chi: 'Χ', Psi: 'Ψ', Omega: 'Ω',
}

export const VAR_UPPER_GREEK: Record<string, string> = {
  varGamma: 'Γ', varDelta: 'Δ', varTheta: 'Θ', varLambda: 'Λ', varXi: 'Ξ',
  varPi: 'Π', varSigma: 'Σ', varUpsilon: 'Υ', varPhi: 'Φ', varPsi: 'Ψ', varOmega: 'Ω',
}

export const IDENT_SYMBOLS: Record<string, string> = {
  infty: '∞', emptyset: '∅', varnothing: '∅', hbar: 'ℏ', hslash: 'ℏ',
  ell: 'ℓ', imath: 'ı', jmath: 'ȷ', wp: '℘', Re: 'ℜ', Im: 'ℑ',
  aleph: 'ℵ', beth: 'ℶ', gimel: 'ℷ', daleth: 'ℸ', AA: 'Å',
}

export const LIMIT_BIG_OPS: Record<string, string> = {
  sum: '∑', prod: '∏', coprod: '∐',
  bigcup: '⋃', bigcap: '⋂', bigsqcup: '⨆', bigvee: '⋁', bigwedge: '⋀',
  bigoplus: '⨁', bigotimes: '⨂', bigodot: '⨀', biguplus: '⨄',
}

export const OPERATOR_SYMBOLS: Record<string, string> = {
  // Integrals
  int: '∫', iint: '∬', iiint: '∭', iiiint: '⨌', oint: '∮', oiint: '∯', oiiint: '∰',
  // Binary operators
  pm: '±', mp: '∓', times: '×', div: '÷', cdot: '⋅', centerdot: '⋅',
  ast: '∗', star: '⋆', circ: '∘', bullet: '∙',
  oplus: '⊕', ominus: '⊖', otimes: '⊗', oslash: '⊘', odot: '⊙',
  dagger: '†', ddagger: '‡', amalg: '⨿', setminus: '∖', smallsetminus: '∖',
  wr: '≀', diamond: '⋄', triangle: '△', bigtriangleup: '△', bigtriangledown: '▽',
  triangleleft: '◁', triangleright: '▷',
  cup: '∪', cap: '∩', uplus: '⊎', sqcap: '⊓', sqcup: '⊔',
  vee: '∨', lor: '∨', wedge: '∧', land: '∧',
  lhd: '⊲', rhd: '⊳', unlhd: '⊴', unrhd: '⊵',
  boxplus: '⊞', boxminus: '⊟', boxtimes: '⊠', boxdot: '⊡',
  ltimes: '⋉', rtimes: '⋊', divideontimes: '⋇', dotplus: '∔',
  intercal: '⊺', barwedge: '⊼', veebar: '⊻',
  // Relations
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
  equiv: '≡', approx: '≈', sim: '∼', simeq: '≃', cong: '≅', propto: '∝',
  ll: '≪', gg: '≫', lll: '⋘', ggg: '⋙',
  prec: '≺', succ: '≻', preceq: '⪯', succeq: '⪰',
  subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇',
  subsetneq: '⊊', supsetneq: '⊋', nsubseteq: '⊈', nsupseteq: '⊉',
  sqsubset: '⊏', sqsupset: '⊐', sqsubseteq: '⊑', sqsupseteq: '⊒',
  in: '∈', ni: '∋', owns: '∋', notin: '∉',
  vdash: '⊢', dashv: '⊣', models: '⊨', vDash: '⊨', Vdash: '⊩', nvdash: '⊬', nvDash: '⊭',
  perp: '⊥', bot: '⊥', top: '⊤', mid: '∣', nmid: '∤', parallel: '∥', nparallel: '∦',
  asymp: '≍', doteq: '≐', triangleq: '≜', bowtie: '⋈', smile: '⌣', frown: '⌢',
  lesssim: '≲', gtrsim: '≳', leqslant: '⩽', geqslant: '⩾',
  nless: '≮', ngtr: '≯', nleq: '≰', ngeq: '≱', nsim: '≁', ncong: '≇', nequiv: '≢',
  coloneqq: '≔', eqqcolon: '≕', approxeq: '≊', bumpeq: '≏', Bumpeq: '≎',
  circeq: '≗', risingdotseq: '≓', fallingdotseq: '≒', eqsim: '≂',
  lessapprox: '⪅', gtrapprox: '⪆', lessgtr: '≶', gtrless: '≷',
  // Arrows
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
  iff: '⟺', implies: '⟹', impliedby: '⟸',
  longrightarrow: '⟶', longleftarrow: '⟵', longleftrightarrow: '⟷',
  Longrightarrow: '⟹', Longleftarrow: '⟸', Longleftrightarrow: '⟺',
  mapsto: '↦', longmapsto: '⟼',
  uparrow: '↑', downarrow: '↓', updownarrow: '↕',
  Uparrow: '⇑', Downarrow: '⇓', Updownarrow: '⇕',
  nearrow: '↗', searrow: '↘', swarrow: '↙', nwarrow: '↖',
  hookrightarrow: '↪', hookleftarrow: '↩',
  rightharpoonup: '⇀', rightharpoondown: '⇁', leftharpoonup: '↼', leftharpoondown: '↽',
  rightleftharpoons: '⇌', leftrightharpoons: '⇋',
  twoheadrightarrow: '↠', twoheadleftarrow: '↞',
  rightrightarrows: '⇉', leftleftarrows: '⇇', leftrightarrows: '⇆', rightleftarrows: '⇄',
  leadsto: '↝', curvearrowright: '↷', curvearrowleft: '↶',
  circlearrowright: '↻', circlearrowleft: '↺',
  nrightarrow: '↛', nleftarrow: '↚', nRightarrow: '⇏', nLeftarrow: '⇍', nLeftrightarrow: '⇎',
  // Dots and punctuation
  dots: '…', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  cdotp: '·', ldotp: '.', colon: ':',
  // Logic, calculus, geometry and brackets
  forall: '∀', exists: '∃', nexists: '∄', neg: '¬', lnot: '¬',
  partial: '∂', nabla: '∇', prime: '′', backprime: '‵',
  angle: '∠', measuredangle: '∡', sphericalangle: '∢',
  therefore: '∴', because: '∵', degree: '°', surd: '√',
  flat: '♭', natural: '♮', sharp: '♯',
  clubsuit: '♣', diamondsuit: '♢', heartsuit: '♡', spadesuit: '♠',
  checkmark: '✓', blacksquare: '■', square: '□', Box: '□',
  backslash: '\\', '|': '‖',
  vert: '|', Vert: '‖', lvert: '|', rvert: '|', lVert: '‖', rVert: '‖',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']',
}

/** One sign by the name of its command, for a button */
export const formulaSign = (name: string) => [LOWER_GREEK, UPPER_GREEK, IDENT_SYMBOLS, LIMIT_BIG_OPS, OPERATOR_SYMBOLS].find((signs) => Object.hasOwn(signs, name))?.[name] ?? name

export const NOT_RELATIONS: Record<string, string> = {
  in: '∉', subset: '⊄', supset: '⊅', subseteq: '⊈', supseteq: '⊉',
  equiv: '≢', approx: '≉', sim: '≁', simeq: '≄', cong: '≇',
  leq: '≰', le: '≰', geq: '≱', ge: '≱', prec: '⊀', succ: '⊁',
  mid: '∤', parallel: '∦', vdash: '⊬', models: '⊭', vDash: '⊭',
  exists: '∄', rightarrow: '↛', leftarrow: '↚', to: '↛',
  Rightarrow: '⇏', Leftarrow: '⇍', Leftrightarrow: '⇎',
}

export const FUNCTIONS: Record<string, string> = {
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
  arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', coth: 'coth',
  log: 'log', ln: 'ln', lg: 'lg', exp: 'exp',
  lim: 'lim', limsup: 'lim\u2009sup', liminf: 'lim\u2009inf',
  max: 'max', min: 'min', sup: 'sup', inf: 'inf',
  det: 'det', Pr: 'Pr', gcd: 'gcd', arg: 'arg', deg: 'deg', dim: 'dim',
  hom: 'hom', ker: 'ker', bmod: 'mod', erf: 'erf', erfc: 'erfc',
}

export const LIMIT_FUNCTIONS = new Set([
  'lim', 'limsup', 'liminf', 'max', 'min', 'sup', 'inf', 'det', 'Pr', 'gcd',
])

export const MATH_STYLE_COMMANDS: Record<string, MathStyle> = {
  mathrm: 'roman', mathit: 'italic', mathbf: 'bold', boldsymbol: 'bold-italic',
  bm: 'bold-italic', mathcal: 'script', mathbb: 'double-struck',
  mathsf: 'sans', mathtt: 'mono',
}

export interface AccentSpec {
  tag: 'mover' | 'munder'
  symbol: string
  accent: boolean
  stretchy: boolean
  limits: LimitsMode
}

export const ACCENTS: Record<string, AccentSpec> = {
  hat: { tag: 'mover', symbol: 'ˆ', accent: true, stretchy: false, limits: 'none' },
  widehat: { tag: 'mover', symbol: '^', accent: true, stretchy: true, limits: 'none' },
  bar: { tag: 'mover', symbol: '¯', accent: true, stretchy: false, limits: 'none' },
  vec: { tag: 'mover', symbol: '→', accent: true, stretchy: false, limits: 'none' },
  dot: { tag: 'mover', symbol: '˙', accent: true, stretchy: false, limits: 'none' },
  ddot: { tag: 'mover', symbol: '¨', accent: true, stretchy: false, limits: 'none' },
  tilde: { tag: 'mover', symbol: '˜', accent: true, stretchy: false, limits: 'none' },
  widetilde: { tag: 'mover', symbol: '~', accent: true, stretchy: true, limits: 'none' },
  check: { tag: 'mover', symbol: 'ˇ', accent: true, stretchy: false, limits: 'none' },
  breve: { tag: 'mover', symbol: '˘', accent: true, stretchy: false, limits: 'none' },
  acute: { tag: 'mover', symbol: '´', accent: true, stretchy: false, limits: 'none' },
  grave: { tag: 'mover', symbol: '`', accent: true, stretchy: false, limits: 'none' },
  overline: { tag: 'mover', symbol: '¯', accent: true, stretchy: true, limits: 'none' },
  underline: { tag: 'munder', symbol: '_', accent: true, stretchy: true, limits: 'none' },
  overbrace: { tag: 'mover', symbol: '⏞', accent: false, stretchy: true, limits: 'always' },
  underbrace: { tag: 'munder', symbol: '⏟', accent: false, stretchy: true, limits: 'always' },
}

export const SPACES: Record<string, string> = {
  ',': '0.167em', ':': '0.222em', '>': '0.222em', ';': '0.278em', '!': '-0.167em',
  ' ': '0.25em', '\t': '0.25em', '\n': '0.25em', '\r': '0.25em',
  quad: '1em', qquad: '2em', enspace: '0.5em',
  thinspace: '0.167em', medspace: '0.222em', thickspace: '0.278em', negthinspace: '-0.167em',
}

export const ESCAPED: Record<string, string> = {
  '%': '%', '&': '&', '_': '_', '#': '#', '$': '$', '{': '{', '}': '}',
}

export const IGNORED_COMMANDS = new Set([
  'nonumber', 'notag', 'displaystyle', 'textstyle',
  'scriptstyle', 'scriptscriptstyle', 'limits', 'nolimits',
])

export const DELIM_COMMANDS: Record<string, string> = {
  '{': '{', '}': '}', '|': '‖',
  lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']',
  vert: '|', Vert: '‖', lvert: '|', rvert: '|', lVert: '‖', rVert: '‖',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  backslash: '\\',
  uparrow: '↑', downarrow: '↓', updownarrow: '↕',
  Uparrow: '⇑', Downarrow: '⇓', Updownarrow: '⇕',
  lmoustache: '⎰', rmoustache: '⎱', lgroup: '⟮', rgroup: '⟯',
}

export const BIG_SIZES: Record<string, string> = {
  big: '1.2em', bigl: '1.2em', bigr: '1.2em', bigm: '1.2em',
  Big: '1.623em', Bigl: '1.623em', Bigr: '1.623em', Bigm: '1.623em',
  bigg: '2.047em', biggl: '2.047em', biggr: '2.047em', biggm: '2.047em',
  Bigg: '2.47em', Biggl: '2.47em', Biggr: '2.47em', Biggm: '2.47em',
}

export interface EnvSpec {
  left?: string
  right?: string
  hasColSpec?: boolean
}

export const ENVIRONMENTS: Record<string, EnvSpec> = {
  matrix: {},
  pmatrix: { left: '(', right: ')' },
  bmatrix: { left: '[', right: ']' },
  Bmatrix: { left: '{', right: '}' },
  vmatrix: { left: '|', right: '|' },
  Vmatrix: { left: '‖', right: '‖' },
  cases: { left: '{' },
  aligned: {},
  gathered: {},
  array: { hasColSpec: true },
}

// Holes in Unicode Mathematical Alphanumeric Symbols that live in Letterlike Symbols
export const SCRIPT_UPPER_HOLES: Record<number, number> = {
  66: 0x212c, 69: 0x2130, 70: 0x2131, 72: 0x210b,
  73: 0x2110, 76: 0x2112, 77: 0x2133, 82: 0x211b,
}

export const SCRIPT_LOWER_HOLES: Record<number, number> = {
  101: 0x212f, 103: 0x210a, 111: 0x2134,
}

export const DOUBLE_STRUCK_HOLES: Record<number, number> = {
  67: 0x2102, 72: 0x210d, 78: 0x2115, 80: 0x2119,
  81: 0x211a, 82: 0x211d, 90: 0x2124,
}

export const GREEK_EXTRA_OFFSETS: Record<number, number> = {
  0x2207: 25, // ∇
  0x2202: 51, // ∂
  0x03f5: 52, // ϵ
  0x03d1: 53, // ϑ
  0x03f0: 54, // ϰ
  0x03d5: 55, // ϕ
  0x03f1: 56, // ϱ
  0x03d6: 57, // ϖ
}
