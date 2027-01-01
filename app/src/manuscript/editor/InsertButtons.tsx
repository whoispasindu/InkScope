import { useState } from 'react'
import { MenuButton } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import type { PaperFigure } from '../../shared/manuscript/paperEngine.ts'
import { PaperPicture } from '../PaperPicture.tsx'
import { commandOf } from '../paperWords.ts'
import { formulaSign } from './formulaSigns.ts'
import type { PaperFacts } from './paperFacts.ts'
import { PopButton } from './PopButton.tsx'

const SIGNS = ['alpha', 'beta', 'gamma', 'delta', 'varepsilon', 'eta', 'theta', 'lambda', 'mu', 'pi', 'rho', 'sigma', 'tau', 'phi', 'omega', 'Delta', 'Omega', 'pm', 'times', 'cdot', 'leq', 'geq', 'neq', 'approx', 'partial', 'infty', 'sum', 'int', 'to', 'circ'] as const

/** Linked numbers, with a search field */
export function NumberButton({ numbers, off, onInsert, onLink }: { numbers: PaperFacts['numbers']; off: boolean; onInsert: (code: string) => void; onLink: () => void }) {
  return (
    <PopButton name="Insert a linked number" off={off} className="write-number-button" face={<><Icon name="link" size={16} color="var(--icon-purple)" />Number</>}>
      {(close) => (
        <NumberList
          numbers={numbers}
          onInsert={(code) => {
            close()
            onInsert(code)
          }}
          onLink={() => {
            close()
            onLink()
          }}
        />
      )}
    </PopButton>
  )
}

function NumberList({ numbers, onInsert, onLink }: { numbers: PaperFacts['numbers']; onInsert: (code: string) => void; onLink: () => void }) {
  const [words, setWords] = useState('')
  const found = Object.entries(numbers).filter(([name, { what }]) => `${name} ${what}`.toLowerCase().includes(words.trim().toLowerCase()))
  return (
    <form
      className="write-numbers"
      onSubmit={(event) => {
        event.preventDefault()
        if (found.length) onInsert(commandOf(found[0][0]))
      }}
    >
      <input autoFocus value={words} placeholder="Search, for example: batch A" aria-label="Search linked numbers" onChange={(event) => setWords(event.target.value)} />
      <div className="write-pop-list">
        {found.map(([name, { value, what }]) => (
          <button key={name} type="button" onClick={() => onInsert(commandOf(name))}>
            <span><span className="mono">\{name}</span><small>{what}</small></span>
            <strong>{value || '–'}</strong>
          </button>
        ))}
        {!found.length && <p className="hint">{words.trim() ? 'No linked number has this name.' : 'No linked numbers yet.'}</p>}
      </div>
      <button type="button" className="box" onClick={onLink}><Icon name="plus" size={15} />Link another number</button>
    </form>
  )
}

/** Linked graphs and pages. `titles` has the name of each one in the project, by its ID. */
export function GraphButton({ figures, titles, off, onInsert, onLink }: { figures: PaperFigure[]; titles: ReadonlyMap<string, string>; off: boolean; onInsert: (figure: PaperFigure) => void; onLink: () => void }) {
  return (
    <PopButton name="Insert a linked graph" off={off} className="tool" face={<Icon name="graph" size={17} color="var(--icon-blue)" />}>
      {(close) => (
        <div className="write-graphs">
          <div className="write-pop-list">
            {figures.map((figure) => (
              <button
                key={figure.id}
                onClick={() => {
                  close()
                  onInsert(figure)
                }}
              >
                {figure.file ? <PaperPicture file={figure.file} label="" /> : <span className="paper-picture empty">Not in the paper yet</span>}
                <span><strong>{titles.get(figure.figure) ?? figure.name}</strong><small>{figure.name}.pdf</small></span>
              </button>
            ))}
            {!figures.length && <p className="hint">No linked graphs yet.</p>}
          </div>
          <button
            className="box"
            onClick={() => {
              close()
              onLink()
            }}
          >
            <Icon name="plus" size={15} />Link another graph
          </button>
        </div>
      )}
    </PopButton>
  )
}

export function SignButton({ off, onInsert }: { off: boolean; onInsert: (name: string) => void }) {
  return (
    <PopButton name="Insert a symbol" off={off} className="tool write-sign" face="Ω">
      {(close) => (
        <div className="write-signs">
          {SIGNS.map((name) => (
            <button
              key={name}
              title={`\\${name}`}
              aria-label={`\\${name}`}
              onClick={() => {
                close()
                onInsert(name)
              }}
            >
              {formulaSign(name)}
            </button>
          ))}
        </div>
      )}
    </PopButton>
  )
}

const NOTHING = [{ text: 'Nothing to choose yet', off: true, run: () => {} }]

/** The sources of the .bib files, and the labels in the text */
export function CiteButtons({ facts, off, onInsert }: { facts: PaperFacts; off: boolean; onInsert: (code: string) => void }) {
  const sources = facts.sources.map(({ key, title, author }) => ({ id: key, text: key, more: title || author, run: () => onInsert(`\\cite{${key}}`) }))
  const labels = facts.labels.map((label) => ({ id: label, text: label, run: () => onInsert(`\\ref{${label}}`) }))
  if (off) return <><button className="tool" disabled aria-label="Cite a source"><Icon name="library" size={17} /></button><button className="tool" disabled aria-label="Refer to a label"><Icon name="tag" size={17} /></button></>
  return (
    <>
      <MenuButton className="tool" title="Cite a source of your .bib file" label="Cite a source" items={sources.length ? sources : NOTHING}><Icon name="library" size={17} /></MenuButton>
      <MenuButton right className="tool" title="Refer to a figure, table or section" label="Refer to a label" items={labels.length ? labels : NOTHING}><Icon name="tag" size={17} /></MenuButton>
    </>
  )
}
