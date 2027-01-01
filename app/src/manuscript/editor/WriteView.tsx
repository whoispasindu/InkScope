import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useApp } from '../../shared/app.ts'
import type { Project } from '../../shared/engine.ts'
import { Icon } from '../../shared/Icon.tsx'
import { countKeys } from '../../shared/library/libraryView.ts'
import type { Paper } from '../../shared/manuscript/paperEngine.ts'
import { isCommand } from '../../shared/text.ts'
import { CitationStrip } from './CitationStrip.tsx'
import { Divider } from './Divider.tsx'
import { EditorSwitch, FormatBar } from './EditorToolbar.tsx'
import { FindBar } from './FindBar.tsx'
import type { PaperProblem } from './latexProblems.ts'
import { NumberStrip } from './NumberStrip.tsx'
import { isLatexFile } from './paperEditor.ts'
import { loadedFile, usesOf, type CitedKey } from './paperIndex.ts'
import { PdfPane } from './PdfPane.tsx'
import { ProblemList } from './ProblemList.tsx'
import { readPicture } from './readPicture.ts'
import { useCiting } from './useCiting.ts'
import type { Write } from './useWrite.ts'
import './write.css'

/** Below this width there is room for only one half */
const BOTH_FIT = 700

interface WriteViewProps {
  project: Project
  paper: Paper | null
  write: Write
  onLink: (kind: 'number' | 'graph') => void
  onLinkedNumbers: () => void
}

/** The paper as text on the left and as PDF on the right */
export function WriteView({ project, paper, write, onLink, onLinkedNumbers }: WriteViewProps) {
  const { say, openPaperFile, readPaper } = useApp()
  const { editor, show: shape, layout, writing, files, file, facts, citations, problems, pdf, now, setDialog } = write
  const { texts, pdf: compiler } = writing
  /** Counts the searches that start with the places in all files */
  const [searches, setSearches] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const isWide = useIsWide(box)
  const titles = useMemo(() => new Map([...project.graphs, ...project.figures].map(({ id, name }) => [id, name])), [project.graphs, project.figures])
  const name = now.file
  const isLocked = file?.locked ?? true
  const shown = isWide ? layout.show : layout.show === 'pdf' ? 'pdf' : 'text'
  const number = isLocked ? undefined : paper?.review.numbers.find((one) => one.name === now.number)
  const places = useMemo(() => (number ? usesOf(number.name, files.filter((one) => isLatexFile(one.name) && !one.locked)).length : 0), [number, files])

  const citing = useCiting(write)
  const cited = useMemo(() => countKeys(citations), [citations])
  const screen = useEditorScreen({ project, paper, write, addEntry: citing.addEntry })
  useEffect(() => editor.setScreen(screen))
  const attach = useEffectEvent(() => editor.attach(place.current!, screen))
  const isTextShown = shown !== 'pdf'
  useLayoutEffect(() => (isTextShown ? attach() : undefined), [editor, isTextShown])
  useEffect(() => editor.setFacts(facts), [editor, facts])
  useEffect(() => {
    const first = problems.find((problem) => problem.place)
    editor.setMistake(first ? { ...first.place!, words: first.fix?.from ?? '' } : null)
  }, [editor, problems])
  useEffect(() => {
    const { made, busy, auto } = compiler.now()
    if (!made && !busy && auto) void compiler.compile() // The files may have changed since the last PDF.
    return () => void texts.save().then(readPaper) // The other views count where each number stands.
  }, [compiler, texts, readPaper])
  const keys = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || !isCommand(event) || event.altKey || document.querySelector('dialog[open]')) return
    const run = { enter: screen.compile, f: write.find, s: screen.saves }[event.key.toLowerCase()]
    if (!run) return
    event.preventDefault()
    run()
  })
  useEffect(() => {
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])

  const fix = ({ place: wrong, fix: change }: PaperProblem) => {
    if (wrong && change && editor.correct(wrong.file, wrong.line, change.from, change.to)) void compiler.compile()
    else say('The text has changed since then. Please correct it by hand.')
  }
  const findPlaces = () => {
    editor.openFind(`\\${now.number}`)
    setSearches((before) => before + 1)
  }
  const goToCitation = ({ file: next, line, from }: CitedKey) => (next === name ? editor.select(from) : openPaperFile(next, line))
  return (
    <div className="write" ref={box}>
      {isTextShown && (
        <section className="write-text" aria-label="Text of the paper" style={shown === 'both' ? { width: `calc(${layout.part}% - 4px)` } : { flex: 1 }}>
          <EditorSwitch editor={editor} hasVisual={isLatexFile(name) && !isLocked} alone={shown === 'text'} wide={isWide} onAlone={() => shape.change({ show: !isWide ? 'pdf' : layout.show === 'text' ? 'both' : 'text' })} />
          <FormatBar editor={editor} facts={facts} figures={paper?.review.figures ?? []} titles={titles} off={isLocked || !isLatexFile(name)} onLink={onLink} cited={cited} onCite={(items) => void citing.cite(items)} />
          {now.find && <FindBar key={searches} editor={editor} files={files} everywhere={searches > 0} off={isLocked} onGo={openPaperFile} say={say} />}
          {file?.other && (
            <div className="write-note" role="alert"><Icon name="warn" /><span><strong>This file was changed here and in another program.</strong> InkScope did not save over it. Choose which text to keep.</span><button className="box" onClick={() => setDialog({ kind: 'compare' })}>Compare and choose</button></div>
          )}
          {file?.problem && <div className="write-note" role="alert"><Icon name="warn" /><span><strong>{name} is not saved.</strong> {file.problem}</span><button className="box" onClick={() => void texts.save()}>Try again</button></div>}
          {write.texts.problem && <div className="write-note" role="alert"><Icon name="warn" /><span>{write.texts.problem}</span></div>}
          {file?.locked && (
            <div className="write-note locked"><Icon name="lock" /><span>InkScope writes this file. You can read it here. To change a number, correct your data.</span><button className="box" onClick={onLinkedNumbers}>Linked numbers</button></div>
          )}
          <div className="write-place" ref={place} />
          {number && <NumberStrip number={number} places={places} onPlaces={findPlaces} />}
          {now.citation && !isLocked && now.kind === 'code' && <CitationStrip citation={now.citation} file={name} citations={citations} cited={facts.cited} onGo={goToCitation} onRemove={() => void citing.remove(now.citation!.key)} />}
          {(pdf.failed || pdf.problem) && (
            <ProblemList problems={pdf.problem ? [{ title: 'The PDF could not be made', help: pdf.problem, raw: '', place: null }] : problems} file={name} onFix={fix} onDownload={(missing) => setDialog({ kind: 'package', name: missing })} onGo={openPaperFile} />
          )}
        </section>
      )}
      {shown === 'both' && <Divider box={box} part={layout.part} onMove={(part) => shape.change({ part })} />}
      {shown !== 'text' && (
        <PdfPane
          pdf={compiler} needsPackage={problems.some((problem) => problem.missing)} alone={shown === 'pdf'} wide={isWide}
          onAlone={() => shape.change({ show: !isWide ? 'text' : layout.show === 'pdf' ? 'both' : 'pdf' })} onLog={() => setDialog({ kind: 'log' })} onSave={write.askSavePdf}
        />
      )}
    </div>
  )
}

/** What the editor can ask from the app around it */
function useEditorScreen({ project, paper, write, addEntry }: Pick<WriteViewProps, 'project' | 'paper' | 'write'> & { addEntry: (item: string) => void }) {
  const { say, showGraph, showFigure, openPaperFile } = useApp()
  const { files, main, facts, writing, editor } = write
  return {
    say, addEntry,
    saves: () => say('InkScope saves by itself while you type.'),
    compile: () => void writing.pdf.compile(),
    showCode: () => editor.show('code'),
    openFile: (written: string, kind: 'tex' | 'bib') => {
      const found = loadedFile(kind === 'bib' && !/\.bib$/i.test(written.trim()) ? `${written.trim()}.bib` : written, main, new Set(files.map((one) => one.name)))
      if (found) openPaperFile(found, 1)
      else say(`The file ${written} is not in the folder of your paper.`)
    },
    openGraph: (picture: string) => {
      const drawn = facts.graphs[picture] ?? facts.graphs[`${picture}.pdf`]
      const linked = drawn && paper?.review.figures.find((one) => one.file === drawn)
      if (!linked) return null
      return () => (project.graphs.some((graph) => graph.id === linked.figure) ? showGraph : showFigure)(linked.figure)
    },
    readPicture: (picture: string) => readPicture(picture, facts.graphs),
  }
}

function useIsWide(box: RefObject<HTMLDivElement | null>) {
  const [isWide, setIsWide] = useState(true)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([{ contentRect }]) => setIsWide(contentRect.width >= BOTH_FIT))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [box])
  return isWide
}
