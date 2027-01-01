import type { ReactNode } from 'react'
import type { Place } from '../shared/manuscript/paperEngine.ts'

/** One passage of the paper with the file, the line and its linked numbers. `show` says how a number looks there. */
export function PlaceRow({ place, show }: { place: Place; show: (name: string) => ReactNode }) {
  return (
    <div className="paper-place">
      <span><strong>{place.kind}</strong><small>{place.file}, line {place.line}</small></span>
      <p>{place.pieces.map((piece, i) => <span key={i}>{piece.name === undefined ? piece.text : show(piece.name)}</span>)}</p>
    </div>
  )
}

/** The old text crossed out, then the new one */
export function Change({ from, to }: { from: string; to: string }) {
  return <>{from && <><del>{from}</del> </>}<ins>{to}</ins></>
}
