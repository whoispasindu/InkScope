import type { PaperNumber } from '../../shared/manuscript/paperEngine.ts'
import { many } from '../../shared/text.ts'

/** What the linked number at the cursor is, and where else it stands */
export function NumberStrip({ number, places, onPlaces }: { number: PaperNumber; places: number; onPlaces: () => void }) {
  const waits = number.now && number.old && number.now !== number.old
  return (
    <div className="write-number">
      <span className="mono">\{number.name}</span>
      <strong>{number.old || number.now || '–'}{!number.is_p && number.unit && ` ${number.unit}`}</strong>
      <span>{number.what}</span>
      {waits && <span className="paper-unused">Your data gives {number.now} now. Review it first.</span>}
      <button onClick={onPlaces}>In {many(places, 'place')}</button>
    </div>
  )
}
