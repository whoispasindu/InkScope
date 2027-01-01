import { useState } from 'react'
import { useApp } from '../../shared/app.ts'
import type { CitedPlace, ItemForm, Repair } from '../../shared/library/libraryEngine.ts'
import { addEntries } from '../../shared/library/paperEntries.ts'
import '../../shared/library/reference.css'
import { many } from '../../shared/text.ts'
import { ChooseItemDialog } from './ChooseItemDialog.tsx'
import './repair.css'

function formForKey(key: string): Partial<ItemForm> {
  const year = key.match(/(?<!\d)(\d{4})(?!\d)/)?.[1]
  return year ? { key, year } : { key }
}

function lineSpan(line: number, lastLine: number): string {
  return line === lastLine ? `Line ${line}` : `Lines ${line} to ${lastLine}`
}

function repairKey(repair: Repair): string {
  return repair.kind === 'twice'
    ? `twice:${repair.key}:${repair.entries[0].file}:${repair.entries[0].at}`
    : `${repair.kind}:${repair.key}:${repair.place.file}:${repair.place.at}`
}

/** Lists broken citations and duplicate .bib entries in the linked paper, with one-click fixes. */
export function RepairView({ onForm, onImport }: { onForm: (form: Partial<ItemForm>) => void; onImport: () => void }) {
  const { library: loaded, waiting, openPaperFile, changeLibrary, attempt, readLibrary, say, writing } = useApp()
  const [choosing, setChoosing] = useState<CitedPlace | null>(null)
  const [adding, setAdding] = useState(false)

  const library = loaded!
  const repairs = library.repairs
  const bibFile = library.file || 'refs.bib'
  const busy = waiting > 0 || adding

  const head = !library.has_paper
    ? 'Citations to repair'
    : repairs.length
      ? `${many(repairs.length, 'citation')} to repair`
      : 'All citations are in order'
  const intro = !library.has_paper
    ? 'Link your paper on the Manuscript tab. Then InkScope checks its citations.'
    : repairs.length
      ? 'InkScope shows you each place. Nothing changes before you press a button.'
      : 'Every citation in your paper has one item in your library.'

  const replaceWith = async (place: CitedPlace, item: string) => {
    const done = await changeLibrary('change_citation', {
      file: place.file,
      at: place.at,
      stamp: place.stamp,
      item,
    })
    if (!done) return
    setChoosing(null)
    say(`Changed in ${place.file}, line ${place.line}. Undo brings the old key back.`)
  }

  const addEntry = async (key: string) => {
    const item = library.items.find((one) => one.key === key)
    if (!item || !writing) return
    setAdding(true)
    await attempt(async () => {
      if (await addEntries(writing.texts, [item.id])) say(`${key} is in ${bibFile} now.`)
      readLibrary()
    })
    setAdding(false)
  }

  const keepEntry = async (repair: Extract<Repair, { kind: 'twice' }>, keep: 'first' | 'second') => {
    const drop = keep === 'first' ? repair.entries[1] : repair.entries[0]
    const which = keep === 'first' ? 'second' : 'first'
    const done = await changeLibrary('keep_entry', { file: drop.file, at: drop.at, key: repair.key })
    if (done) say(`The ${which} entry is removed from ${drop.file}. Undo brings it back.`)
  }

  return (
    <div className="repair-scroll" role="region" aria-label="Citations to repair" tabIndex={0}>
      <div className="repair-page">
        <h1 className="repair-head">{head}</h1>
        <p className="repair-intro">{intro}</p>

        {library.has_paper &&
          repairs.map((repair) => {
            if (repair.kind === 'twice') {
              const [first, second] = repair.entries
              const sameFile = first.file === second.file
              const placeText = sameFile ? `${first.file}, lines ${first.line} and ${second.line}` : `${first.file}, line ${first.line}`
              return (
                <section key={repairKey(repair)} className="repair-card">
                  <div className="repair-card-head">
                    <strong>{first.file} has the key {repair.key} twice</strong>
                    <button type="button" className="repair-place" onClick={() => openPaperFile(first.file, first.line)}>
                      {placeText}
                    </button>
                  </div>
                  <div className="repair-card-body">
                    <div className="repair-two">
                      {repair.entries.map((entry, index) => (
                        <div key={`${entry.file}:${entry.at}:${index}`} className="repair-entry">
                          <div className="repair-entry-head">
                            {sameFile ? lineSpan(entry.line, entry.last_line) : `${entry.file}, ${lineSpan(entry.line, entry.last_line).toLowerCase()}`}
                          </div>
                          <pre className="cite-entry">
                            {entry.lines.map((line, i) => (
                              <span key={i} className={line.differs ? 'repair-line differs' : 'repair-line'}>
                                {line.text || ' '}
                              </span>
                            ))}
                          </pre>
                        </div>
                      ))}
                    </div>
                    <p className="hint">LaTeX stops or uses only the first one. InkScope removes the entry that you do not keep.</p>
                    <div className="repair-actions">
                      <button type="button" className="main" disabled={busy} onClick={() => void keepEntry(repair, 'first')}>
                        Keep the first
                      </button>
                      <button type="button" className="box" disabled={busy} onClick={() => void keepEntry(repair, 'second')}>
                        Keep the second
                      </button>
                    </div>
                  </div>
                </section>
              )
            }

            const { place, meant } = repair
            const title = repair.kind === 'absent' ? `${repair.key} is not in ${bibFile}` : `${repair.key} is not in your library`
            const placeText = `${place.file}, line ${place.line}`

            return (
              <section key={repairKey(repair)} className="repair-card">
                <div className="repair-card-head">
                  <strong>{title}</strong>
                  <button type="button" className="repair-place" onClick={() => openPaperFile(place.file, place.line)}>
                    {placeText}
                  </button>
                </div>
                <div className="repair-card-body">
                  <div className="cite-sentence">
                    <span>{place.before}</span>
                    <span className={repair.kind === 'typo' ? 'gone' : 'here'}>[{repair.key}]</span>
                    {repair.kind === 'typo' && meant && (
                      <>
                        {' '}
                        <span className="new">[{meant.key}]</span>
                      </>
                    )}
                    <span>{place.after}</span>
                  </div>

                  {repair.kind === 'lost' && (
                    <>
                      <p className="hint">The PDF shows a question mark here. InkScope does not guess which work you mean.</p>
                      <div className="repair-actions">
                        <button type="button" className="main" disabled={busy} onClick={() => onForm(formForKey(repair.key))}>
                          Make this item…
                        </button>
                        <button type="button" className="box" disabled={busy} onClick={onImport}>
                          Import a .bib file…
                        </button>
                        <button type="button" className="box" disabled={busy} onClick={() => setChoosing(place)}>
                          Choose another item…
                        </button>
                      </div>
                    </>
                  )}

                  {repair.kind === 'typo' && meant && (
                    <>
                      <p className="hint">
                        {meant.title
                          ? `Did you mean ${meant.key}, “${meant.title}”? InkScope changes only this place.`
                          : `Did you mean ${meant.key}? InkScope changes only this place.`}
                      </p>
                      <div className="repair-actions">
                        <button type="button" className="main" disabled={busy} onClick={() => void replaceWith(place, meant.item)}>
                          Change it to {meant.key}
                        </button>
                        <button type="button" className="box" disabled={busy} onClick={() => setChoosing(place)}>
                          Choose another item…
                        </button>
                      </div>
                    </>
                  )}

                  {repair.kind === 'absent' && (
                    <>
                      <p className="hint">The item is in your library, but the .bib file of your paper does not have it. The PDF shows a question mark here.</p>
                      <div className="repair-actions">
                        <button
                          type="button"
                          className="main"
                          disabled={busy || !library.items.some((one) => one.key === repair.key)}
                          onClick={() => void addEntry(repair.key)}
                        >
                          Add it to {bibFile}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </section>
            )
          })}
      </div>

      {choosing && <ChooseItemDialog place={choosing} off={busy} onChoose={(item) => void replaceWith(choosing, item)} onClose={() => setChoosing(null)} />}
    </div>
  )
}
