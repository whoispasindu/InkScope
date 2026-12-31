import { useEffect, useRef } from 'react'
import { Fold, MenuButton, Select, Switch } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import { joinWords } from '../../shared/text.ts'
import { useExport } from '../exportContext.ts'
import { fileNameError } from '../fileNames.ts'
import {
  DPI_OPTIONS,
  FILE_KINDS,
  MADE_FOR,
  pixelSizeText,
  selectedFileKinds,
  type DpiChoice,
  typesOf,
} from '../filesToMake.ts'

/** Files tab of Export Settings: presets, file types, pixel resolution, file name and CSV toggle. */
export function FilesPane() {
  const { choices, openSize, nameFocusKey } = useExport()
  const nameInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (nameFocusKey > 0) nameInput.current?.focus()
  }, [nameFocusKey])

  const selectedTypes = FILE_KINDS.filter((kind) => choices.types[kind.id]).map((kind) => kind.id)
  const needsPixels = choices.types.png || choices.types.tiff
  const matchedPreset = MADE_FOR.find(
    (preset) =>
      preset.kinds.length === selectedTypes.length &&
      preset.kinds.every((kind) => choices.types[kind]) &&
      (!needsPixels || preset.dpi === choices.dpi),
  )

  const presetValue = matchedPreset?.name ?? 'My own choice'
  const presetHint = matchedPreset
    ? matchedPreset.hint
    : 'Pick one to set the file types and resolution, or choose them below.'

  const openItem = choices.openItem
  const pixelsText = pixelSizeText(openSize.width, openSize.height, choices.dpi)

  const rawName = openItem ? choices.nameOf(openItem.id) : ''
  const otherTickedNames = openItem
    ? choices.items
        .filter((item) => item.id !== openItem.id && choices.ticked[item.id])
        .map((item) => choices.nameOf(item.id))
    : []
  const nameErr = openItem ? fileNameError(rawName, otherTickedNames) : ''
  const isTicked = openItem ? Boolean(choices.ticked[openItem.id]) : false
  const trimmed = rawName.trim()
  const plannedKinds = selectedFileKinds(choices.types, choices.csv)
  const makesText = !openItem
    ? ''
    : !isTicked
      ? `${openItem.name} is not ticked, so it is not exported.`
      : plannedKinds.length > 0 && !nameErr
        ? `Makes ${joinWords(plannedKinds.map((kind) => (kind === 'csv' ? `${trimmed}_data.csv` : `${trimmed}.${kind}`)))}`
        : ''

  return (
    <>
      <Fold title="Made for">
        <div className="rows">
          <div className="row">
            <span>Use</span>
            <div className="export-preset">
              <MenuButton
                right
                className="box export-preset-btn"
                label={`Use: ${presetValue}`}
                items={MADE_FOR.map((preset) => ({
                  text: preset.name,
                  chosen: preset.name === matchedPreset?.name,
                  run: () => choices.set({ dpi: preset.dpi, types: typesOf(preset.kinds) }),
                }))}
              >
                <span className="cut">{presetValue}</span>
                <Icon name="updown" size={16} />
              </MenuButton>
            </div>
          </div>
        </div>
        <p className="hint">{presetHint}</p>
      </Fold>

      <Fold title="File types">
        <div className="export-kind-list">
          {FILE_KINDS.map((kind) => (
            <div className="export-kind-row" key={kind.id}>
              <button
                type="button"
                className="tick"
                role="checkbox"
                aria-checked={choices.types[kind.id]}
                aria-label={kind.label}
                onClick={() => choices.toggleType(kind.id)}
              >
                <Icon name="tick" size={13} />
              </button>
              <span className="export-kind-text" onClick={() => choices.toggleType(kind.id)}>
                <strong>{kind.label}</strong>
                <br />
                <span>{kind.why}</span>
              </span>
            </div>
          ))}
        </div>
      </Fold>

      {needsPixels && (
        <Fold title="PNG and TIFF">
          <div className="rows">
            <label className="row">
              Resolution
              <Select
                value={String(choices.dpi)}
                options={DPI_OPTIONS}
                label="Resolution"
                onChange={(value) => choices.set({ dpi: Number(value) as DpiChoice })}
              />
            </label>
            <div className="row">
              <span>Pixels</span>
              <span className="value">{pixelsText}</span>
            </div>
          </div>
        </Fold>
      )}

      {openItem && (
        <Fold key={nameFocusKey} title="File name">
          <label className="row">
            <span className="cut" title={openItem.name}>
              {openItem.name}
            </span>
            <input
              ref={nameInput}
              value={rawName}
              onChange={(event) => choices.setName(openItem.id, event.target.value)}
              spellCheck={false}
              aria-label="File name"
            />
          </label>
          {nameErr && (
            <p role="alert" className="warning">
              {nameErr}
            </p>
          )}
          {makesText && <p className="hint export-wrap-anywhere">{makesText}</p>}
        </Fold>
      )}

      <Fold title="Data behind the figure">
        <div className="row export-switch-row">
          <span>Save the numbers as CSV</span>
          <Switch on={choices.csv} label="Save the numbers as CSV" onChange={(csv) => choices.set({ csv })} />
        </div>
        <p className="hint">Some journals ask for the numbers in each figure.</p>
      </Fold>
    </>
  )
}
