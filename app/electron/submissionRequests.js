/** What the view “Submission” may ask, with a check for every value. A screen never sends the path of a file on this computer. */
import { fail, list, matches, object, text, whole, yesOrNo } from './valueChecks.js'

const name = text(1000)
const answers = object({ put_in: list(name, 5000), private_out: yesOrNo, comments_out: yesOrNo, kept: list(matches(/^[0-9a-f]{64}$/), 100) })
const place = object({ file: name, line: whole(1, 10_000_000), name })

const REQUESTS = {
  submission: object({}),
  decide_submission: object({ answers }),
  submission_change: object({ file: name }),
  note_submission: object({ raw: yesOrNo }),
  correct_file_name: place,
  copy_picture_in: place,
}

export const checkPlace = (values) => place(values, 'place')
export const checkOfPaper = object({ by_author: yesOrNo })
export const checkSave = object({ ready: yesOrNo, name: text(200) })

export function checkSubmissionRequest(operation, values) {
  if (typeof operation !== 'string' || !Object.hasOwn(REQUESTS, operation)) fail('unknown operation')
  return REQUESTS[operation](values, operation)
}
