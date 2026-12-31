import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askEngine, EngineProblem, type Preview } from '../shared/engine.ts'

interface OriginalTextProps {
  fileId: string
  settings: Preview['settings']
}

/** Shows the start of the text file itself, with Names, Units, Data and Skipped rows marked. */
export function OriginalText({ fileId, settings }: OriginalTextProps) {
  const { say } = useApp()
  const encoding = settings.encoding ?? 'UTF-8'
  const [loaded, setLoaded] = useState<{ fileId: string; lines: string[] } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void askEngine('read_lines', { file: fileId, encoding }, { signal: controller.signal }).then(
      (lines) => {
        if (!controller.signal.aborted) setLoaded({ fileId, lines })
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error instanceof EngineProblem && error.cancelled)) return
        say(error instanceof Error ? error.message : String(error))
      },
    )
    return () => controller.abort()
  }, [fileId, encoding, say])

  const lines = loaded?.fileId === fileId ? loaded.lines : null
  if (!lines) {
    return <p className="import-loading">Reading the original text…</p>
  }

  return (
    <div className="import-raw" tabIndex={0} role="region" aria-label="The original file">
      <div className="import-raw-inner">
        {lines.map((line, index) => {
          const n = index + 1
          const isName = settings.names_row === n
          const isUnit = settings.units === 'next' && settings.names_row !== null && n === settings.names_row + 1
          const isData = n === settings.first_row
          const isSkip = n < settings.first_row && !isName && !isUnit
          const tag = isName ? 'Names' : isUnit ? 'Units' : isData ? 'Data' : isSkip ? 'Skipped' : ''
          const cls = isName || isUnit ? 'import-raw-line import-raw-label' : isSkip ? 'import-raw-line import-raw-skip' : 'import-raw-line'
          return (
            <div className={cls} key={n}>
              <span className="import-raw-num">{n}</span>
              <span className="import-raw-tag">{tag}</span>
              <span className="import-raw-text">{line.replace(/\t/g, '  →  ')}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
