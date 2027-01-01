import { hasLine, isXY } from '../shared/figure/curves.ts'
import { Icon } from '../shared/Icon.tsx'
import type { IconName } from '../shared/iconPaths.ts'
import { LayoutPictures } from './LayoutPictures.tsx'
import { panelTag } from './layouts.ts'
import { usePage } from './pageContext.ts'

interface KindButton {
  text: string
  icon: IconName
  color: string
  off: boolean
  on: boolean
  run: () => void
}

/** The bar below the page: layout pictures, graph kinds for the chosen panel and its name. */
export function PageButtons() {
  const { project, figure, place, editor, chooseLayout } = usePage()

  const record = figure.panels[place]
  const graph = record?.graph ? (project.graphs.find((item) => item.id === record.graph) ?? null) : null
  const settings = editor?.settings ?? null
  const canSimpleXY = graph !== null && (graph.kind === 'line' || graph.kind === 'scatter' || graph.kind === 'both')
  const canConnect = settings !== null && isXY(settings.kind)
  const lines = settings !== null && hasLine(settings.kind)

  const kinds: KindButton[] = [
    {
      text: 'Line',
      icon: 'lines',
      color: 'var(--icon-blue)',
      off: !canSimpleXY,
      on: settings?.kind === 'line' && settings.connect === 'straight',
      run: () => editor?.change({ kind: 'line', connect: 'straight' }),
    },
    {
      text: 'Scatter',
      icon: 'scatter',
      color: 'var(--icon-teal)',
      off: !canSimpleXY,
      on: settings?.kind === 'scatter',
      run: () => editor?.change({ kind: 'scatter' }),
    },
    {
      text: 'Line and symbol',
      icon: 'both',
      color: 'var(--icon-blue)',
      off: !canSimpleXY,
      on: settings?.kind === 'both' && settings.connect === 'straight',
      run: () => editor?.change({ kind: 'both', connect: 'straight' }),
    },
    {
      text: 'Column',
      icon: 'columns',
      color: 'var(--icon-orange)',
      off: settings?.kind !== 'column',
      on: settings?.kind === 'column',
      run: () => {},
    },
    {
      text: 'Step line',
      icon: 'step',
      color: 'var(--icon-blue)',
      off: !canConnect,
      on: lines && settings.connect === 'step',
      run: () => {
        if (!editor || !settings) return
        if (settings.kind === 'scatter') editor.change({ kind: 'line', connect: 'step' })
        else editor.change({ connect: settings.connect === 'step' ? 'straight' : 'step' })
      },
    },
    {
      text: 'Smooth line',
      icon: 'smooth',
      color: 'var(--icon-blue)',
      off: !canConnect,
      on: lines && settings.connect === 'smooth',
      run: () => {
        if (!editor || !settings) return
        if (settings.kind === 'scatter') editor.change({ kind: 'line', connect: 'smooth' })
        else editor.change({ connect: settings.connect === 'smooth' ? 'straight' : 'smooth' })
      },
    },
  ]

  const summary = graph ? `${graph.name} in panel ${panelTag(figure.letters, place)}` : 'Empty panel'

  return (
    <div className="stage-buttons">
      <LayoutPictures layout={figure.layout} onChange={chooseLayout} compact />
      <span className="project-line" />
      {kinds.map((item) => (
        <button
          key={item.text}
          type="button"
          className="tool"
          title={item.text}
          aria-label={item.text}
          disabled={item.off}
          aria-pressed={item.on}
          onClick={item.run}
        >
          <Icon name={item.icon} color={item.color} />
        </button>
      ))}
      <span className="project-space" />
      <span className="cut">{summary}</span>
    </div>
  )
}
