import { Fragment, useRef, useState, type PointerEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Segments } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import { Desk } from '../shared/stage/Desk.tsx'
import { useExport } from './exportContext.ts'
import { paperSizeText } from './filesToMake.ts'
import { PreviewTools, type PreviewTool } from './PreviewTools.tsx'

type EyeMode = 'color' | 'gray' | 'blind'
type SizeMode = 'fit' | 'real'

const SIZE_OPTIONS: readonly (readonly [SizeMode, string])[] = [
  ['fit', 'Fit'],
  ['real', 'Real size'],
]

const EYE_OPTIONS: readonly (readonly [EyeMode, string])[] = [
  ['color', 'Color'],
  ['gray', 'Gray print'],
  ['blind', 'Color blind'],
]

interface PreviewProps {
  picture: string | null
  busy: boolean
  problem: string
}

/** Final figure preview on the shared Desk with rulers, zoom/color-blind modes, pan and panel-edge outlines. */
export function Preview({ picture, busy, problem }: PreviewProps) {
  const { say } = useApp()
  const { choices, open, openSize: size, zoom, dock, toggleDock } = useExport()
  const [tool, setTool] = useState<PreviewTool>('pointer')
  const [eye, setEye] = useState<EyeMode>('color')
  const [showEdges, setShowEdges] = useState(false)
  const panDrag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  const title = choices.openItem?.name ?? ''
  const pageSize = { width: size.width, height: size.height ?? size.width }
  const isRealSize = !zoom.fits && zoom.percent === 100
  const sizeMode: SizeMode | null = zoom.fits ? 'fit' : isRealSize ? 'real' : null
  const filter = eye === 'gray' ? 'grayscale(1)' : eye === 'blind' ? 'url(#weakgreen)' : undefined
  const activeProblem = open?.problem || problem

  const handleEyeChange = (next: EyeMode) => {
    setEye(next)
    if (next === 'gray') say('Only this preview is gray. The file keeps its colors.')
    else if (next === 'blind') say('This shows how people who do not see green well see the figure. The file keeps its colors.')
  }

  const handleTool = (next: PreviewTool) => {
    setTool(next)
    if (next === 'pan' && zoom.fits) say('Zoom in first, then drag to move around.')
  }

  const startPan = (event: PointerEvent<HTMLDivElement>, scrollBox: HTMLDivElement | null) => {
    if (tool !== 'pan' || event.button !== 0 || !scrollBox) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    panDrag.current = { x: event.clientX, y: event.clientY, left: scrollBox.scrollLeft, top: scrollBox.scrollTop }
  }

  const movePan = (event: PointerEvent<HTMLDivElement>, scrollBox: HTMLDivElement | null) => {
    if (!panDrag.current || !scrollBox) return
    scrollBox.scrollTo(
      panDrag.current.left + panDrag.current.x - event.clientX,
      panDrag.current.top + panDrag.current.y - event.clientY,
    )
  }

  const endPan = () => {
    panDrag.current = null
  }

  return (
    <>
      <div className="export-preview-head">
        <strong className="cut" title={title}>
          {title}
        </strong>
        <span className="export-preview-dims cut">{paperSizeText(size.width, size.height)}</span>
        <div className="export-seg-wrap">
          <Segments
            value={sizeMode}
            options={SIZE_OPTIONS}
            label="Preview size"
            onChange={(value) => (value === 'real' ? zoom.realSize() : zoom.fitPage())}
          />
        </div>
        <div className="export-seg-wrap">
          <Segments value={eye} options={EYE_OPTIONS} label="Preview as" onChange={handleEyeChange} />
        </div>
        <button
          type="button"
          className="tool"
          onClick={toggleDock}
          aria-pressed={dock}
          title="Show or hide the files"
          aria-label="Show or hide the files"
        >
          <Icon name="data" />
        </button>
      </div>

      <div className="stage">
        <PreviewTools
          tool={tool}
          onTool={handleTool}
          showEdges={showEdges}
          onToggleEdges={() => setShowEdges((now) => !now)}
          isRealSize={isRealSize}
        />

        <Desk
          zoom={zoom}
          page={pageSize}
          over={
            activeProblem ? (
              <div className="desk-need">
                <p role="alert">{activeProblem}</p>
              </div>
            ) : busy ? (
              <div role="status" className="export-busy">
                {picture ? 'Drawing the final figure…' : 'Drawing the final figure… The first time can take longer.'}
              </div>
            ) : undefined
          }
        >
          {({ place, desk, view }) => (
            <div
              className={tool === 'pan' ? 'export-desk-surface pan' : 'export-desk-surface'}
              style={{ width: desk.width, height: desk.height }}
              onPointerDown={(event) => startPan(event, view.box.current)}
              onPointerMove={(event) => movePan(event, view.box.current)}
              onPointerUp={endPan}
              onPointerCancel={endPan}
            >
              <svg width="0" height="0" aria-hidden="true" className="export-svg-defs">
                <filter id="weakgreen">
                  <feColorMatrix
                    type="matrix"
                    values=".367322 .860646 -.227968 0 0 .280085 .672501 .047413 0 0 -.011820 .042940 .968881 0 0 0 0 0 1 0"
                  />
                </filter>
              </svg>

              {!activeProblem && (
                <div
                  className={`desk-page export-paper ${tool}${choices.transparent ? ' transparent' : ''}`}
                  style={{ ...place, width: pageSize.width * zoom.zoom, height: pageSize.height * zoom.zoom }}
                  tabIndex={0}
                  role="region"
                  aria-label={`Final figure: ${title}`}
                >
                  {picture && (
                    <img
                      className="export-picture"
                      src={`data:image/png;base64,${picture}`}
                      alt={`Final figure: ${title}`}
                      draggable={false}
                      style={filter ? { filter } : undefined}
                    />
                  )}
                  {showEdges &&
                    open?.figure?.panels.map((panel, index) => {
                      const panelLayout = open.layout?.panels[index]
                      return (
                        <Fragment key={index}>
                          <span
                            aria-hidden="true"
                            className="export-edge-panel"
                            style={{
                              left: panel.x * zoom.zoom,
                              top: panel.y * zoom.zoom,
                              width: panel.width * zoom.zoom,
                              height: panel.height * zoom.zoom,
                            }}
                          />
                          {panelLayout && (
                            <span
                              aria-hidden="true"
                              className="export-edge-plot"
                              style={{
                                left: (panel.x + panelLayout.plot.left) * zoom.zoom,
                                top: (panel.y + panelLayout.plot.top) * zoom.zoom,
                                width: panelLayout.plot.width * zoom.zoom,
                                height: panelLayout.plot.height * zoom.zoom,
                              }}
                            />
                          )}
                        </Fragment>
                      )
                    })}
                </div>
              )}
            </div>
          )}
        </Desk>
      </div>
    </>
  )
}
