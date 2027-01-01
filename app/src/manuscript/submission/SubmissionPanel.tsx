import { Fold } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import type { IconName } from '../../shared/iconPaths.ts'
import { fileSize, many } from '../../shared/text.ts'
import type { Finding } from './submissionEngine.ts'
import type { OpenSubmission } from './useSubmission.ts'

interface ZipRow {
  name: string
  size: number | null
  mark?: string
  bad?: boolean
}

/** Every file of the ZIP, and what stays out of it */
export function SubmissionPanel({ submission }: { submission: OpenSubmission }) {
  const { about, stage, findings, putIn } = submission
  if (!about) return null
  const { inside, outside, more_outside, ready } = about
  const rows = [...inside.map((file) => ({ ...file, ...markOf(file.name, findings) })), ...farPictures(findings), ...(stage === 'ready' && ready?.list ? [{ ...ready.list, mark: 'the finished reference list' }] : [])]
  return (
    <aside className="panel submit-panel" aria-label="What goes in the ZIP">
      <div tabIndex={0} role="region" aria-label="Files">
        <Fold title="In the ZIP">
          <p>{many(rows.length, 'file')}</p>
          <ul className="submit-files">
            {rows.map(({ name, size, mark, bad }: ZipRow) => (
              <li key={name} className={bad ? 'bad' : undefined}>
                <Icon name={iconOf(name)} size={16} />
                <span>{name}{mark && <small>{mark}</small>}</span>
                {size !== null && <small>{fileSize(size)}</small>}
              </li>
            ))}
          </ul>
        </Fold>
        {outside.length > 0 && (
          <Fold title="Left out">
            <p>The paper does not use these files.</p>
            <ul className="submit-files">
              {outside.map(({ name, put_in }) => (
                <li key={name}>
                  <span>{name}</span>
                  <button disabled={stage === 'busy'} aria-label={`${put_in ? 'Leave out' : 'Put in'} ${name}`} onClick={() => putIn(name, !put_in)}>{put_in ? 'Leave out' : 'Put in'}</button>
                </li>
              ))}
              {more_outside > 0 && <li><span>and {many(more_outside, 'more file')}</span></li>}
            </ul>
          </Fold>
        )}
        <Fold title="Never in the ZIP">
          <ul className="submit-never">
            <li>Your private notes in the Library</li>
            <li>Your data and reports</li>
            <li>Names of folders on your computer</li>
          </ul>
        </Fold>
      </div>
    </aside>
  )
}

function markOf(name: string, findings: Finding[]): { mark: string; bad: true } | undefined {
  const mark = (words: string) => ({ mark: words, bad: true }) as const
  for (const one of findings) {
    if (one.kind === 'fields' && one.file === name) return mark('has private lines')
    if (one.kind === 'folder' && one.file === name) return mark('has a folder of your computer')
    if (one.kind === 'edited' && one.files.includes(name)) return mark('changed outside InkScope')
  }
}

/** Files that the text needs and that are not in the ZIP */
function farPictures(findings: Finding[]): ZipRow[] {
  const names = new Map<string, string>()
  for (const one of findings) {
    if (one.kind === 'outside') names.set(one.name.split(/[\\/]/).at(-1)!, 'outside the folder')
    if (one.kind === 'missing') names.set(one.name, 'not there')
  }
  return [...names].map(([name, mark]) => ({ name, mark, size: null, bad: true }))
}

function iconOf(name: string): IconName {
  if (/(^|\/)generated\//.test(name)) return 'lock'
  if (/\.(bib|bbl)$/i.test(name)) return 'library'
  return /\.(pdf|png|jpe?g|eps)$/i.test(name) ? 'graph' : 'manuscript'
}
