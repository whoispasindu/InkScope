import type { ReviewDraft } from '../shared/app.ts'
import type { NumberText, PaperFigure, PaperNumber, PaperReview, Place } from '../shared/manuscript/paperEngine.ts'

export const DECIMALS = 'decimals'

/** The number as it will be in the paper, if these changes are approved */
export function afterOf(number: PaperNumber, picked: ReadonlySet<string>): NumberText {
  const data = number.causes.some((cause) => cause !== DECIMALS && picked.has(cause))
  const decimals = number.causes.includes(DECIMALS) && picked.has(DECIMALS)
  if (data) return decimals ? number.after.both : number.after.data
  return decimals ? number.after.decimals : { text: number.old, difference: '' }
}

const nameIn = (place: Place, name: string) => place.pieces.some((piece) => piece.name === name)

/** The passages that use one of these numbers */
export const placesOf = (review: PaperReview, numbers: readonly PaperNumber[]) => review.places.filter((place) => numbers.some((number) => nameIn(place, number.name)))

/** All changes of a figure must be chosen before it goes into the paper. */
const goesIn = (figure: PaperFigure, picked: ReadonlySet<string>) => figure.causes.length > 0 && figure.causes.every((cause) => picked.has(cause))

/** What an approval would do now: everything except the changes that the author left for later. */
export function pickedChanges(review: PaperReview, draft: ReviewDraft) {
  const picked = new Set(review.causes.map((cause) => cause.id).filter((id) => !draft.later.includes(id)))
  const numbers = review.numbers.filter((number) => afterOf(number, picked).text !== number.old)
  const tests = review.tests.filter((test) => picked.has(test.cause))
  const again = review.places.filter((place) => tests.some((test) => place.read_again.includes(test.link)))
  return {
    picked,
    numbers,
    figures: review.figures.filter((figure) => goesIn(figure, picked)),
    places: placesOf(review, numbers),
    tests,
    /** The sentences that must be read again, because a test in them says something else */
    again,
    unread: again.filter((place) => !draft.read.includes(readMark(place, review))),
  }
}

export type PickedChanges = ReturnType<typeof pickedChanges>

/** A tick counts only for these words and this result of the test. After another change the author reads again. */
export const readMark = (place: Place, review: PaperReview) => JSON.stringify([place.key, place.pieces, review.tests.filter((test) => place.read_again.includes(test.link)).map((test) => test.now)])
