import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formulaTree } from '../../src/manuscript/editor/formula.ts'
import { processorTime } from './processorTime.js'

/** Checks that every node follows the MathPart rules and MathML Core constraints. */
function checkValidTree(node) {
  assert.ok(node && typeof node === 'object')
  assert.equal(typeof node.tag, 'string')
  assert.ok(node.tag.length > 0)
  assert.ok(!(node.text !== undefined && node.children !== undefined), `${node.tag} has both text and children`)
  if (node.attributes) {
    for (const [key, value] of Object.entries(node.attributes)) {
      assert.equal(typeof value, 'string')
      if (key === 'mathvariant') assert.equal(value, 'normal')
    }
  }
  if (node.children) {
    for (const child of node.children) checkValidTree(child)
  }
}

function parse(latex, numbers = {}, display = false) {
  const tree = formulaTree(latex, numbers, display)
  assert.notEqual(tree, null, `expected valid MathML for: ${latex}`)
  checkValidTree(tree)
  assert.equal(tree.tag, 'math')
  assert.equal(tree.attributes?.display, display ? 'block' : undefined)
  return tree
}

test('root tag, display attribute, letters, numbers, operators and brackets', () => {
  const inline = parse('x + 3.14 - f\'(y) = [0, 1)')
  assert.deepEqual(inline, {
    tag: 'math',
    children: [
      { tag: 'mi', text: 'x' },
      { tag: 'mo', text: '+' },
      { tag: 'mn', text: '3.14' },
      { tag: 'mo', text: '−' },
      { tag: 'mi', text: 'f' },
      { tag: 'mo', text: '′' },
      { tag: 'mo', text: '(' },
      { tag: 'mi', text: 'y' },
      { tag: 'mo', text: ')' },
      { tag: 'mo', text: '=' },
      { tag: 'mo', text: '[' },
      { tag: 'mn', text: '0' },
      { tag: 'mo', text: ',' },
      { tag: 'mn', text: '1' },
      { tag: 'mo', text: ')' },
    ],
  })

  const block = parse('3. + .5', {}, true)
  assert.deepEqual(block, {
    tag: 'math',
    attributes: { display: 'block' },
    children: [
      { tag: 'mn', text: '3' },
      { tag: 'mo', text: '.' },
      { tag: 'mo', text: '+' },
      { tag: 'mn', text: '.5' },
    ],
  })

  assert.deepEqual(parse(''), { tag: 'math', children: [] })
})

test('superscripts, subscripts, both orders and display limits', () => {
  assert.deepEqual(parse('x^2').children, [
    { tag: 'msup', children: [{ tag: 'mi', text: 'x' }, { tag: 'mn', text: '2' }] },
  ])
  assert.deepEqual(parse('x_i').children, [
    { tag: 'msub', children: [{ tag: 'mi', text: 'x' }, { tag: 'mi', text: 'i' }] },
  ])
  // Unbraced multi-digit script attaches only the first digit, like LaTeX
  assert.deepEqual(parse('x^12').children, [
    { tag: 'msup', children: [{ tag: 'mi', text: 'x' }, { tag: 'mn', text: '1' }] },
    { tag: 'mn', text: '2' },
  ])
  assert.deepEqual(parse('x^\\alpha').children, [
    { tag: 'msup', children: [{ tag: 'mi', text: 'x' }, { tag: 'mi', text: 'α' }] },
  ])
  assert.deepEqual(parse('x^{n+1}').children, [
    {
      tag: 'msup',
      children: [
        { tag: 'mi', text: 'x' },
        { tag: 'mrow', children: [{ tag: 'mi', text: 'n' }, { tag: 'mo', text: '+' }, { tag: 'mn', text: '1' }] },
      ],
    },
  ])
  // Both orders produce msubsup with subscript first, superscript second
  assert.deepEqual(parse('x_i^2').children, parse('x^2_i').children)
  assert.deepEqual(parse('x^2_i').children, [
    { tag: 'msubsup', children: [{ tag: 'mi', text: 'x' }, { tag: 'mi', text: 'i' }, { tag: 'mn', text: '2' }] },
  ])

  for (const cmd of ['\\sum', '\\prod', '\\lim', '\\max', '\\min', '\\bigcup', '\\bigcap']) {
    assert.equal(parse(`${cmd}_i`, {}, false).children[0].tag, 'msub')
    assert.equal(parse(`${cmd}^n`, {}, false).children[0].tag, 'msup')
    assert.equal(parse(`${cmd}_i^n`, {}, false).children[0].tag, 'msubsup')
    assert.equal(parse(`${cmd}_i`, {}, true).children[0].tag, 'munder')
    assert.equal(parse(`${cmd}^n`, {}, true).children[0].tag, 'mover')
    assert.equal(parse(`${cmd}_i^n`, {}, true).children[0].tag, 'munderover')
    assert.deepEqual(parse(`${cmd}^n_i`, {}, true).children, parse(`${cmd}_i^n`, {}, true).children)
  }

  // Integrals keep side scripts even in display mode
  assert.equal(parse('\\int_0^\\infty x', {}, true).children[0].tag, 'msubsup')
})

test('fractions, roots and binomials', () => {
  assert.deepEqual(parse('\\frac{a}{b}').children, [
    { tag: 'mfrac', children: [{ tag: 'mi', text: 'a' }, { tag: 'mi', text: 'b' }] },
  ])
  assert.deepEqual(parse('\\frac12').children, [
    { tag: 'mfrac', children: [{ tag: 'mn', text: '1' }, { tag: 'mn', text: '2' }] },
  ])
  assert.deepEqual(parse('\\dfrac{1}{2}').children, [
    { tag: 'mfrac', attributes: { displaystyle: 'true' }, children: [{ tag: 'mn', text: '1' }, { tag: 'mn', text: '2' }] },
  ])
  assert.deepEqual(parse('\\tfrac{1}{2}').children, [
    { tag: 'mfrac', attributes: { displaystyle: 'false' }, children: [{ tag: 'mn', text: '1' }, { tag: 'mn', text: '2' }] },
  ])
  assert.deepEqual(parse('\\sqrt{x+1}').children, [
    { tag: 'msqrt', children: [{ tag: 'mi', text: 'x' }, { tag: 'mo', text: '+' }, { tag: 'mn', text: '1' }] },
  ])
  assert.deepEqual(parse('\\sqrt{}').children, [{ tag: 'msqrt', children: [] }])
  // mroot takes radicand first, index second
  assert.deepEqual(parse('\\sqrt[3]{x}').children, [
    { tag: 'mroot', children: [{ tag: 'mi', text: 'x' }, { tag: 'mn', text: '3' }] },
  ])
  assert.deepEqual(parse('\\binom{n}{k}').children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mo', text: '(', attributes: { stretchy: 'true' } },
        { tag: 'mfrac', attributes: { linethickness: '0' }, children: [{ tag: 'mi', text: 'n' }, { tag: 'mi', text: 'k' }] },
        { tag: 'mo', text: ')', attributes: { stretchy: 'true' } },
      ],
    },
  ])
})

test('left/right delimiters and big sizing commands', () => {
  assert.deepEqual(parse('\\left( x \\right)').children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mo', text: '(', attributes: { stretchy: 'true' } },
        { tag: 'mi', text: 'x' },
        { tag: 'mo', text: ')', attributes: { stretchy: 'true' } },
      ],
    },
  ])

  // Invisible dot delimiter on one side
  assert.deepEqual(parse('\\left. \\frac{a}{b} \\right|_{x=0}').children, [
    {
      tag: 'msub',
      children: [
        {
          tag: 'mrow',
          children: [
            { tag: 'mfrac', children: [{ tag: 'mi', text: 'a' }, { tag: 'mi', text: 'b' }] },
            { tag: 'mo', text: '|', attributes: { stretchy: 'true' } },
          ],
        },
        { tag: 'mrow', children: [{ tag: 'mi', text: 'x' }, { tag: 'mo', text: '=' }, { tag: 'mn', text: '0' }] },
      ],
    },
  ])

  const pairs = [
    ['[', ']', '[', ']'],
    ['\\{', '\\}', '{', '}'],
    ['|', '|', '|', '|'],
    ['\\|', '\\|', '‖', '‖'],
    ['\\langle', '\\rangle', '⟨', '⟩'],
    ['\\lfloor', '\\rfloor', '⌊', '⌋'],
    ['\\lceil', '\\rceil', '⌈', '⌉'],
    ['/', '\\backslash', '/', '\\'],
  ]
  for (const [l, r, lText, rText] of pairs) {
    const row = parse(`\\left${l} x \\right${r}`).children[0]
    assert.equal(row.tag, 'mrow')
    assert.equal(row.children[0].text, lText)
    assert.equal(row.children[2].text, rText)
  }

  for (const prefix of ['big', 'Big', 'bigg', 'Bigg']) {
    for (const suffix of ['', 'l', 'r', 'm']) {
      const node = parse(`\\${prefix}${suffix}(`).children[0]
      assert.equal(node.tag, 'mo')
      assert.equal(node.text, '(')
      assert.equal(node.attributes.stretchy, 'true')
      assert.ok(node.attributes.minsize.endsWith('em'))
      assert.equal(node.attributes.minsize, node.attributes.maxsize)
    }
  }
})

test('Greek letters, var forms and usual math signs', () => {
  const lower = [
    ['alpha', 'α'], ['beta', 'β'], ['gamma', 'γ'], ['delta', 'δ'], ['epsilon', 'ϵ'],
    ['varepsilon', 'ε'], ['zeta', 'ζ'], ['eta', 'η'], ['theta', 'θ'], ['vartheta', 'ϑ'],
    ['iota', 'ι'], ['kappa', 'κ'], ['varkappa', 'ϰ'], ['lambda', 'λ'], ['mu', 'μ'],
    ['nu', 'ν'], ['xi', 'ξ'], ['omicron', 'ο'], ['pi', 'π'], ['varpi', 'ϖ'],
    ['rho', 'ρ'], ['varrho', 'ϱ'], ['sigma', 'σ'], ['varsigma', 'ς'], ['tau', 'τ'],
    ['upsilon', 'υ'], ['phi', 'ϕ'], ['varphi', 'φ'], ['chi', 'χ'], ['psi', 'ψ'], ['omega', 'ω'],
  ]
  for (const [cmd, expected] of lower) {
    assert.deepEqual(parse(`\\${cmd}`).children, [{ tag: 'mi', text: expected }])
  }

  assert.deepEqual(parse('\\Gamma \\Delta \\Omega').children, [
    { tag: 'mi', text: 'Γ', attributes: { mathvariant: 'normal' } },
    { tag: 'mi', text: 'Δ', attributes: { mathvariant: 'normal' } },
    { tag: 'mi', text: 'Ω', attributes: { mathvariant: 'normal' } },
  ])
  assert.deepEqual(parse('\\varGamma \\varOmega').children, [
    { tag: 'mi', text: 'Γ' },
    { tag: 'mi', text: 'Ω' },
  ])

  const signs = [
    ['partial', 'mo', '∂'], ['nabla', 'mo', '∇'], ['infty', 'mi', '∞'],
    ['pm', 'mo', '±'], ['mp', 'mo', '∓'], ['times', 'mo', '×'],
    ['cdot', 'mo', '⋅'], ['circ', 'mo', '∘'], ['degree', 'mo', '°'],
    ['ll', 'mo', '≪'], ['gg', 'mo', '≫'], ['propto', 'mo', '∝'],
    ['sim', 'mo', '∼'], ['approx', 'mo', '≈'], ['equiv', 'mo', '≡'],
    ['neq', 'mo', '≠'], ['leq', 'mo', '≤'], ['geq', 'mo', '≥'],
    ['in', 'mo', '∈'], ['notin', 'mo', '∉'], ['subset', 'mo', '⊂'],
    ['cup', 'mo', '∪'], ['cap', 'mo', '∩'], ['forall', 'mo', '∀'],
    ['exists', 'mo', '∃'], ['to', 'mo', '→'], ['Rightarrow', 'mo', '⇒'],
    ['cdots', 'mo', '⋯'], ['ldots', 'mo', '…'], ['oint', 'mo', '∮'],
  ]
  for (const [cmd, tag, text] of signs) {
    assert.deepEqual(parse(`\\${cmd}`).children, [{ tag, text }])
  }
  assert.deepEqual(parse('\\not= \\not\\in').children, [
    { tag: 'mo', text: '≠' },
    { tag: 'mo', text: '∉' },
  ])
})

test('function names render as upright mi', () => {
  for (const name of ['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'det', 'max', 'min', 'lim']) {
    assert.deepEqual(parse(`\\${name}`).children, [
      { tag: 'mi', text: name, attributes: { mathvariant: 'normal' } },
    ])
  }
})

test('font styles, operatorname and text commands use MathML Core', () => {
  assert.deepEqual(parse('\\mathrm{d}').children, [
    { tag: 'mi', text: 'd', attributes: { mathvariant: 'normal' } },
  ])
  assert.deepEqual(parse('\\mathit{x}').children, [{ tag: 'mi', text: 'x' }])
  assert.deepEqual(parse('\\mathbf{A x 2}').children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mi', text: '𝐀' },
        { tag: 'mi', text: '𝐱' },
        { tag: 'mn', text: '𝟐' },
      ],
    },
  ])
  assert.deepEqual(parse('\\boldsymbol{x \\beta}').children, [
    { tag: 'mrow', children: [{ tag: 'mi', text: '𝒙' }, { tag: 'mi', text: '𝜷' }] },
  ])
  // Unicode Letterlike holes for script and double-struck
  assert.deepEqual(parse('\\mathcal{A B L R}').children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mi', text: '𝒜' },
        { tag: 'mi', text: 'ℬ' },
        { tag: 'mi', text: 'ℒ' },
        { tag: 'mi', text: 'ℛ' },
      ],
    },
  ])
  assert.deepEqual(parse('\\mathbb{C N Q R Z A}').children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mi', text: 'ℂ' },
        { tag: 'mi', text: 'ℕ' },
        { tag: 'mi', text: 'ℚ' },
        { tag: 'mi', text: 'ℝ' },
        { tag: 'mi', text: 'ℤ' },
        { tag: 'mi', text: '𝔸' },
      ],
    },
  ])
  assert.deepEqual(parse('\\mathsf{A 1}').children, [
    { tag: 'mrow', children: [{ tag: 'mi', text: '𝖠' }, { tag: 'mn', text: '𝟣' }] },
  ])
  assert.deepEqual(parse('\\mathtt{x 0}').children, [
    { tag: 'mrow', children: [{ tag: 'mi', text: '𝚡' }, { tag: 'mn', text: '𝟶' }] },
  ])
  assert.deepEqual(parse('\\operatorname{arg\\,max}').children, [
    { tag: 'mi', text: 'arg\u2009max', attributes: { mathvariant: 'normal' } },
  ])
  assert.equal(parse('\\operatorname*{arg\\,min}_x', {}, true).children[0].tag, 'munder')
  assert.deepEqual(parse('\\text{for all }').children, [{ tag: 'mtext', text: 'for all ' }])
  assert.deepEqual(parse('\\textbf{A 1}').children, [{ tag: 'mtext', text: '𝐀 𝟏' }])
  assert.deepEqual(parse('\\textit{hi}').children, [{ tag: 'mtext', text: 'ℎ𝑖' }])
})

test('accents and over/under braces', () => {
  const overAccents = [
    ['hat', 'ˆ', 'false'],
    ['bar', '¯', 'false'],
    ['vec', '→', 'false'],
    ['dot', '˙', 'false'],
    ['ddot', '¨', 'false'],
    ['tilde', '˜', 'false'],
    ['overline', '¯', 'true'],
  ]
  for (const [cmd, symbol, stretchy] of overAccents) {
    assert.deepEqual(parse(`\\${cmd}{x}`).children, [
      {
        tag: 'mover',
        attributes: { accent: 'true' },
        children: [
          { tag: 'mi', text: 'x' },
          { tag: 'mo', text: symbol, attributes: { stretchy } },
        ],
      },
    ])
  }

  assert.deepEqual(parse('\\underline{x}').children, [
    {
      tag: 'munder',
      attributes: { accentunder: 'true' },
      children: [
        { tag: 'mi', text: 'x' },
        { tag: 'mo', text: '_', attributes: { stretchy: 'true' } },
      ],
    },
  ])

  assert.deepEqual(parse('\\overbrace{a+b}^n').children, [
    {
      tag: 'mover',
      children: [
        {
          tag: 'mover',
          children: [
            { tag: 'mrow', children: [{ tag: 'mi', text: 'a' }, { tag: 'mo', text: '+' }, { tag: 'mi', text: 'b' }] },
            { tag: 'mo', text: '⏞', attributes: { stretchy: 'true' } },
          ],
        },
        { tag: 'mi', text: 'n' },
      ],
    },
  ])

  assert.deepEqual(parse('\\underbrace{a+b}_n').children, [
    {
      tag: 'munder',
      children: [
        {
          tag: 'munder',
          children: [
            { tag: 'mrow', children: [{ tag: 'mi', text: 'a' }, { tag: 'mo', text: '+' }, { tag: 'mi', text: 'b' }] },
            { tag: 'mo', text: '⏟', attributes: { stretchy: 'true' } },
          ],
        },
        { tag: 'mi', text: 'n' },
      ],
    },
  ])
})

test('spaces produce mspace with expected widths', () => {
  const cases = [
    ['\\,', '0.167em'],
    ['\\:', '0.222em'],
    ['\\;', '0.278em'],
    ['\\!', '-0.167em'],
    ['\\quad', '1em'],
    ['\\qquad', '2em'],
    ['\\ ', '0.25em'],
    ['~', '0.278em'],
  ]
  for (const [src, width] of cases) {
    assert.deepEqual(parse(src).children, [{ tag: 'mspace', attributes: { width } }])
  }
})

test('matrix environments, cases, aligned, array and top-level alignment', () => {
  assert.deepEqual(parse('\\begin{matrix} a & b \\\\ c & d \\end{matrix}').children, [
    {
      tag: 'mtable',
      children: [
        { tag: 'mtr', children: [{ tag: 'mtd', children: [{ tag: 'mi', text: 'a' }] }, { tag: 'mtd', children: [{ tag: 'mi', text: 'b' }] }] },
        { tag: 'mtr', children: [{ tag: 'mtd', children: [{ tag: 'mi', text: 'c' }] }, { tag: 'mtd', children: [{ tag: 'mi', text: 'd' }] }] },
      ],
    },
  ])

  const wrapped = [
    ['pmatrix', '(', ')'],
    ['bmatrix', '[', ']'],
    ['vmatrix', '|', '|'],
  ]
  for (const [env, left, right] of wrapped) {
    const row = parse(`\\begin{${env}} 1 & 2 \\\\ 3 & 4 \\\\ \\end{${env}}`).children[0]
    assert.equal(row.tag, 'mrow')
    assert.equal(row.children[0].text, left)
    assert.equal(row.children[1].tag, 'mtable')
    assert.equal(row.children[1].children.length, 2)
    assert.equal(row.children[2].text, right)
  }

  const casesNode = parse('\\begin{cases} x & x \\geq 0 \\\\ -x & x < 0 \\end{cases}').children[0]
  assert.equal(casesNode.tag, 'mrow')
  assert.equal(casesNode.children.length, 2)
  assert.equal(casesNode.children[0].text, '{')
  assert.equal(casesNode.children[1].tag, 'mtable')
  assert.equal(casesNode.children[1].children.length, 2)

  assert.equal(parse('\\begin{aligned} a &= 1 \\\\ b &= 2 \\end{aligned}').children[0].tag, 'mtable')
  assert.equal(parse('\\begin{array}{l|cr} a & b & c \\end{array}').children[0].tag, 'mtable')

  // Top-level align and gather bodies
  const aligned = parse('a &= b + c \\\\[4pt] d &= e', {}, true)
  assert.equal(aligned.children.length, 1)
  assert.equal(aligned.children[0].tag, 'mtable')
  assert.equal(aligned.children[0].children.length, 2)
  assert.equal(aligned.children[0].children[0].children.length, 2)

  const gathered = parse('x = 1 \\\\ y = 2', {}, true)
  assert.equal(gathered.children[0].tag, 'mtable')
  assert.equal(gathered.children[0].children.length, 2)
  assert.equal(gathered.children[0].children[0].children.length, 1)
})

test('ignored commands draw nothing and comments run to end of line', () => {
  assert.deepEqual(
    parse('x + 1 \\label{eq:mean_1} \\nonumber \\notag \\displaystyle \\textstyle').children,
    parse('x + 1').children,
  )
  assert.deepEqual(
    parse('\\sum\\limits_{i=1}^n x_i', {}, true).children,
    parse('\\sum_{i=1}^n x_i', {}, true).children,
  )
  assert.deepEqual(
    parse('\\sum\\nolimits_{i=1}^n x_i', {}, false).children,
    parse('\\sum_{i=1}^n x_i', {}, false).children,
  )
  assert.deepEqual(
    parse('a + % \\unknown {{{ comment\nb').children,
    parse('a + b').children,
  )
})

test('linked numbers render as visual-number mrow and ignore prototype properties', () => {
  const nums = { meanA: '13.0', pVal: '< 0.001', slope: '-2.5' }
  assert.deepEqual(parse('\\meanA', nums).children, [
    { tag: 'mrow', attributes: { class: 'visual-number' }, children: [{ tag: 'mn', text: '13.0' }] },
  ])
  assert.deepEqual(parse('\\meanA{}', nums).children, parse('\\meanA', nums).children)
  assert.deepEqual(parse('\\meanA{}^2', nums).children, [
    {
      tag: 'msup',
      children: [
        { tag: 'mrow', attributes: { class: 'visual-number' }, children: [{ tag: 'mn', text: '13.0' }] },
        { tag: 'mn', text: '2' },
      ],
    },
  ])
  assert.deepEqual(parse('p \\pVal', nums).children, [
    { tag: 'mi', text: 'p' },
    {
      tag: 'mrow',
      attributes: { class: 'visual-number' },
      children: [{ tag: 'mo', text: '<' }, { tag: 'mn', text: '0.001' }],
    },
  ])
  assert.deepEqual(parse('\\slope', nums).children, [
    {
      tag: 'mrow',
      attributes: { class: 'visual-number' },
      children: [{ tag: 'mo', text: '−' }, { tag: 'mn', text: '2.5' }],
    },
  ])
  assert.deepEqual(parse('\\text{mean = \\meanA{} MPa}', nums).children, [
    {
      tag: 'mrow',
      children: [
        { tag: 'mtext', text: 'mean = ' },
        { tag: 'mrow', attributes: { class: 'visual-number' }, children: [{ tag: 'mn', text: '13.0' }] },
        { tag: 'mtext', text: ' MPa' },
      ],
    },
  ])

  // Object.hasOwn rejects prototype keys and works with null-prototype objects
  for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    assert.equal(formulaTree(`\\${key}`, nums, false), null)
  }
  const bare = Object.assign(Object.create(null), { meanA: '97' })
  assert.equal(parse('\\meanA', bare).children[0].attributes.class, 'visual-number')
})

test('escaped characters in math and text', () => {
  assert.deepEqual(parse('\\% \\& \\_ \\# \\$ \\{ \\}').children, [
    { tag: 'mo', text: '%' },
    { tag: 'mo', text: '&' },
    { tag: 'mo', text: '_' },
    { tag: 'mo', text: '#' },
    { tag: 'mo', text: '$' },
    { tag: 'mo', text: '{' },
    { tag: 'mo', text: '}' },
  ])
  assert.deepEqual(parse('\\text{50\\% \\& \\_ \\# \\$ \\{ \\}}').children, [
    { tag: 'mtext', text: '50% & _ # $ { }' },
  ])
})

test('unknown commands, bad brackets and unknown environments return null without throwing', () => {
  const bad = [
    '\\unknown',
    '\\frac{1}{\\unknown}',
    '\\text{\\unknown}',
    '\\operatorname{\\unknown}',
    '{a + b',
    'a + b}',
    '\\frac{1}',
    '\\frac{1}{2',
    '\\sqrt{x',
    '\\sqrt[3{x}',
    '\\sqrt',
    '\\binom{n}',
    '\\left( a + b',
    'a + b \\right)',
    '\\left x \\right)',
    '\\left( x \\right y',
    '\\big x',
    '\\begin{unknown} x \\end{unknown}',
    '\\begin{pmatrix} x \\end{bmatrix}',
    '\\begin{matrix} x',
    'x \\end{matrix}',
    '\\begin{array} a & b \\end{array}',
    '\\begin{array}{z} a \\end{array}',
    'x^',
    'x_',
    'x^2^3',
    'x_1_2',
    'x^2_1^3',
    'x^}',
    '{a & b}',
    '{a \\\\ b}',
    '\\frac{a & b}{c}',
    '\\left( a & b \\right)',
    '\\label{eq:1',
    '\\label x',
    '\\text{unclosed',
    '\\text{a & b}',
    '\\text{x_1}',
    '\\',
    'a \\',
    'x + $y$',
    'x # y',
  ]
  for (const input of bad) {
    assert.equal(formulaTree(input, {}, false), null, `expected null for: ${input}`)
    assert.equal(formulaTree(input, {}, true), null, `expected null in display mode for: ${input}`)
  }
})

test('nesting up to 60 works and deeper than 60 returns null', () => {
  const cases = [
    (n) => '{'.repeat(n) + 'x' + '}'.repeat(n),
    (n) => '\\sqrt{'.repeat(n) + 'x' + '}'.repeat(n),
    (n) => '\\frac{1}{'.repeat(n) + 'x' + '}'.repeat(n),
    (n) => '\\left('.repeat(n) + 'x' + '\\right)'.repeat(n),
    (n) => '\\begin{pmatrix}'.repeat(n) + 'x' + '\\end{pmatrix}'.repeat(n),
    (n) => 'x^{'.repeat(n) + '2' + '}'.repeat(n),
  ]
  for (const make of cases) {
    assert.notEqual(formulaTree(make(60), {}, false), null)
    assert.equal(formulaTree(make(61), {}, false), null)
  }
})

test('a formula with 50,000 letters parses well under a second', () => {
  const long = 'x'.repeat(50_000)
  let tree
  const elapsed = processorTime(() => (tree = formulaTree(long, {}, false)))
  assert.notEqual(tree, null)
  assert.equal(tree.children.length, 50_000)
  assert.ok(elapsed < 500, `expected < 500 ms, took ${elapsed.toFixed(1)} ms`)
})
