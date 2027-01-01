import { useState, type ReactNode } from 'react'
import { useApp } from '../app.ts'
import { analysisInfo } from '../analysisKinds.ts'
import type { Project } from '../engine.ts'
import { kindInfo } from '../graphKinds.ts'
import { Icon } from '../Icon.tsx'
import type { IconName } from '../iconPaths.ts'
import { many } from '../text.ts'
import { useStore } from '../useStore.ts'

interface ProjectTreeProps {
  project: Project
  /** The IDs of the open sheet and the open graph */
  sheet?: string
  graph?: string
  /** The ID of the open page */
  figure?: string
  /** The ID of the open analysis */
  analysis?: string
  /** The open text file of the paper */
  text?: string
  /** A text file with a mistake */
  wrongText?: string
  onSheet: (id: string) => void
  /** Closes the list if it covers the page. */
  onPick: () => void
}

/** The sheets, graphs, pages and reports of the project, in folders. */
export function ProjectTree({ project, sheet, graph, figure, analysis, text, wrongText, onSheet, onPick }: ProjectTreeProps) {
  const { screen, show, showGraph, showFigure, showAnalysis, makeGraph, makeFigure, writing, openPaperFile } = useApp()
  const paper = useStore(writing?.texts ?? null)
  const pick = (act: () => void) => () => {
    act()
    onPick()
  }
  return (
    <div className="project-tree">
      <Folder name="Sheets" icon="sheets" color="var(--icon-table)">
        {project.tables.map((item) => (
          <Leaf key={item.id} text={`${item.name} · ${many(item.rows, 'row')}`} icon="table" color="var(--icon-table)" chosen={item.id === sheet} onPick={pick(() => onSheet(item.id))} />
        ))}
      </Folder>
      <Folder name="Graphs" icon="folder" color="var(--icon-folder)">
        {project.graphs.map((item) => {
          const { icon, color } = kindInfo(item.kind)
          return <Leaf key={item.id} text={item.name} icon={icon} color={color} chosen={item.id === graph} onPick={pick(() => showGraph(item.id))} />
        })}
        <Leaf text="New graph" icon="plus" color="var(--text-sidebar)" chosen={false} onPick={pick(() => makeGraph({ table: sheet ?? project.tables[0].id }))} />
      </Folder>
      {project.graphs.length > 0 && (
        <Folder name="Pages" icon="folder" color="var(--icon-folder)">
          {project.figures.map((item) => (
            <Leaf key={item.id} text={item.name} icon="layout" color="var(--icon-purple)" chosen={item.id === figure} onPick={pick(() => showFigure(item.id))} />
          ))}
          <Leaf text="New page" icon="plus" color="var(--text-sidebar)" chosen={false} onPick={pick(() => void makeFigure())} />
        </Folder>
      )}
      {project.analyses.length > 0 && (
        <Folder name="Analysis" icon="folder" color="var(--icon-folder)">
          {project.analyses.map((item) => (
            <Leaf key={item.id} text={item.name} icon={analysisInfo(item.kind).icon} color="var(--icon-purple)" chosen={item.id === analysis} onPick={pick(() => showAnalysis(item.id))} />
          ))}
        </Folder>
      )}
      {(project.paper.linked || screen === 'manuscript') && (
        <Folder name="Manuscript" icon="folder" color="var(--icon-folder)">
          {paper?.files.map(({ name, locked }) => {
            const isWrong = name === wrongText
            return <Leaf key={name} text={name} tip={isWrong ? `${name} has a mistake` : undefined} icon={locked ? 'lock' : /\.bib$/i.test(name) ? 'library' : 'manuscript'} color={isWrong ? 'var(--text-bad)' : 'var(--icon-folder)'} chosen={name === text} onPick={pick(() => openPaperFile(name))} />
          })}
          {!project.paper.linked && <Leaf text="Start or link a paper" icon="plus" color="var(--text-sidebar)" chosen={false} onPick={pick(() => show('manuscript'))} />}
        </Folder>
      )}
    </div>
  )
}

function Folder({ name, icon, color, children }: { name: string; icon: IconName; color: string; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" className="leaf project-folder" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'down' : 'next'} size={14} />
        <Icon name={icon} color={color} />
        <span>{name}</span>
      </button>
      {open && children}
    </>
  )
}

function Leaf({ text, tip, icon, color, chosen, onPick }: { text: string; tip?: string; icon: IconName; color: string; chosen: boolean; onPick: () => void }) {
  return (
    <button type="button" className="leaf project-leaf" aria-current={chosen ? 'true' : undefined} onClick={onPick}>
      <Icon name={icon} size={17} color={color} />
      <span className="cut" title={tip ?? text}>{text}</span>
    </button>
  )
}
