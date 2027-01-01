import { EditorView, WidgetType } from '@codemirror/view'
import type { MathPart } from '../formula.ts'
import { drawIcon, type IconName } from '../../../shared/iconPaths.ts'
import { deliberate, latexField, paperActions } from '../paperFacts.ts'
import type { Source } from '../paperIndex.ts'
import { drawFormula } from './mathElements.ts'

/** A part of the page with its class and what is in it. Words are never read as HTML. */
export function part<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (name) element.className = name
  element.append(...inside)
  return element
}

function button(name: string, label: string, act: () => void, ...inside: (Node | string)[]): HTMLButtonElement {
  const made = part('button', name, ...inside)
  made.type = 'button'
  made.title = label
  made.setAttribute('aria-label', label)
  made.addEventListener('mousedown', (event) => event.preventDefault()) // The cursor stays in the text.
  made.addEventListener('click', act)
  return made
}

/** Drawn again only if what it shows is different */
export abstract class Drawn extends WidgetType {
  /** Everything that it shows, in one text */
  readonly shows: string
  constructor(...shows: unknown[]) {
    super()
    this.shows = JSON.stringify(shows)
  }
  eq(other: Drawn) {
    return other.shows === this.shows
  }
}

/** Letters as they look in print, such as % for \% */
export class LettersWidget extends Drawn {
  readonly letters: string
  constructor(letters: string) {
    super(letters)
    this.letters = letters
  }
  toDOM() {
    return part('span', '', this.letters)
  }
  ignoreEvent() {
    return false
  }
}

/** “Abstract” or “Keywords” above the text */
export class NameWidget extends Drawn {
  readonly words: string
  constructor(words: string) {
    super(words)
    this.words = words
  }
  toDOM() {
    return part('span', 'visual-name', this.words)
  }
}

/** The point or the number before a part of a list */
export class PointWidget extends Drawn {
  readonly number: number
  constructor(number: number) {
    super(number)
    this.number = number
  }
  toDOM() {
    return part('span', 'visual-point', this.number ? `${this.number}.` : '•')
  }
  ignoreEvent() {
    return false
  }
}

/** Chooses the LaTeX behind a drawn part, so Delete removes it and the bar below says what it is. */
function choose(view: EditorView, drawn: HTMLElement, length: number) {
  const from = view.posAtDOM(drawn)
  view.dispatch({ selection: { anchor: from, head: from + length } })
  view.focus()
}

export class NumberWidget extends Drawn {
  readonly name: string
  readonly value: string
  readonly what: string
  constructor(name: string, value: string, what: string) {
    super(name, value, what)
    this.name = name
    this.value = value
    this.what = what
  }
  toDOM(view: EditorView) {
    const drawn = part('span', 'visual-number', this.value || `\\${this.name}`)
    drawn.title = `${this.what}, linked number \\${this.name}`
    drawn.addEventListener('mousedown', (event) => {
      event.preventDefault()
      const from = view.posAtDOM(drawn)
      choose(view, drawn, this.name.length + (view.state.sliceDoc(from + this.name.length + 1, from + this.name.length + 3) === '{}' ? 3 : 1))
    })
    return drawn
  }
}

/** A source, a reference or a label */
export class TagWidget extends Drawn {
  readonly kind: 'source' | 'reference' | 'label'
  readonly words: string
  constructor(kind: TagWidget['kind'], words: string) {
    super(kind, words)
    this.kind = kind
    this.words = words
  }
  toDOM(view?: EditorView) {
    const drawn = part('span', `visual-tag visual-${this.kind}`, drawIcon(this.kind === 'source' ? 'library' : 'tag'), this.words)
    drawn.title = { source: 'A source from your .bib file', reference: 'A reference to this label', label: 'A label, so the text can refer to this place' }[this.kind]
    if (view) drawn.addEventListener('mousedown', (event) => {
      event.preventDefault()
      openTag(view, view.posAtDOM(drawn))
    })
    return drawn
  }
}

/** Puts the cursor before the last bracket of a command, so its LaTeX is shown. */
function openTag(view: EditorView, at: number) {
  const latex = view.state.field(latexField)
  const argument = latex.argument(latex.tokens[latex.tokenAt(at)])
  if (!argument) return
  view.dispatch({ selection: { anchor: argument.to }, annotations: deliberate.of(true) })
  view.focus()
}

/** Puts the cursor at the end of a formula, so its LaTeX is shown. */
function openFormula(view: EditorView, at: number) {
  const latex = view.state.field(latexField)
  const token = latex.tokens[latex.tokenAt(at)]
  const inside = token?.kind === 'math' ? token.inner! : latex.environments.find(({ from }) => from >= at)?.body
  if (!inside) return
  const written = latex.text.slice(inside.from, inside.to)
  view.dispatch({ selection: { anchor: inside.from + (token.display === false ? written : written.trimEnd()).length }, annotations: deliberate.of(true), scrollIntoView: true })
  view.focus()
}

/** A formula. A click shows its LaTeX. */
export class FormulaWidget extends Drawn {
  readonly parts: MathPart
  readonly isLine: boolean
  constructor(parts: MathPart, isLine: boolean) {
    super(parts, isLine)
    this.parts = parts
    this.isLine = isLine
  }
  toDOM(view: EditorView) {
    const open = () => openFormula(view, view.posAtDOM(drawn))
    const drawn: HTMLElement = this.isLine ? button('visual-formula-line', 'Edit this formula', open, drawFormula(this.parts)) : part('span', 'visual-formula', drawFormula(this.parts))
    if (!this.isLine) {
      drawn.title = 'Click to edit this formula'
      drawn.addEventListener('mousedown', (event) => {
        event.preventDefault()
        open()
      })
    }
    return drawn
  }
}

/** A card for whole lines, with a button */
export class ButtonCard extends Drawn {
  readonly icon: IconName
  readonly title: string
  readonly more: string
  readonly action: string
  readonly what: { act: 'code' } | { act: 'tex'; written: string }
  constructor(icon: IconName, title: string, more: string, action: string, what: ButtonCard['what']) {
    super(icon, title, more, action, what)
    this.icon = icon
    this.title = title
    this.more = more
    this.action = action
    this.what = what
  }
  toDOM(view: EditorView) {
    const act = () => (this.what.act === 'code' ? view.state.facet(paperActions).showCode() : view.state.facet(paperActions).openFile(this.what.written, 'tex'))
    return part('div', 'visual-line-card', part('div', '', drawIcon(this.icon), part('span', '', part('strong', '', this.title), this.more && `, ${this.more}`), button('box', `${this.action}: ${this.title}`, act, this.action)))
  }
}

const MOST_SOURCES = 100

/** The list of sources. Its order in print comes from the style of the journal. */
export class SourcesWidget extends Drawn {
  readonly sources: readonly Source[]
  readonly files: string[]
  constructor(sources: readonly Source[], files: string[]) {
    super(sources, files)
    this.sources = sources
    this.files = files
  }
  toDOM(view: EditorView) {
    const entries = this.sources.slice(0, MOST_SOURCES).map(({ key, author, title, where, year }) => {
      const words = [author, title].filter(Boolean).map((text) => `${text.replace(/\.$/, '')}. `)
      return part('div', '', part('span', 'visual-tag', key), ' ', ...words, ...(where ? [part('i', '', where), year && ', '] : []), year && `${year}.`)
    })
    const more = this.sources.length - entries.length
    const files = this.files.map((written) => button('box', `Open ${written}.bib`, () => view.state.facet(paperActions).openFile(written, 'bib'), `Open ${written.trim().replace(/(\.bib)?$/, '.bib')}`))
    return part('div', 'visual-sources', part('div', 'visual-sources-title', 'References'), ...(entries.length ? entries : [part('div', 'visual-quiet', 'No sources yet.')]), ...(more > 0 ? [part('div', 'visual-quiet', `and ${more} more`)] : []), ...files)
  }
}

/** The line above LaTeX that stays LaTeX */
export class WhyCode extends Drawn {
  readonly isUnknown: boolean
  constructor(isUnknown: boolean) {
    super(isUnknown)
    this.isUnknown = isUnknown
  }
  toDOM() {
    return part('div', 'visual-why', this.isUnknown ? 'InkScope cannot show this part yet, so it stays as LaTeX.' : 'The LaTeX of this formula')
  }
}

/** The picture of a figure. `graph` changes with the picture of InkScope, so it is read again. */
export class PictureWidget extends Drawn {
  readonly picture: string
  constructor(picture: string, graph: string) {
    super(picture, graph)
    this.picture = picture
  }
  toDOM(view: EditorView) {
    const { readPicture, openGraph } = view.state.facet(paperActions)
    const paper = part('span', 'visual-paper', 'Reading the picture…')
    readPicture(this.picture).then(
      (address) => {
        const image = part('img', '')
        image.alt = this.picture
        image.draggable = false
        image.addEventListener('load', () => view.requestMeasure())
        image.src = address
        paper.replaceChildren(image)
      },
      (problem: Error) => paper.replaceChildren(problem.message),
    ).finally(() => view.requestMeasure())
    const open = openGraph(this.picture)
    return part('span', 'visual-card-part', paper, ...(open ? [button('box visual-pen', 'Open this graph', open, drawIcon('pen'))] : []))
  }
}

/** What comes after the caption: a table if it is there, and the label */
export class EndOfCard extends Drawn {
  readonly content: WidgetType | null
  readonly label: string
  constructor(content: Drawn | null, label: string) {
    super(content?.shows, label)
    this.content = content
    this.label = label
  }
  toDOM(view: EditorView) {
    const content = this.content?.toDOM(view)
    return part('span', 'visual-card-part', ...(content ? [content] : []), ...(this.label ? [new TagWidget('label', this.label).toDOM()] : []))
  }
  updateDOM(drawn: HTMLElement, view: EditorView, before: this) {
    return this.label === before.label && Boolean(this.content && before.content && this.content.updateDOM(drawn.firstElementChild as HTMLElement, view, before.content))
  }
}
