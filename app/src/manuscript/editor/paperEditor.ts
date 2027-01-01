import { acceptCompletion, closeBrackets, closeBracketsKeymap, completionStatus } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, redoDepth, undo, undoDepth } from '@codemirror/commands'
import { closeSearchPanel, findNext, findPrevious, getSearchQuery, openSearchPanel, replaceAll, search, SearchQuery, setSearchQuery } from '@codemirror/search'
import { Annotation, Compartment, EditorState, Prec, type Extension, type StateEffect, Transaction } from '@codemirror/state'
import { drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, type Command, type ViewUpdate } from '@codemirror/view'
import type { PaperPdf } from '../../shared/manuscript/paperPdf.ts'
import type { PaperText, PaperTexts } from '../../shared/manuscript/paperTexts.ts'
import { Store } from '../../shared/store.ts'
import { levelAt, numberAt, toggleStyle, type TextLevel } from './editorCommands.ts'
import { citeMark, setCiteMark } from './citeMark.ts'
import { latexColors, mistakeField, setMistake } from './latexColors.ts'
import { deliberate, factsField, latexField, paperActions, setFacts, type PaperActions, type PaperFacts } from './paperFacts.ts'
import { citationAt } from './paperIndex.ts'
import { smallestChange } from './smallestChange.ts'
import { suggestions } from './suggestions.ts'
import { visualField } from './visual/visualField.ts'
import { visualKeys } from './visual/visualKeys.ts'
import { visualRules } from './visual/visualRules.ts'

export type EditorKind = 'code' | 'visual'

interface EditorNow {
  /** The open file, or empty before the first one */
  file: string
  /** What the user chose. A file such as refs.bib has only the Code Editor. */
  wanted: EditorKind
  kind: EditorKind
  line: number
  level: TextLevel | null
  /** The linked number at the cursor, or empty */
  number: string
  /** The key of the citation at the cursor, and where it starts */
  citation: { key: string; from: number } | null
  canUndo: boolean
  canRedo: boolean
  /** Null if the user does not search. `at` is the number of the chosen place, or 0. */
  find: { words: string; replace: string; count: number; at: number } | null
}

/** What the screen gives to the editor */
interface EditorScreen extends PaperActions {
  compile: () => void
  /** Says that no one needs to save by hand */
  saves: () => void
}

/** A change that came from the file, and not from the user */
const fromFile = Annotation.define<boolean>()

export const isLatexFile = (name: string) => /\.tex$/i.test(name)

const CODE: Extension = [
  lineNumbers(), highlightActiveLine(), highlightActiveLineGutter(), latexColors, closeBrackets(),
  EditorState.languageData.of(() => [{ closeBrackets: { brackets: ['{', '['] }, commentTokens: { line: '%' } }]),
  keymap.of([...closeBracketsKeymap, indentWithTab]), EditorView.editorAttributes.of({ class: 'code-editor' }),
]
const VISUAL: Extension = [visualField, visualRules, visualKeys, EditorView.editorAttributes.of({ class: 'visual-editor' })]

/** The Code Editor and the Visual Editor of a paper. Both are one text with two looks. Each file keeps its own cursor and its own undo. */
export class PaperEditor extends Store<EditorNow> {
  #texts: PaperTexts
  #pdf: PaperPdf
  #screen: EditorScreen | null = null
  #view: EditorView
  #look = new Compartment()
  #locked = new Compartment()
  #extensions: Extension
  /** The files that were open before, with their cursor and their undo */
  #left = new Map<string, { state: EditorState; scroll: StateEffect<unknown> }>()
  #facts: PaperFacts | null = null
  #mistake: { file: string; line: number; words: string } | null = null
  /** The text in the editor now */
  #text = ''
  /** True if the PDF does not have the last typed letters */
  #isNew = false

  constructor(texts: PaperTexts, pdf: PaperPdf) {
    super({ file: '', wanted: 'code', kind: 'code', line: 1, level: 'text', number: '', citation: null, canUndo: false, canRedo: false, find: null })
    this.#texts = texts
    this.#pdf = pdf
    const ask = (): EditorScreen => this.#screen!
    this.#extensions = [
      history(), drawSelection(), dropCursor(), EditorView.lineWrapping, factsField, latexField, suggestions, mistakeField, citeMark,
      search({ createPanel: () => ({ dom: document.createElement('div') }) }), // Our own find bar is above the text.
      paperActions.of({
        openFile: (...file) => ask().openFile(...file), openGraph: (picture) => ask().openGraph(picture), readPicture: (picture) => ask().readPicture(picture),
        showCode: () => this.show('code'), say: (words) => ask().say(words), addEntry: (item) => ask().addEntry(item),
      }),
      Prec.highest(keymap.of([// A list that opened a moment ago does not take the key yet. Then nothing happens, and the line does not move.
        { key: 'Tab', run: (view) => acceptCompletion(view) || completionStatus(view.state) === 'active' }])),
      Prec.high(keymap.of([
        { key: 'Mod-b', run: toggleStyle('bold') }, { key: 'Mod-i', run: toggleStyle('italic') },
        { key: 'Mod-Enter', run: () => (ask().compile(), true) },
        { key: 'Mod-s', run: () => (ask().saves(), true) },
        { key: 'Mod-f', run: () => (this.openFind(), true) },
        { key: 'Escape', run: () => this.#closeFind() },
      ])),
      keymap.of([...historyKeymap, ...defaultKeymap]),
      EditorView.updateListener.of((update) => this.#heard(update)),
    ]
    this.#view = new EditorView({ state: EditorState.create() })
    texts.subscribe(() => this.#readAgain())
    this.#readAgain()
  }

  /** Shows the editor in this part of the page. The answer takes it away again. */
  attach(place: HTMLElement, screen: EditorScreen): () => void {
    this.#screen = screen
    place.append(this.#view.dom)
    this.#view.requestMeasure()
    const scroll = this.#left.get(this.now().file)?.scroll
    this.#view.dispatch({ effects: scroll ?? EditorView.scrollIntoView(this.#view.state.selection.main.head, { y: 'center' }) })
    return () => {
      this.#keep()
      this.#view.dom.remove()
    }
  }

  setScreen(screen: EditorScreen) {
    this.#screen = screen
  }

  /** The text of the open file, with what was typed a moment ago */
  get text() {
    return this.#text
  }

  /** Puts the cursor at a place of the open file. */
  select(at: number) {
    this.#view.dispatch({ selection: { anchor: Math.min(at, this.#view.state.doc.length) }, effects: EditorView.scrollIntoView(at, { y: 'center' }) })
    this.#view.focus()
  }

  /** Marks the cursor while a small window has the focus. The text moves so that the line is not behind the window, which ends at `below`. */
  markCursor(below: number): () => void {
    const { head } = this.#view.state.selection.main
    this.#view.dispatch({ effects: setCiteMark.of(head) })
    const at = this.#view.coordsAtPos(head)
    if (at && at.top < below) this.#view.scrollDOM.scrollTop -= below - at.top
    return () => this.#view.dispatch({ effects: setCiteMark.of(null) })
  }

  /** The open file and its cursor. Null before the first file */
  place(): { file: string; at: number } | null {
    const { file } = this.now()
    return file ? { file, at: this.#view.state.selection.main.head } : null
  }

  focus() {
    this.#view.focus()
  }

  /** Opens a file, and goes to a line if there is one. */
  open(name: string, line?: number) {
    const file = this.#file(name)
    if (!file) return
    if (name !== this.now().file) {
      this.#keep()
      const before = this.#left.get(name)
      this.#text = before ? before.state.doc.toString() : file.text
      this.#view.setState(before?.state ?? EditorState.create({ doc: file.text, extensions: [this.#extensions, this.#look.of([]), this.#locked.of([])] }))
      this.set({ file: name })
      this.#match(file)
      this.#dress(file)
      if (before) this.#view.dispatch({ effects: before.scroll })
      if (this.now().find) this.openFind()
    }
    if (line) this.goTo(line)
  }

  goTo(line: number) {
    const { doc } = this.#view.state
    const { from } = doc.line(Math.max(1, Math.min(line, doc.lines)))
    this.#left.delete(this.now().file) // The old scroll position
    this.#view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }) })
    this.#view.focus()
  }

  /** Changes between the Code Editor and the Visual Editor, at the same line. */
  show(wanted: EditorKind) {
    const file = this.#file(this.now().file)
    if (!file || wanted === this.now().wanted) return
    if (wanted === 'visual') this.#closeFind()
    this.set({ wanted })
    this.#dress(file)
    this.#view.dispatch({ effects: EditorView.scrollIntoView(this.#view.state.selection.main.head, { y: 'center' }) })
    this.#view.focus()
  }

  /** A button of the toolbar */
  run(command: Command) {
    command(this.#view)
    this.#view.focus()
  }

  undo = () => void undo(this.#view)
  redo = () => void redo(this.#view)

  setFacts(facts: PaperFacts) {
    this.#facts = facts
    this.#view.dispatch({ effects: this.#factsHere() })
  }

  /** Marks the line with a mistake. Null takes the mark away. */
  setMistake(mistake: { file: string; line: number; words: string } | null) {
    this.#mistake = mistake
    this.#view.dispatch({ effects: setMistake.of(mistake?.file === this.now().file ? mistake : null) })
    // The list of mistakes takes some of the room, so the line where the user types could be hidden behind it.
    if (mistake && this.#view.hasFocus) requestAnimationFrame(() => this.#view.dispatch({ effects: EditorView.scrollIntoView(this.#view.state.selection.main.head, { yMargin: 21 }) }))
  }

  /** Changes some words in a line, and not the whole text. Answers false if they are not there any more. */
  correct(name: string, line: number, from: string, to: string): boolean {
    this.open(name, line)
    const { from: start, text } = this.#view.state.doc.line(Math.min(line, this.#view.state.doc.lines))
    const at = text.indexOf(from)
    if (at < 0) return false
    this.#view.dispatch({ changes: { from: start + at, to: start + at + from.length, insert: to }, selection: { anchor: start + at + to.length }, annotations: deliberate.of(true), userEvent: 'input.command' })
    return true
  }

  /** Searches for these words, or for the chosen ones. */
  openFind(wanted = '') {
    const { find, kind } = this.now()
    if (kind === 'visual') this.show('code')
    const { state } = this.#view
    const chosen = state.sliceDoc(state.selection.main.from, state.selection.main.to)
    const words = wanted || (chosen.includes('\n') ? '' : chosen) || find?.words || ''
    openSearchPanel(this.#view)
    this.findWords(words, find?.replace ?? '')
  }

  closeFind = () => {
    this.#closeFind()
    this.#view.focus()
  }

  findWords(words: string, replace: string) {
    this.#view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: words, replace, literal: true })) })
    this.#countFound()
  }

  findNext = (way: 1 | -1) => void (way > 0 ? findNext : findPrevious)(this.#view)

  /** Answers how many places changed. */
  replaceAll(): number {
    const count = this.now().find?.count ?? 0
    if (this.#view.state.readOnly || !count) return 0
    replaceAll(this.#view)
    return count
  }

  #closeFind(): boolean {
    if (!this.now().find) return false
    closeSearchPanel(this.#view)
    this.set({ find: null })
    return true
  }

  #countFound() {
    const { state } = this.#view
    const query = getSearchQuery(state)
    const { from, to } = state.selection.main
    let count = 0
    let at = 0
    if (query.valid) {
      const places = query.getCursor(state)
      for (let place = places.next(); !place.done; place = places.next()) {
        count++
        if (place.value.from === from && place.value.to === to) at = count
      }
    }
    this.set({ find: { words: query.search, replace: query.replace, count, at } })
  }

  #file = (name: string) => this.#texts.now().files.find((file) => file.name === name)

  #keep() {
    if (this.now().file) this.#left.set(this.now().file, { state: this.#view.state, scroll: this.#view.scrollSnapshot() })
  }

  #factsHere = () => (this.#facts ? [setFacts.of({ ...this.#facts, isLatex: isLatexFile(this.now().file) })] : [])

  /** The look, the lock, the facts and the marks that belong to this file now */
  #dress({ name, locked }: PaperText) {
    const kind = this.now().wanted === 'visual' && isLatexFile(name) && !locked ? 'visual' : 'code'
    const mistake = this.#mistake?.file === name ? this.#mistake : null
    this.#view.dispatch({
      effects: [
        this.#look.reconfigure(kind === 'visual' ? VISUAL : CODE), setMistake.of(mistake), ...this.#factsHere(),
        this.#locked.reconfigure([EditorState.readOnly.of(locked), EditorState.changeFilter.of((change) => !locked || change.annotation(fromFile) === true), EditorView.contentAttributes.of({ 'aria-label': `${kind === 'visual' ? 'Visual Editor' : 'LaTeX text'}, ${name}`, 'aria-readonly': String(locked) })]),
      ],
    })
    this.set({ kind })
    this.#tell()
  }

  /** Shows what another program saved, or what the user chose to keep. */
  #match({ text }: PaperText) {
    if (text === this.#text) return
    const change = smallestChange(this.#text, text)
    this.#text = text
    this.#view.dispatch({ changes: change, annotations: [fromFile.of(true), deliberate.of(true), Transaction.addToHistory.of(false)] })
  }

  #readAgain() {
    const { main, ready, files } = this.#texts.now()
    if (!ready) return
    for (const name of this.#left.keys()) if (!this.#file(name)) this.#left.delete(name)
    const file = this.#file(this.now().file)
    if (file) this.#match(file)
    else this.open(this.#file(main)?.name ?? files[0]?.name ?? '')
  }

  #heard(update: ViewUpdate) {
    const { state, docChanged } = update
    const isTyped = docChanged && !update.transactions.some((change) => change.annotation(fromFile))
    if (docChanged) this.#text = state.doc.toString()
    if (isTyped) {
      this.#isNew = true
      this.#texts.type(this.now().file, this.#text)
    }
    if (this.#isNew && completionStatus(state)) this.#pdf.wait() // Not in the middle of a command
    else if (this.#isNew) {
      this.#isNew = false
      this.#pdf.soon()
    }
    if (docChanged || update.selectionSet) {
      this.#tell()
      if (this.now().find) this.#countFound()
    }
  }

  /** What the toolbar and the line at the bottom show */
  #tell() {
    const { state } = this.#view
    const isLatex = isLatexFile(this.now().file)
    this.set({
      line: state.doc.lineAt(state.selection.main.head).number, level: isLatex ? levelAt(state) : null, number: isLatex ? numberAt(state) : '', citation: isLatex ? citationAt(state.field(latexField), state.selection.main.head) : null,
      canUndo: undoDepth(state) > 0, canRedo: redoDepth(state) > 0,
    })
  }
}
