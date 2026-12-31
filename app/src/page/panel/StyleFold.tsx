import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { Fold, MenuButton, Select, type MenuItem } from '../../shared/controls.tsx'
import type { FigureChanges, NamedStyle, PageStyle } from '../../shared/engine.ts'
import { withCurrentOption } from '../../shared/graph/panel/units.ts'
import { Icon } from '../../shared/Icon.tsx'
import { FONTS } from '../../shared/paper.ts'
import { usePage } from '../pageContext.ts'
import { useSavedStyles } from '../useSavedStyles.ts'

const BUILT_IN_STYLES: readonly NamedStyle[] = [
  { name: 'InkScope', font: 'Arial', size: 8, letters: 'a', colors: 'own' },
  { name: 'Black and white', font: 'Times New Roman', size: 8, letters: '(a)', colors: 'bw' },
]

const PAGE_TEXT_SIZES: readonly (readonly [string, string])[] = ['5', '6', '7', '8', '9', '10'].map((size) => [size, `${size} pt`])

const LETTER_OPTIONS: readonly (readonly [PageStyle['letters'], string])[] = [
  ['a', 'a, b, c'],
  ['A', 'A, B, C'],
  ['(a)', '(a), (b), (c)'],
  ['none', 'No letters'],
]

const COLOR_OPTIONS: readonly (readonly [PageStyle['colors'], string])[] = [
  ['own', 'Own colors'],
  ['safe', 'Color-blind safe'],
  ['bw', 'Black and white'],
]

const sameStyle = (page: PageStyle, style: PageStyle) =>
  page.font === style.font && page.size === style.size && page.letters === style.letters && page.colors === style.colors

/** Style for all panels fold: saved styles, font, text size, letters and colors. */
export function StyleFold() {
  const { say } = useApp()
  const { figure, changeFigure } = usePage()
  const { styles: savedStyles, saveStyle, removeStyle } = useSavedStyles()
  const [saving, setSaving] = useState(false)
  const [styleName, setStyleName] = useState('')
  const [styleError, setStyleError] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!saving) return
    nameInput.current?.focus()
    nameInput.current?.select()
  }, [saving])

  const allStyles = [...BUILT_IN_STYLES, ...savedStyles]
  const matched = allStyles.find((style) => sameStyle(figure, style)) ?? null
  const matchedOwn = matched && savedStyles.some((style) => style.name === matched.name) ? matched : null
  const sizeOptions = withCurrentOption(PAGE_TEXT_SIZES, figure.size, (value) => `${value} pt`)

  const applyStyle = (style: PageStyle) => {
    const changes: FigureChanges = {}
    if (style.font !== figure.font) changes.font = style.font
    if (style.size !== figure.size) changes.size = style.size
    if (style.letters !== figure.letters) changes.letters = style.letters
    if (style.colors !== figure.colors) changes.colors = style.colors
    if (Object.keys(changes).length > 0) changeFigure(changes)
  }

  const styleItems: MenuItem[] = allStyles.map((style) => ({
    id: style.name,
    text: style.name,
    chosen: matched?.name === style.name,
    run: () => applyStyle(style),
  }))

  const saveMine = async () => {
    const trimmed = styleName.trim()
    if (!trimmed) {
      setStyleError('Type a name.')
      return
    }
    if (allStyles.some((style) => style.name.toLowerCase() === trimmed.toLowerCase())) {
      setStyleError('You already have a style with this name.')
      return
    }
    const { font, size, letters, colors } = figure
    if (!(await saveStyle({ name: trimmed, font, size, letters, colors }))) return
    setSaving(false)
    setStyleError('')
    say(`Saved. You can use “${trimmed}” in every project.`)
  }

  const removeOwnStyle = async (name: string) => {
    if (await removeStyle(name)) say(`Removed “${name}”.`)
  }

  return (
    <Fold title="Style for all panels">
      <div className="rows">
        <div className="row">
          <span>Saved style</span>
          <div className="page-style-pick">
            <MenuButton
              right
              className="box page-menu-btn"
              label={`Saved style: ${matched ? matched.name : 'My own choice'}`}
              items={styleItems}
            >
              <span className="cut">{matched ? matched.name : 'My own choice'}</span>
              <Icon name="updown" size={16} />
            </MenuButton>
            {matchedOwn && (
              <button
                type="button"
                className="tool"
                title={`Remove style “${matchedOwn.name}”`}
                aria-label={`Remove style “${matchedOwn.name}”`}
                onClick={() => void removeOwnStyle(matchedOwn.name)}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        </div>

        <label className="row">
          Font
          <Select value={figure.font} options={FONTS} label="Font" onChange={(font) => changeFigure({ font })} />
        </label>

        <label className="row">
          Text size
          <Select
            value={String(figure.size)}
            options={sizeOptions}
            label="Text size"
            onChange={(value) => changeFigure({ size: Number(value) })}
          />
        </label>

        <label className="row">
          Panel letters
          <Select value={figure.letters} options={LETTER_OPTIONS} label="Panel letters" onChange={(letters) => changeFigure({ letters })} />
        </label>

        <label className="row">
          Colors
          <Select value={figure.colors} options={COLOR_OPTIONS} label="Colors" onChange={(colors) => changeFigure({ colors })} />
        </label>

        {!matched && !saving && (
          <button
            type="button"
            className="box plot-full-btn"
            onClick={() => {
              setSaving(true)
              setStyleName('My style')
              setStyleError('')
            }}
          >
            Save as my style
          </button>
        )}

        {saving && (
          <div className="page-save-box">
            <label className="page-save-field">
              Style name
              <input
                ref={nameInput}
                value={styleName}
                maxLength={60}
                onChange={(event) => {
                  setStyleName(event.target.value)
                  setStyleError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveMine()
                  if (event.key === 'Escape') {
                    setSaving(false)
                    setStyleError('')
                  }
                }}
              />
            </label>
            {styleError && (
              <span role="alert" className="warning">
                {styleError}
              </span>
            )}
            <div className="page-save-actions">
              <button type="button" className="box" onClick={() => void saveMine()}>
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaving(false)
                  setStyleError('')
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </Fold>
  )
}
