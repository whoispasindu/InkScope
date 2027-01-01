import { useState } from 'react'
import { formatNumber } from '../../shared/cells.ts'
import { Fold, Select } from '../../shared/controls.tsx'
import type { Column, GraphKind, GraphSettings } from '../../shared/engine.ts'
import { kindInfo } from '../../shared/graphKinds.ts'
import { Icon } from '../../shared/Icon.tsx'
import { columnLabel } from '../../shared/sheet/columns.ts'
import { joinWords, whole } from '../../shared/text.ts'
import { chooseKind } from '../chooseKind.ts'
import { useGraph } from '../../shared/graph/editor.ts'
import { NumberField } from '../../shared/graph/panel/NumberField.tsx'
import { withCurrentOption } from '../../shared/graph/panel/units.ts'
import { curveStyle, hasLine, isSpread, isXY } from '../../shared/figure/curves.ts'

const MAX_Y_LISTED = 100

const SAME_X_OPTIONS: readonly (readonly [GraphSettings['same_x'], string])[] = [
  ['each', 'Draw each one'],
  ['mean', 'Draw their mean'],
]

const OFFSET_PRESETS: readonly (readonly [string, string])[] = [
  ['25', 'A little'],
  ['60', 'Medium'],
  ['105', 'No overlap'],
]

/** Data tab of Plot Details: graph type, column picks, kind options, warnings and counts. */
export function DataPane() {
  const { table, settings, drawing, problem, groups, kinds, change } = useGraph()
  const [binError, setBinError] = useState('')
  const binsKey = `${settings.kind}\0${settings.bins}`
  const [prevBinsKey, setPrevBinsKey] = useState(binsKey)
  if (prevBinsKey !== binsKey) {
    setPrevBinsKey(binsKey)
    setBinError('')
  }

  const xy = isXY(settings.kind)
  const spread = isSpread(settings.kind)
  const availableKinds = kinds.filter((choice) => choice.graph !== null)
  const kindOptions: readonly (readonly [GraphKind, string])[] =
    availableKinds.length > 0
      ? availableKinds.map((choice) => [choice.kind, kindInfo(choice.kind).name] as const)
      : [[settings.kind, kindInfo(settings.kind).name] as const]

  const numberCols = table.columns.filter((col) => col.kind === 'number')
  const xCandidates = table.columns.filter((col) => col.kind === 'number' || col.kind === 'date')
  const hasRoleX = table.columns.some((col) => col.role === 'X')
  const groupCols = groups.map((id) => table.columns.find((col) => col.id === id)).filter((col): col is Column => col !== undefined)

  const xOptions: (readonly [string, string])[] = []
  if (hasRoleX || settings.x === '') xOptions.push(['', 'X column left of each Y'])
  for (const col of xCandidates) xOptions.push([col.id, columnLabel(col)])

  const yCandidates = table.columns.filter(
    (col) => col.kind === 'number' && (spread || col.id !== settings.x) && col.role !== 'Y error' && ((settings.x !== '' && !spread) || col.role !== 'X' || settings.ys.includes(col.id)),
  )
  const listedY = yCandidates.slice(0, MAX_Y_LISTED)
  const extraY = yCandidates.length - listedY.length

  const groupOptions: (readonly [string, string])[] = groupCols.map((col) => [col.id, columnLabel(col)] as const)
  if (settings.group && !groupCols.some((col) => col.id === settings.group)) {
    const current = table.columns.find((col) => col.id === settings.group)
    if (current) groupOptions.unshift([current.id, columnLabel(current)])
  }
  const colorByOptions: (readonly [string, string])[] = [['', 'None'], ...groupOptions]
  const columnGroupOptions: (readonly [string, string])[] =
    settings.group || groupOptions.length === 0 ? (groupOptions.length ? groupOptions : [['', 'None']]) : [['', 'Choose a column'], ...groupOptions]
  const numberOptions: (readonly [string, string])[] = numberCols.map((col) => [col.id, columnLabel(col)] as const)
  const valueOptions: (readonly [string, string])[] =
    settings.ys[0] || numberOptions.length === 0
      ? numberOptions.length
        ? numberOptions
        : [['', 'None']]
      : [['', 'Choose a column'], ...numberOptions]

  const columnOrder = new Map(table.columns.map((col, index) => [col.id, index]))

  const handleKindChange = (nextKind: GraphKind) => {
    const choice = kinds.find((item) => item.kind === nextKind)
    if (choice) chooseKind(choice, change)
  }

  const handleXChange = (nextX: string) => {
    const nextYs = nextX ? settings.ys.filter((id) => id !== nextX) : settings.ys
    const nextRight = settings.right.filter((id) => nextYs.includes(id))
    change({
      x: nextX,
      ys: nextYs,
      right: nextRight.length >= nextYs.length ? [] : nextRight,
      group: nextYs.length === 1 ? settings.group : '',
    })
  }

  const toggleY = (id: string) => {
    const has = settings.ys.includes(id)
    const nextYs = has
      ? settings.ys.filter((item) => item !== id)
      : [...settings.ys, id].sort((a, b) => (columnOrder.get(a) ?? 0) - (columnOrder.get(b) ?? 0))
    const nextRight = settings.right.filter((item) => nextYs.includes(item))
    change({
      ys: nextYs,
      right: nextYs.length <= 1 || nextRight.length >= nextYs.length ? [] : nextRight,
      group: nextYs.length === 1 ? settings.group : '',
    })
  }

  /** The groups are in a column, or every column is a group. */
  const chooseGroups = (group: string) => change(group ? { group, ys: settings.ys.slice(0, 1), second: settings.second === group ? '' : settings.second } : { group, second: '' })

  const firstUnit = table.columns.find((col) => col.id === settings.ys[0])?.unit ?? ''

  const offsetOptions = withCurrentOption(OFFSET_PRESETS, settings.offset, (value) => `${formatNumber(value)}%`)

  const shownCurves = drawing ? drawing.curves.filter((item) => curveStyle(settings, item).show) : []
  const stackShift = settings.kind === 'stacked' && shownCurves.length >= 2 ? Math.abs(shownCurves[1].lifted - shownCurves[0].lifted) : 0

  const unordered = Boolean(drawing && hasLine(settings.kind) && shownCurves.some((item) => !item.ordered))
  const mixedUnits = drawing && drawing.mixed_units.length > 1 ? drawing.mixed_units : null
  const canUseRightAxis = Boolean(mixedUnits && mixedUnits.length === 2 && xy && settings.kind !== 'stacked' && !settings.group && settings.ys.length > 1)

  const useScatter = () => {
    const scatter = kinds.find((choice) => choice.kind === 'scatter')
    if (scatter?.graph) chooseKind(scatter, change)
    else change({ kind: 'scatter' })
  }

  const useRightAxis = () => {
    const right = settings.ys.filter((id) => (table.columns.find((col) => col.id === id)?.unit ?? '') !== firstUnit)
    if (right.length > 0 && right.length < settings.ys.length) change({ right })
  }

  const notShown = drawing ? drawing.x_axis.not_shown + drawing.y_axis.not_shown + (drawing.right_axis?.not_shown ?? 0) : 0

  const summaryRows: [string, string][] = []
  if (drawing) {
    if (settings.kind === 'histogram' && drawing.bars) {
      const totalRows = drawing.bars.counts.reduce((sum, count) => sum + count, 0)
      summaryRows.push(['Rows', whole(totalRows)])
      summaryRows.push(['Bars', whole(drawing.bars.counts.length)])
      summaryRows.push(['Width of a bar', `${formatNumber(drawing.bars.width)}${firstUnit ? ` ${firstUnit}` : ''}`])
      summaryRows.push(['Rows left out', whole(drawing.left_out)])
    } else if (spread) {
      const shownGroups = shownCurves.flatMap((item) => item.groups)
      summaryRows.push(['Groups', whole(shownGroups.length)])
      summaryRows.push(['Values', whole(shownGroups.reduce((sum, group) => sum + group.count, 0))])
      summaryRows.push(['Rows left out', whole(drawing.left_out)])
      if (notShown > 0) summaryRows.push(['Not shown on a logarithmic axis', whole(notShown)])
    } else if (settings.kind === 'column') {
      const totalRows = shownCurves.reduce((sum, item) => sum + item.points, 0)
      summaryRows.push(['Groups', whole(shownCurves.length)])
      summaryRows.push(['Rows', whole(totalRows)])
      summaryRows.push(['Rows left out', whole(drawing.left_out)])
    } else {
      const totalPoints = shownCurves.reduce((sum, item) => sum + item.points, 0)
      summaryRows.push(['Curves', whole(shownCurves.length)])
      summaryRows.push(['Points', whole(totalPoints)])
      summaryRows.push(['Rows left out', whole(drawing.left_out)])
      if (notShown > 0) summaryRows.push(['Not shown on a logarithmic axis', whole(notShown)])
    }
  }

  const colHint =
    xy && groupCols.length > 0 && settings.ys.length > 1
      ? 'To color by a group, keep only one Y column.'
      : xy && settings.x === '' && hasRoleX
        ? 'Every sample has its own X column, so each curve uses the X on its left.'
        : settings.kind === 'column'
          ? 'Each column is the mean of its group.'
          : settings.second
            ? 'The groups of the last column stand side by side and have the colors.'
            : ''

  const yColumns = (
    <div className="row plot-checks-row">
      <span>{spread ? 'Columns' : 'Y columns'}</span>
      <div className="plot-checks" role="group" aria-label={spread ? 'Columns' : 'Y columns'}>
        {listedY.map((col) => {
          const label = columnLabel(col)
          return (
            <div className="plot-check-item" key={col.id}>
              <button type="button" className="tick" role="checkbox" aria-checked={settings.ys.includes(col.id)} aria-label={label} onClick={() => toggleY(col.id)}>
                <Icon name="tick" size={13} />
              </button>
              <span className="plot-check-text" onClick={() => toggleY(col.id)}>{label}</span>
            </div>
          )
        })}
        {extraY > 0 && <p className="plot-more">And {whole(extraY)} more.</p>}
      </div>
    </div>
  )

  return (
    <>
      <Fold title="Type">
        <Select value={settings.kind} options={kindOptions} label="Plot type" onChange={handleKindChange} />
      </Fold>

      <Fold title="Columns to use">
        <div className="rows">
          {xy && (
            <>
              <label className="row">
                X column
                <Select value={settings.x} options={xOptions} label="X column" onChange={handleXChange} />
              </label>
              {yColumns}
              {settings.ys.length === 1 && (groupCols.length > 0 || settings.group !== '') && (
                <label className="row">
                  Color by
                  <Select
                    value={settings.group}
                    options={colorByOptions}
                    label="Color by"
                    onChange={(group) => change({ group, right: group ? [] : settings.right })}
                  />
                </label>
              )}
              {settings.kind !== 'stacked' && (
                <label className="row">
                  Rows with the same X
                  <Select value={settings.same_x} options={SAME_X_OPTIONS} label="Rows with the same X" onChange={(same_x) => change({ same_x })} />
                </label>
              )}
            </>
          )}

          {settings.kind === 'column' && (
            <>
              <label className="row">
                Groups
                <Select value={settings.group} options={columnGroupOptions} label="Groups" onChange={(group) => change({ group })} />
              </label>
              <label className="row">
                Values
                <Select
                  value={settings.ys[0] ?? ''}
                  options={valueOptions}
                  label="Values"
                  onChange={(value) => change({ ys: value ? [value] : [] })}
                />
              </label>
            </>
          )}

          {spread && (
            <>
              <label className="row">
                Groups
                <Select value={settings.group} options={[['', 'One for each column'], ...groupOptions]} label="Groups" onChange={chooseGroups} />
              </label>
              {settings.group ? (
                <>
                  <label className="row">
                    Values
                    <Select value={settings.ys[0] ?? ''} options={valueOptions} label="Values" onChange={(value) => change({ ys: value ? [value] : [] })} />
                  </label>
                  {(groupOptions.length > 1 || settings.second) && (
                    <label className="row">
                      Side by side
                      <Select value={settings.second} options={colorByOptions.filter(([id]) => id !== settings.group)} label="Side by side" onChange={(second) => change({ second })} />
                    </label>
                  )}
                </>
              ) : (
                yColumns
              )}
            </>
          )}

          {settings.kind === 'histogram' && (
            <label className="row">
              Values
              <Select
                value={settings.ys[0] ?? ''}
                options={valueOptions}
                label="Values"
                onChange={(value) => change({ ys: value ? [value] : [] })}
              />
            </label>
          )}
        </div>
        {colHint && <p className="hint">{colHint}</p>}
      </Fold>

      {settings.kind === 'stacked' && (
        <Fold title="Space between curves">
          <label className="row">
            Move up by
            <Select
              value={String(settings.offset)}
              options={offsetOptions}
              label="Move up by"
              onChange={(value) => change({ offset: Number(value) })}
            />
          </label>
          <p className="hint">
            {stackShift > 0
              ? `Each curve is ${formatNumber(stackShift)}${firstUnit ? ` ${firstUnit}` : ''} above the one below. Read true Y values only from the lowest curve.`
              : 'Choose the curves first.'}
          </p>
        </Fold>
      )}

      {settings.kind === 'histogram' && (
        <Fold title="Bars">
          <label className="row">
            How many
            <NumberField
              value={settings.bins || null}
              placeholder={drawing?.bars ? String(drawing.bars.auto_count) : ''}
              label="Number of bars"
              allowEmpty
              whole
              min={2}
              max={200}
              wrongText="Type a whole number from 2 to 200."
              onChange={(next) => change({ bins: next ?? 0 })}
              onError={setBinError}
            />
          </label>
          {binError && (
            <p role="alert" className="warning">
              {binError}
            </p>
          )}
          <p className="hint">Leave this empty and InkScope chooses the number (Freedman–Diaconis rule).</p>
        </Fold>
      )}

      {unordered && (
        <div role="alert" className="plot-warn-box">
          <span>The X values go back and forth, so the line crosses itself.</span>
          <button type="button" className="box" onClick={useScatter}>
            Use scatter
          </button>
        </div>
      )}

      {mixedUnits && (
        <div role="alert" className="plot-warn-box">
          <span>
            These columns have different units: {joinWords(mixedUnits.map((unit) => unit || 'none'))}. One Y axis cannot show them correctly.
          </span>
          {canUseRightAxis && (
            <button type="button" className="box" onClick={useRightAxis}>
              Use a right axis
            </button>
          )}
        </div>
      )}

      <Fold title="What is drawn">
        {drawing ? (
          <>
            <div className="rows plot-stat-rows">
              {summaryRows.map(([label, value]) => (
                <div className="row plot-stat-row" key={label}>
                  <span>{label}</span>
                  <span className="value">{value}</span>
                </div>
              ))}
            </div>
            {drawing.left_out > 0 && <p className="hint">A value is missing in these rows.</p>}
          </>
        ) : (
          <p className="hint">{problem || 'Nothing is drawn yet.'}</p>
        )}
      </Fold>
    </>
  )
}
