import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'

/** Shows where a citation goes, while the user searches in the library. Null takes the mark away. */
export const setCiteMark = StateEffect.define<number | null>()

class Mark extends WidgetType {
  override toDOM() {
    const mark = document.createElement('span')
    mark.className = 'cite-mark'
    mark.ariaHidden = 'true'
    return mark
  }
}
const MARK = Decoration.widget({ widget: new Mark(), side: 1 })

export const citeMark = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, change) {
    marks = marks.map(change.changes)
    for (const effect of change.effects) if (effect.is(setCiteMark)) marks = effect.value === null ? Decoration.none : Decoration.set(MARK.range(effect.value))
    return marks
  },
  provide: (field) => EditorView.decorations.from(field),
})
