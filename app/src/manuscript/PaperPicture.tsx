import { askPaper } from '../shared/manuscript/paperEngine.ts'
import { useAnswer } from '../shared/useAnswer.ts'

/** A figure on white paper, as it is in the PDF */
export function Picture({ data, label }: { data: string; label: string }) {
  return data ? <img className="paper-picture" src={`data:image/png;base64,${data}`} alt={label} draggable={false} /> : <div className="paper-picture empty" role="status">Drawing…</div>
}

/** A figure that an approval put into the paper. The file never changes. */
export function PaperPicture({ file, label }: { file: string; label: string }) {
  const { value, problem } = useAnswer(file, async (signal) => (file ? (await askPaper('paper_picture', { file }, signal)).picture : ''))
  return problem ? <div className="paper-picture empty">{problem}</div> : <Picture data={value ?? ''} label={label} />
}
