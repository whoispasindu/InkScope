import { askPaper } from '../../shared/manuscript/paperEngine.ts'

/** The address of a picture of the paper, for <img>. `graphs` has the pictures of InkScope by the name of their file. */
export async function readPicture(picture: string, graphs: Record<string, string>): Promise<string> {
  const own = graphs[picture] ?? graphs[`${picture}.pdf`]
  if (own) return `data:image/png;base64,${(await askPaper('paper_picture', { file: own })).picture}`
  const { kind, picture: data } = await askPaper('paper_image', { file: picture })
  return `data:image/${kind};base64,${data}`
}
