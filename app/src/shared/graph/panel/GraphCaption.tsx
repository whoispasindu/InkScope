import { Fold } from '../../controls.tsx'
import { useCopyText } from '../../useCopyText.ts'
import { useGraph } from '../editor.ts'
import { caption } from './caption.ts'

/** A caption that is ready to copy */
export function GraphCaption() {
  const copyText = useCopyText()
  const { settings, drawing } = useGraph()
  if (!drawing) return null
  const text = caption(settings, drawing)
  return (
    <Fold title="For your caption">
      <p className="plot-caption">{text}</p>
      <button type="button" className="box" onClick={() => copyText(text)}>Copy</button>
    </Fold>
  )
}
